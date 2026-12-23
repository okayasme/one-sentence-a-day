// 수파베이스 로그인과 학습 기록 동기화. 기기의 기록이 원본이고, 로그인하지 않아도 앱은 그대로 쓸 수 있다.
import { mergeStates } from './merge.js';
import { emptyState, parseState } from './store.js';

const AUTH = 'hanmunjang:auth';
const SYNC = 'hanmunjang:sync'; // { uid, state: 마지막으로 맞춘 기록, pending: 결과를 아직 모르는 저장 }
const EMAIL = 'hanmunjang:email';
const DEVICE = 'hanmunjang:device';
const VERIFIER = 'hanmunjang:verifier'; // 앱 로그인을 요청한 기기만 아는 값(PKCE)
const clone = (v) => parseState(JSON.stringify(v));

export function createCloud({ url, key, store, storage = globalThis.localStorage, fetch = globalThis.fetch.bind(globalThis),
  now = Date.now, lock = (fn) => (globalThis.navigator?.locks ? navigator.locks.request('hanmunjang-sync', fn) : fn()), onChange = () => {} }) {
  let status = 'idle'; // idle | syncing | error
  let lastSync = null;
  let running = null;
  let again = false;

  const read = (k) => { try { return JSON.parse(storage.getItem(k)); } catch { return null; } };
  const write = (k, v) => (v === null ? storage.removeItem(k) : storage.setItem(k, JSON.stringify(v)));
  const session = () => read(AUTH);
  const device = () => {
    if (!read(DEVICE)) write(DEVICE, crypto.randomUUID());
    return read(DEVICE);
  };

  if (!store.isStored()) write(SYNC, null); // 기기의 기록이 없으면 비교할 기준도 버린다.

  async function call(path, { method = 'GET', body, token, headers = {} } = {}) {
    const res = await fetch(url + path, {
      method,
      headers: { apikey: key, ...(token && { authorization: `Bearer ${token}` }), 'content-type': 'application/json', ...headers },
      body: body && JSON.stringify(body),
      signal: AbortSignal.timeout(20000),
    });
    const text = await res.text();
    let data = null;
    try { data = text ? JSON.parse(text) : null; } catch { /* 본문이 JSON이 아니어도 상태 코드로 판단한다. */ }
    if (res.ok) return data;
    throw Object.assign(new Error(data?.msg ?? data?.message ?? `HTTP ${res.status}`), { status: res.status, code: data?.error_code ?? data?.code });
  }
  const keep = (t, user) => write(AUTH, {
    access: t.access_token, refresh: t.refresh_token, expires: now() + Number(t.expires_in) * 1000, user: { id: user.id, email: user.email },
  });

  async function token() {
    const s = session();
    if (!s) return null;
    if (s.expires - now() > 60000) return s.access;
    try {
      const t = await call('/auth/v1/token?grant_type=refresh_token', { method: 'POST', body: { refresh_token: s.refresh } });
      keep(t, t.user ?? s.user);
      return t.access_token;
    } catch (e) {
      if ([400, 401, 403].includes(e.status)) write(AUTH, null); // 로그인이 만료됐다. 기기의 기록은 그대로 둔다.
      throw e;
    }
  }

  /** 마지막으로 맞춘 기록. 기기의 기록이 사라졌거나 망가졌다면 '모두 지웠다'고 오해하지 않도록 쓰지 않는다. */
  function loadSync(uid) {
    const s = read(SYNC);
    if (s?.uid !== uid || !store.isStored()) return { uid, state: null, pending: null };
    try {
      return {
        uid,
        state: s.state && clone(s.state),
        pending: s.pending && { id: s.pending.id, from: clone(s.pending.from), state: clone(s.pending.state) },
      };
    } catch {
      return { uid, state: null, pending: null };
    }
  }

  async function syncOnce() {
    const access = await token();
    if (!access) return;
    const uid = session().user.id;
    const mine = `/rest/v1/learning_state?user_id=eq.${uid}`;
    for (let attempt = 0; attempt < 5; attempt++) {
      const [row] = await call(`${mine}&select=state,rev,writers`, { token: access });
      if (session()?.user.id !== uid) return; // 그사이 로그아웃했다.
      const sync = loadSync(uid);
      const settle = (from, state) => {
        store.replace((cur) => mergeStates(from, cur, state));
        write(SYNC, { uid, state, pending: null });
        sync.state = state;
        sync.pending = null;
      };
      // 지난번 저장이 서버에는 됐는데 응답만 끊긴 경우, 두 번 더하지 않도록 먼저 마무리한다.
      if (sync.pending && row?.writers[device()] === sync.pending.id) settle(sync.pending.from, sync.pending.state);

      const from = clone(store.state());
      const remote = row ? clone(row.state) : emptyState();
      const merged = clone(mergeStates((row && sync.state) || emptyState(), from, remote));
      if (row && JSON.stringify(sorted(merged)) === JSON.stringify(sorted(remote))) { settle(from, merged); return; }

      const id = crypto.randomUUID();
      write(SYNC, { uid, state: sync.state, pending: { id, from, state: merged } });
      const body = { state: merged, rev: (row?.rev ?? 0) + 1, writers: { ...row?.writers, [device()]: id }, updated_at: new Date(now()).toISOString() };
      const opt = { token: access, headers: { prefer: 'return=representation' } };
      let saved;
      try {
        saved = row
          ? await call(`${mine}&rev=eq.${row.rev}&select=rev`, { ...opt, method: 'PATCH', body })
          : await call('/rest/v1/learning_state?select=rev', { ...opt, method: 'POST', body: { user_id: uid, ...body } });
      } catch (e) {
        if (e.status !== 409) throw e;
      }
      if (session()?.user.id !== uid) return;
      if (saved?.length) { settle(from, merged); return; }
      // 다른 기기가 먼저 저장했다. 새 기록을 받아 다시 합친다.
    }
    throw new Error('동기화가 계속 겹치고 있습니다.');
  }

  function sync() {
    if (!session()) return Promise.resolve(false);
    if (running) { again = true; return running; }
    status = 'syncing';
    running = (async () => {
      try {
        do { again = false; await lock(syncOnce); } while (again);
        status = 'idle';
        lastSync = now();
        return true;
      } catch {
        status = 'error';
        return false;
      } finally {
        running = null;
        onChange();
      }
    })();
    return running;
  }

  function enter(t, user) {
    const old = read(SYNC);
    if (old && old.uid !== user.id) {
      // 이 기기의 기록은 다른 계정 것이다. 섞지 않고 따로 남겨 둔다.
      storage.setItem(`hanmunjang:account:${old.uid}`, JSON.stringify(store.state()));
      store.replace(emptyState);
      write(SYNC, null);
    }
    keep(t, user);
    write(EMAIL, null);
  }

  return {
    sync,
    get user() { return session()?.user ?? null; },
    get status() { return status; },
    get lastSync() { return lastSync; },
    get sentTo() { return read(EMAIL); },

    /** pkce: 앱으로 돌아오는 로그인. 다른 앱이 링크를 가로채도 이 기기의 verifier 없이는 쓸 수 없다. */
    async sendLink(email, redirect, { pkce = false } = {}) {
      const body = { email, create_user: true };
      const verifier = pkce ? base64url(crypto.getRandomValues(new Uint8Array(32))) : null;
      if (pkce) {
        const hash = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(verifier));
        Object.assign(body, { code_challenge: base64url(new Uint8Array(hash)), code_challenge_method: 's256' });
      }
      await call(`/auth/v1/otp?redirect_to=${encodeURIComponent(redirect)}`, { method: 'POST', body });
      if (pkce) write(VERIFIER, verifier);
      write(EMAIL, email.toLowerCase());
    },
    /** 메일의 링크로 돌아왔을 때. 이 브라우저에서 요청한 로그인이 아니면 confirm으로 먼저 묻는다. */
    async acceptLink(hash, confirm) {
      const q = new URLSearchParams(hash.replace(/^#/, ''));
      if (q.has('error') || q.has('error_code')) throw Object.assign(new Error('링크 오류'), { code: q.get('error_code') });
      const access = q.get('access_token');
      if (!access || !q.get('refresh_token')) return false;
      const user = await call('/auth/v1/user', { token: access });
      if (read(EMAIL) !== user.email?.toLowerCase() && !(await confirm(user.email))) return false;
      enter(Object.fromEntries(q), user);
      return true;
    },
    /** 앱에서 요청한 로그인 링크가 앱으로 돌아왔을 때. */
    async acceptCode(link) {
      const { search, hash } = new URL(link);
      const q = new URLSearchParams(`${search.slice(1)}&${hash.slice(1)}`);
      const verifier = read(VERIFIER);
      if (!q.get('code') || !verifier) throw Object.assign(new Error('링크 오류'), { code: q.get('error_code') });
      const t = await call('/auth/v1/token?grant_type=pkce', { method: 'POST', body: { auth_code: q.get('code'), code_verifier: verifier } });
      write(VERIFIER, null);
      enter(t, t.user);
    },
    async signOut() {
      const s = session();
      write(AUTH, null);
      write(EMAIL, null);
      status = 'idle';
      lastSync = null;
      if (s) await call('/auth/v1/logout?scope=local', { method: 'POST', token: s.access }).catch(() => {});
    },
  };
}

const base64url = (bytes) => btoa(String.fromCharCode(...bytes)).replaceAll('+', '-').replaceAll('/', '_').replaceAll('=', '');

/** 키 순서가 달라도 같은 기록인지 비교할 수 있게 정렬한다. */
function sorted(v) {
  if (v === null || typeof v !== 'object') return v;
  return Object.fromEntries(Object.keys(v).sort().map((k) => [k, sorted(v[k])]));
}
