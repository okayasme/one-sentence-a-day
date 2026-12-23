import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createCloud } from '../src/cloud.js';
import { createStore, localAdapter } from '../src/store.js';

/** 수파베이스 흉내. 응답 끊김과 동시 저장을 일부러 만들 수 있다. */
function server() {
  const s = { rows: {}, dropNext: false, beforeWrite: null, down: false };
  const reply = (status, data) => ({ ok: status < 300, status, text: async () => JSON.stringify(data) });
  s.fetch = async (u, { method, headers, body }) => {
    if (s.down) throw new TypeError('offline');
    const url = new URL(u);
    const uid = headers.authorization?.slice('Bearer '.length).split('.')[0];
    if (url.pathname === '/auth/v1/user') return reply(200, { id: uid, email: `${uid}@x.kr` });
    if (url.pathname === '/auth/v1/token') {
      const id = JSON.parse(body).refresh_token;
      return id === 'bad' ? reply(400, { msg: 'invalid' }) : reply(200, { access_token: `${id}.2`, refresh_token: id, expires_in: 3600, user: { id, email: `${id}@x.kr` } });
    }
    if (url.pathname.startsWith('/auth/')) return reply(200, {});
    if (method === 'GET') return reply(200, s.rows[uid] ? [structuredClone(s.rows[uid])] : []);
    if (s.beforeWrite) { const f = s.beforeWrite; s.beforeWrite = null; await f(); }
    const b = JSON.parse(body);
    if (method === 'POST' && s.rows[uid]) return reply(409, { code: '23505' });
    if (method === 'PATCH' && url.searchParams.get('rev') !== `eq.${s.rows[uid]?.rev}`) return reply(200, []);
    // jsonb처럼 키 순서를 뒤섞어 보관한다.
    s.rows[uid] = { rev: b.rev, writers: b.writers, state: Object.fromEntries(Object.entries(b.state).reverse()) };
    if (s.dropNext) { s.dropNext = false; throw new TypeError('network'); }
    return reply(200, [{ rev: b.rev }]);
  };
  return s;
}
function device(srv, clock) {
  const mem = new Map();
  const storage = { getItem: (k) => mem.get(k) ?? null, setItem: (k, v) => mem.set(k, String(v)), removeItem: (k) => mem.delete(k) };
  const d = { mem };
  d.open = () => {
    d.store = createStore(localAdapter(storage), { now: () => new Date(`${clock.day}T12:00:00`) });
    d.cloud = createCloud({ url: 'http://t', key: 'k', store: d.store, storage, fetch: srv.fetch, lock: (f) => f() });
    return d;
  };
  d.login = (uid, extra = {}) => d.cloud.acceptLink(`#${new URLSearchParams({ access_token: `${uid}.1`, refresh_token: uid, expires_in: 3600, ...extra })}`, async () => true);
  return d.open();
}
const setup = () => {
  const srv = server();
  const clock = { day: '2026-03-01' };
  return { srv, clock, pc: device(srv, clock), phone: device(srv, clock) };
};
const n = (d, day = '2026-03-01') => d.store.days[day]?.n ?? 0;

test('두 기기의 기록이 합쳐지고, 반복해서 맞춰도 늘어나지 않는다', async () => {
  const { pc, phone } = setup();
  pc.store.rate('a', 'good'); pc.store.toggleFavorite('a'); pc.store.addSeconds(10);
  phone.store.rate('b', 'hard'); phone.store.rate('c', 'hard');
  await pc.login('u1'); await phone.login('u1');
  for (const d of [pc, phone, pc, phone, pc]) assert.equal(await d.cloud.sync(), true);
  for (const d of [pc, phone]) {
    assert.equal(n(d), 3);
    assert.equal(d.store.days['2026-03-01'].sec, 10);
    assert.ok(d.store.progress('a') && d.store.progress('b') && d.store.isFavorite('a'));
  }
});

test('해제한 즐겨찾기와 지운 기록이 되살아나지 않는다', async () => {
  const { pc, phone } = setup();
  pc.store.rate('a', 'good'); pc.store.toggleFavorite('a');
  await pc.login('u1'); await phone.login('u1');
  await pc.cloud.sync(); await phone.cloud.sync();
  phone.store.toggleFavorite('a');
  await phone.cloud.sync(); await pc.cloud.sync();
  assert.equal(pc.store.isFavorite('a'), false);
  pc.store.reset();
  await pc.cloud.sync(); await phone.cloud.sync();
  assert.equal(phone.store.progress('a'), undefined);
  assert.equal(n(phone), 0);
});

test('같은 문장을 양쪽에서 학습하면 나중 것을 남긴다', async () => {
  const { pc, phone, clock } = setup();
  await pc.login('u1'); await phone.login('u1');
  pc.store.rate('a', 'again');
  await pc.cloud.sync(); await phone.cloud.sync();
  clock.day = '2026-03-02'; pc.store.rate('a', 'hard');
  clock.day = '2026-03-03'; phone.store.rate('a', 'good');
  await phone.cloud.sync(); await pc.cloud.sync();
  assert.equal(pc.store.progress('a').last, '2026-03-03');
});

test('저장 뒤 응답이 끊겨도 두 번 더하지 않는다', async () => {
  const { srv, pc, phone } = setup();
  await pc.login('u1'); await phone.login('u1');
  pc.store.rate('a', 'good');
  srv.dropNext = true;
  assert.equal(await pc.cloud.sync(), false);
  phone.store.rate('b', 'good');
  await phone.cloud.sync(); // 그사이 다른 기기가 덮어 저장한다.
  pc.open();
  pc.store.rate('c', 'good');
  await pc.cloud.sync(); await phone.cloud.sync(); await pc.cloud.sync();
  assert.equal(n(pc), 3);
  assert.equal(n(phone), 3);
});

test('동시에 저장하면 다시 합치고, 동기화 중의 학습도 잃지 않는다', async () => {
  const { srv, pc, phone } = setup();
  await pc.login('u1'); await phone.login('u1');
  pc.store.rate('a', 'good'); phone.store.rate('b', 'good');
  const base = pc.store.snapshot('c');
  srv.beforeWrite = async () => { await phone.cloud.sync(); pc.store.rate('c', 'hard', base); };
  await pc.cloud.sync();
  pc.store.rate('c', 'good', base); // 동기화 뒤에 선택을 바꿔도 한 번만 센다.
  await pc.cloud.sync(); await phone.cloud.sync();
  assert.equal(n(pc), 3);
  assert.equal(n(phone), 3);
  assert.equal(phone.store.progress('c').interval, 7);
});

test('기기의 기록이 사라지거나 망가져도 클라우드 기록을 지우지 않는다', async () => {
  const { pc } = setup();
  pc.store.rate('a', 'good');
  await pc.login('u1'); await pc.cloud.sync();
  for (const broken of [null, '{oops']) {
    if (broken) pc.mem.set('hanmunjang:v1', broken); else pc.mem.delete('hanmunjang:v1');
    pc.open();
    pc.store.addSeconds(5);
    pc.open(); // 맞추기 전에 앱을 다시 열어도 마찬가지다.
    await pc.cloud.sync();
    assert.ok(pc.store.progress('a'));
  }
  assert.equal(n(pc), 1);
});

test('다른 계정으로 로그인하면 기록이 섞이지 않고, 다시 로그인해도 늘어나지 않는다', async () => {
  const { srv, pc } = setup();
  pc.store.rate('a', 'good');
  await pc.login('u1'); await pc.cloud.sync(); await pc.cloud.signOut();
  await pc.login('u1'); await pc.cloud.sync();
  assert.equal(n(pc), 1);
  await pc.cloud.signOut();
  await pc.login('u2'); await pc.cloud.sync();
  assert.equal(pc.store.progress('a'), undefined);
  assert.deepEqual(srv.rows.u2.state.progress, {});
});

test('연결이 끊기거나 로그인이 만료돼도 기기의 기록은 남는다', async () => {
  const { srv, pc } = setup();
  await pc.login('u1', { expires_in: 1 });
  assert.equal(await pc.cloud.sync(), true); // 자동 갱신
  pc.store.rate('a', 'good');
  srv.down = true;
  assert.equal(await pc.cloud.sync(), false);
  assert.ok(pc.cloud.user);
  srv.down = false;
  await pc.login('u1', { refresh_token: 'bad', expires_in: 1 });
  assert.equal(await pc.cloud.sync(), false);
  assert.equal(pc.cloud.user, null);
  assert.ok(pc.store.progress('a'));
});

test('직접 요청하지 않은 로그인 링크는 먼저 묻는다', async () => {
  const { pc } = setup();
  assert.equal(await pc.cloud.acceptLink('#access_token=u9.1&refresh_token=u9&expires_in=3600', async () => false), false);
  assert.equal(pc.cloud.user, null);
  await assert.rejects(pc.cloud.acceptLink('#error=access_denied&error_code=otp_expired', async () => true));
});

test('앱 로그인: 요청한 기기의 verifier로만 링크를 로그인으로 바꾼다', async () => {
  const { pc } = setup();
  const calls = [];
  const mem = new Map();
  const storage = { getItem: (k) => mem.get(k) ?? null, setItem: (k, v) => mem.set(k, v), removeItem: (k) => mem.delete(k) };
  const reply = (status, data) => ({ ok: status < 300, status, text: async () => JSON.stringify(data) });
  const cloud = createCloud({
    url: 'http://t', key: 'k', store: pc.store, storage, lock: (f) => f(),
    fetch: async (u, { body }) => {
      calls.push({ url: new URL(u), body: JSON.parse(body) });
      return u.includes('/token') ? reply(200, { access_token: 'x', refresh_token: 'y', expires_in: 3600, user: { id: 'u1', email: 'u1@x.kr' } }) : reply(200, {});
    },
  });
  await assert.rejects(cloud.acceptCode('com.x://login?code=abc')); // 요청한 적이 없는 로그인
  assert.equal(calls.length, 0);

  await cloud.sendLink('u1@x.kr', 'com.x://login', { pkce: true });
  await assert.rejects(cloud.acceptCode('com.x://login?error=access_denied&error_code=otp_expired'));
  assert.equal(cloud.user, null);

  await cloud.acceptCode('com.x://login?code=abc');
  const [otp, token] = calls;
  assert.equal(otp.url.searchParams.get('redirect_to'), 'com.x://login');
  const hash = Buffer.from(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(token.body.code_verifier))).toString('base64url');
  assert.equal(otp.body.code_challenge, hash);
  assert.equal(token.body.auth_code, 'abc');
  assert.equal(cloud.user.email, 'u1@x.kr');
  await assert.rejects(cloud.acceptCode('com.x://login?code=abc')); // 같은 링크를 두 번 쓸 수 없다.
});
