import { createPlayer } from './audio.js';
import { loadContent } from './content.js';
import { createSession, dueSentences } from './session.js';
import { createStore, localAdapter } from './store.js';
import { toast } from './ui.js';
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
    onError: () => toast('기록을 저장하지 못했어요. 브라우저 저장 공간을 확인해 주세요.'),
  }),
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
  if (path === '/study') { if (document.hidden) study.leave(); else { study.resume(); ctx.render(); } }
  else if (!document.hidden && ctx.content && path !== '/done') ctx.render(); // 자정이 지났거나 다른 탭에서 학습했을 수 있다.
});

async function start() {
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
}
start();

const isLocal = ['localhost', '127.0.0.1'].includes(location.hostname);
if ('serviceWorker' in navigator && !isLocal) {
  navigator.serviceWorker.register('sw.js').catch(() => {}); // 막혀 있으면 오프라인 기능 없이 쓴다.
}
