import { LEVELS } from '../content.js';
import { buildQueue, dueSentences } from '../session.js';
import { bar, esc, icon } from '../ui.js';
import { empty, modePicker, sentenceRow, sharedActions } from './shared.js';

const SESSION_SIZE = 10;
const LIST_STEP = 30;

const learnedIn = (list, store) => list.filter((s) => store.progress(s.id)).length;

export function categories({ store, content }) {
  return {
    title: '카테고리',
    html: `
      <header class="page-head"><h1 tabindex="-1">어떤 순간의 영어가 필요하세요?</h1></header>
      <ul class="cats">
        ${content.categories.map((c) => {
          const list = content.pick({ category: c.id });
          const n = learnedIn(list, store);
          return `<li><a class="cat" href="#/category/${c.id}">
            <span class="cat-icon">${icon(c.id)}</span>
            <span class="cat-name">${esc(c.name)}</span>
            <span class="cat-note">${esc(c.note)}</span>
            ${bar(n, list.length)}
            <span class="cat-count">${list.length}문장 중 ${n}문장 학습</span>
          </a></li>`;
        }).join('')}
      </ul>`,
  };
}

export function category(ctx, id, levelParam) {
  const { store, content } = ctx;
  const c = content.category(id);
  if (!c) return null;
  const level = Number(levelParam) || 0;
  const list = content.pick({ category: id, level });
  const { mode } = store.settings;
  const shown = ctx.local.shown ?? LIST_STEP;
  const levelLink = (l, name) => {
    const inLevel = content.pick({ category: id, level: l });
    const n = learnedIn(inLevel, store);
    return `<li><a class="level" href="#/category/${id}${l ? `/${l}` : ''}" ${l === level ? 'aria-current="true"' : ''}>
      <span class="level-no">${l ? `Level ${l}` : '전체'}</span>
      <span class="level-name">${name}</span>
      <span class="level-count">${n} / ${inLevel.length}</span>${bar(n, inLevel.length)}</a></li>`;
  };
  return {
    title: c.name,
    html: `
      <header class="page-head with-back">
        <a class="round" href="#/categories" aria-label="카테고리로 돌아가기">${icon('back')}</a>
        <h1 tabindex="-1">${esc(c.name)}</h1>
      </header>
      <ul class="levels">
        ${levelLink(0, '모든 난이도를 섞어서')}
        ${LEVELS.map((l) => levelLink(l.id, l.name)).join('')}
      </ul>
      <section class="start-box">
        ${modePicker(mode)}
        <button class="primary wide" data-act="start" data-key="start" ${list.length ? '' : 'disabled'}>
          ${list.length ? `${Math.min(SESSION_SIZE, list.length)}문장 연습 시작` : '문장을 준비하고 있어요'}</button>
      </section>
      ${list.length ? `<h2 class="list-title">문장 살펴보기</h2>
      <ul class="rows">${list.slice(0, shown).map((s) => sentenceRow(s, ctx)).join('')}</ul>` : ''}
      ${list.length > shown ? '<button class="quiet wide" data-act="more" data-key="more">더 보기</button>' : ''}`,
    on: {
      ...sharedActions(ctx),
      more: () => { ctx.local.shown = shown + LIST_STEP; ctx.render(); },
      start: () => ctx.startSession({
        queue: buildQueue(list, store, { size: SESSION_SIZE, mode }), title: c.name,
      }),
    },
  };
}

export function review(ctx) {
  const { store, content } = ctx;
  const due = dueSentences(content.sentences, store);
  const later = content.sentences
    .filter((s) => store.progress(s.id)?.due > store.today())
    .sort((a, b) => store.progress(a.id).due.localeCompare(store.progress(b.id).due));
  const shown = ctx.local.shown ?? LIST_STEP;
  return {
    title: '복습',
    html: `
      <header class="page-head"><h1 tabindex="-1">${due.length ? `오늘 다시 만날 문장 ${due.length}개` : '복습'}</h1></header>
      ${due.length ? `
        <button class="primary wide" data-act="review" data-key="review">복습 시작</button>
        <ul class="rows">${due.slice(0, shown).map((s) => sentenceRow(s, ctx)).join('')}</ul>`
      : empty('오늘 복습은 모두 마쳤어요', later.length
        ? '다음 문장이 돌아올 때까지 편히 쉬어도 좋아요.'
        : '문장을 학습하면 알맞은 때에 여기로 돌아와요.',
      '<a class="secondary" href="#/">홈에서 학습하기</a>')}
      ${later.length ? `<h2 class="list-title">다가오는 복습</h2>
        <ul class="rows">${later.slice(0, shown).map((s) => sentenceRow(s, ctx)).join('')}</ul>` : ''}
      ${Math.max(due.length, later.length) > shown ? '<button class="quiet wide" data-act="more" data-key="more">더 보기</button>' : ''}`,
    on: {
      ...sharedActions(ctx),
      more: () => { ctx.local.shown = shown + LIST_STEP; ctx.render(); },
      review: () => ctx.startReview(),
    },
  };
}

export function favorites(ctx) {
  const { store, content } = ctx;
  const list = content.sentences.filter((s) => store.isFavorite(s.id));
  return {
    title: '즐겨찾기',
    html: `
      <header class="page-head"><h1 tabindex="-1">즐겨찾기</h1></header>
      ${list.length ? `
        <section class="start-box">
          ${modePicker(store.settings.mode)}
          <button class="primary wide" data-act="start" data-key="start">즐겨찾기 ${list.length}문장 연습</button>
        </section>
        <ul class="rows">${list.map((s) => sentenceRow(s, ctx)).join('')}</ul>`
      : empty('아직 담아 둔 문장이 없어요', '마음에 드는 문장이나 어려운 문장에서 하트를 눌러 보세요.',
        '<a class="secondary" href="#/categories">문장 둘러보기</a>')}`,
    on: {
      ...sharedActions(ctx),
      start: () => ctx.startSession({
        queue: buildQueue(list, store, { size: list.length, mode: store.settings.mode }), title: '즐겨찾기',
      }),
    },
  };
}
