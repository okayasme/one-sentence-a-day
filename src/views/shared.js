import { LEVELS } from '../content.js';
import { dueLabel } from '../dates.js';
import { STATUS } from '../srs.js';
import { choose, esc, icon } from '../ui.js';

export const MODES = {
  think: { name: '생각하고 말하기', note: '한국어를 보고 스스로 영어를 떠올려요' },
  listen: { name: '듣고 따라 말하기', note: '배운 문장을 듣고 소리 내어 따라 해요' },
};

export const modePicker = (mode) => `
  <div class="modes" role="group" aria-label="학습 모드">
    ${Object.entries(MODES).map(([id, m]) => `
      <button data-act="mode" data-id="${id}" data-key="mode-${id}" aria-pressed="${id === mode}">${m.name}</button>`).join('')}
  </div>
  <p class="mode-note">${MODES[mode].note}</p>`;

export const favButton = (s, store) => {
  const on = store.isFavorite(s.id);
  return `<button class="round fav" data-act="fav" data-id="${s.id}" data-key="fav-${s.id}" aria-pressed="${on}"
    aria-label="즐겨찾기: ${esc(s.ko)}">${icon('heart')}</button>`;
};

/** 목록에는 한국어만 보인다. 영어는 연습 화면에서 정답을 확인할 때만 나온다. */
export const sentenceRow = (s, { store }) => {
  const status = store.status(s.id);
  const p = store.progress(s.id);
  const when = p && status !== 'review' ? ` · ${dueLabel(p.due, store.today())} 복습` : '';
  return `
    <li class="row">
      <button class="row-main" data-act="status" data-id="${s.id}" data-key="row-${s.id}">
        <span class="ko">${esc(s.ko)}</span>
        <span class="meta"><i class="dot ${status}"></i>${STATUS[status]}${when}</span>
      </button>
      ${favButton(s, store)}
    </li>`;
};

/** 여러 화면에서 함께 쓰는 동작. */
export const sharedActions = (ctx) => ({
  mode: ({ id }) => { ctx.store.setSetting('mode', id); ctx.render(); },
  fav: ({ id }) => { ctx.store.toggleFavorite(id); ctx.render(); },
  status: async ({ id }) => {
    const s = ctx.content.byId.get(id);
    const now = ctx.store.status(id);
    const picked = await choose({
      title: s.ko,
      lead: '이 문장을 바로 연습하거나 학습 상태를 바꿀 수 있어요.',
      options: [
        { value: 'practice', label: '이 문장 연습하기' },
        { value: 'new', label: STATUS.new, note: '기록을 지우고 처음부터', current: now === 'new' },
        { value: 'learning', label: STATUS.learning, note: '3일 뒤 복습', current: now === 'learning' },
        { value: 'review', label: STATUS.review, note: '오늘 복습', current: now === 'review' },
        { value: 'mastered', label: STATUS.mastered, note: '14일 뒤 복습', current: now === 'mastered' },
      ],
    });
    if (picked === 'practice') ctx.startSession({ queue: [s], title: ctx.content.category(s.category).name });
    else if (picked && picked !== now) { ctx.store.setStatus(id, picked); ctx.render(); }
  },
  level: async () => {
    const picked = await choose({
      title: '어떤 문장부터 만나볼까요?',
      options: LEVELS.map((l) => ({
        value: l.id, label: `Level ${l.id}`, note: l.name, current: l.id === ctx.store.settings.level,
      })),
    });
    if (picked) { ctx.store.setSetting('level', picked); ctx.render(); }
  },
});

export const empty = (title, text, action = '') => `
  <div class="empty">
    <svg viewBox="0 0 120 80" aria-hidden="true">
      <path class="steam" d="M50 24c-5-6 5-9 0-16M62 24c-5-6 5-9 0-16"/>
      <path class="cup" d="M34 32h44v14a18 18 0 0 1-18 18h-8a18 18 0 0 1-18-18z"/>
      <path class="line" d="M78 37h5a8 8 0 0 1 0 16h-6M24 70h64"/>
    </svg>
    <h2>${title}</h2><p>${text}</p>${action}
  </div>`;
