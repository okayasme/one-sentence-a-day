import { createPlayer } from './audio.js';
import { createCloud } from './cloud.js';
import { SUPABASE_KEY, SUPABASE_URL } from './config.js';
import { loadContent } from './content.js';
import { APP_LOGIN, native } from './native.js';
import { createSession, dueSentences } from './session.js';
import { createStore, localAdapter } from './store.js';
import { choose, toast } from './ui.js';
import { categories, category, favorites, review } from './views/browse.js';
import { home } from './views/home.js';
import { settings, stats } from './views/stats.js';
import { createStudy, done } from './views/study.js';

const root = document.getElementById('view');
const REVIEW_SIZE = 20;

let session = null;
let study = null;
let view = null;
let path = '';

const ctx = {
  local: {}, // 화면을 떠나면 비워지는 임시 상태
  store: createStore(localAdapter(), {
    onError: () => toast('기록을 저장하지 못했어요. 기기의 저장 공간을 확인해 주세요.'),
    onChange: () => syncSoon(),
  }),
  cloud: null,
  player: createPlayer(() => { if (path === '/study') ctx.render(); }),
  content: null,
  go(hash) {
    if (location.hash === hash) navigate();
    else location.hash = hash;
  },
  startSession({ queue, title, mode = ctx.store.settings.mode }) {
    if (!queue.length) return;
    session = createSession({ queue, title, mode, back: location.hash || '#/' });
    study = createStudy(ctx, session);
    ctx.go('#/study');
  },
  /** 복습은 스스로 떠올려야 하므로 항상 '생각하고 말하기'로 진행한다. */
  startReview() {
    ctx.startSession({
      queue: dueSentences(ctx.content.sentences, ctx.store).slice(0, REVIEW_SIZE),
      title: '복습', mode: 'think',
    });
  },
  /** 화면을 다시 그린다. focusOn이 없으면 누르던 버튼에 초점을 유지한다. */
  render(focusOn) {
    const key = document.activeElement?.dataset?.key;
    view = resolve(path);
    if (!view) { location.replace('#/'); return; }
    document.title = `${view.title} · 한 문장씩`;
    document.body.classList.toggle('focus-mode', Boolean(view.focus));
    root.innerHTML = view.html;
    const target = focusOn
      ? root.querySelector(focusOn)
      : key && root.querySelector(`[data-key="${CSS.escape(key)}"]`);
    target?.focus({ preventScroll: true });
    for (const a of document.querySelectorAll('.nav a')) {
      const on = a.dataset.match.split(' ').includes(path.split('/')[1]);
      if (on) a.setAttribute('aria-current', 'page');
      else a.removeAttribute('aria-current');
    }
  },
};

if (SUPABASE_KEY) {
  ctx.cloud = createCloud({ url: SUPABASE_URL, key: SUPABASE_KEY, store: ctx.store, onChange: refresh });
}
let syncTimer = null;
function syncSoon() {
  if (!ctx.cloud?.user) return;
  clearTimeout(syncTimer);
  syncTimer = setTimeout(syncNow, 4000);
}
function syncNow() {
  clearTimeout(syncTimer);
  syncTimer = null;
  ctx.cloud?.sync();
}
/** 동기화가 끝나면 화면의 숫자를 새로 그린다. 학습 중이거나 입력 중이면 방해하지 않는다. */
function refresh() {
  if (!ctx.content || path === '' || path === '/study' || path === '/done') return;
  if (document.getElementById('sheet').open || document.activeElement?.matches('input')) return;
  ctx.render();
}

function resolve(p) {
  const [, name, a, b] = p.split('/');
  switch (name) {
    case '': return home(ctx);
    case 'categories': return categories(ctx);
    case 'category': return category(ctx, a, b);
    case 'review': return review(ctx);
    case 'favorites': return favorites(ctx);
    case 'stats': return stats(ctx);
    case 'settings': return settings(ctx);
    case 'study': return session?.current ? study.view() : null;
    case 'done': return session && !session.current ? done(ctx, session) : null;
    default: return null;
  }
}

function navigate() {
  const next = location.hash.slice(1) || '/';
  if (path === '/study' && next !== '/study') study?.leave();
  if (next === '/study') study?.resume();
  const sameCategory = path.startsWith('/category/') && next.split('/')[2] === path.split('/')[2];
  const first = path === '';
  path = next;
  ctx.local = {};
  if (sameCategory) { ctx.render(); return; }
  ctx.render(first ? undefined : 'h1');
  window.scrollTo(0, 0);
  if (native) return; // 안드로이드 WebView는 떠오르는 효과 도중에 글자 일부를 빠뜨리고 그릴 때가 있다.
  root.classList.remove('enter');
  void root.offsetWidth;
  root.classList.add('enter');
}

root.addEventListener('click', (e) => {
  const el = e.target.closest('[data-act]');
  if (el && !el.disabled) view?.on?.[el.dataset.act]?.(el.dataset);
});
document.addEventListener('keydown', (e) => {
  if (path === '/study' && !e.metaKey && !e.ctrlKey && !e.altKey && !e.repeat) study?.key(e);
});
document.addEventListener('visibilitychange', () => {
  if (!document.hidden || syncTimer) syncNow();
  if (path === '/study') { if (document.hidden) study.leave(); else { study.resume(); ctx.render(); } }
  else if (!document.hidden && ctx.content && path !== '/done') ctx.render(); // 자정이 지났거나 다른 탭에서 학습했을 수 있다.
});

/** 로그인 메일의 링크로 들어왔다면 주소에서 인증 정보를 바로 지우고 로그인한다. */
async function finishLogin(hash) {
  if (!ctx.cloud || !/[#&](access_token|error|error_code)=/.test(hash)) return;
  try {
    const ok = await ctx.cloud.acceptLink(hash, (email) => choose({
      title: '이 계정으로 로그인할까요?',
      lead: `${email} 계정과 이 기기의 학습 기록을 합쳐요. 직접 요청한 로그인이 아니라면 닫아 주세요.`,
      options: [{ value: true, label: '로그인하기' }],
    }));
    if (!ok) return;
    toast('로그인했어요. 이제 기록이 다른 기기에서도 이어져요.');
  } catch {
    toast('로그인 링크가 만료됐거나 이미 사용됐어요. 설정에서 다시 받아 주세요.');
  }
}

/** 앱에서만: 기기의 뒤로 가기 버튼과, 로그인 메일의 링크로 앱이 열리는 경우를 처리한다. */
function startNative() {
  native.App.addListener('backButton', () => {
    const sheet = document.getElementById('sheet');
    if (sheet.open) sheet.close('');
    else if (path === '/') native.App.minimizeApp();
    else history.back();
  });
  native.App.addListener('appUrlOpen', async ({ url }) => {
    if (!ctx.cloud || !url.startsWith(APP_LOGIN)) return;
    ctx.go('#/settings');
    try {
      await ctx.cloud.acceptCode(url);
      toast('로그인했어요. 이제 기록이 다른 기기에서도 이어져요.');
      syncNow();
    } catch {
      toast('로그인 링크가 만료됐거나 이미 사용됐어요. 설정에서 다시 받아 주세요.');
    }
    refresh();
  });
}

async function start() {
  const link = /[#&](access_token|error|error_code)=/.test(location.hash) ? location.hash : '';
  if (link) history.replaceState(null, '', `${location.pathname}#/settings`);
  try {
    ctx.content = await loadContent();
  } catch {
    root.innerHTML = `<div class="empty"><h1>문장을 불러오지 못했어요</h1>
      <p>인터넷 연결을 확인하고 다시 열어 주세요.</p><button class="secondary" id="retry">다시 시도</button></div>`;
    document.getElementById('retry').onclick = () => location.reload();
    return;
  }
  window.addEventListener('hashchange', navigate);
  navigate();
  await finishLogin(link);
  ctx.cloud?.sync();
  refresh();
  if (native) startNative();
}
start();
window.addEventListener('online', syncNow);

const isLocal = ['localhost', '127.0.0.1'].includes(location.hostname);
if ('serviceWorker' in navigator && !isLocal) {
  navigator.serviceWorker.register('sw.js').catch(() => {}); // 막혀 있으면 오프라인 기능 없이 쓴다.
}
