import { LEVELS } from '../content.js';
import { buildDailyQueue, dueSentences } from '../session.js';
import { streak } from '../store.js';
import { icon } from '../ui.js';
import { modePicker, sharedActions } from './shared.js';

/** 오늘 말해 본 문장만큼 책이 꽂히는 책장. */
function bookshelf(done, goal) {
  const colors = ['var(--sage)', 'var(--terracotta)', 'var(--oat)', 'var(--sage-deep)', 'var(--brown)'];
  const unit = Math.min(238 / goal, 27);
  let x = 14;
  let books = '';
  for (let i = 0; i < goal; i++) {
    const w = unit * [0.92, 1.08, 0.84, 1.16, 1][i % 5];
    const h = [74, 86, 66, 80, 70, 90, 77][i % 7];
    const y = 118 - h;
    books += i < done
      ? `<g class="book"><rect x="${x}" y="${y}" width="${w - 1.5}" height="${h}" rx="2" fill="${colors[(i * 3) % 5]}"/>
         <path d="M${x} ${y + 11}h${w - 1.5}M${x} ${y + h - 13}h${w - 1.5}" stroke="var(--cream)" stroke-opacity=".5"/></g>`
      : `<rect class="slot" x="${x + 0.5}" y="${y}" width="${w - 2.5}" height="${h}" rx="2"/>`;
    x += w;
  }
  return `
    <svg class="shelf" viewBox="0 0 360 140" role="img" aria-label="오늘 목표 ${goal}문장 중 ${done}문장을 말해 봤어요">
      ${books}
      <path class="steam" d="M298 72c-6-8 6-11 0-20M311 72c-6-8 6-11 0-20"/>
      <path class="cup" d="M280 80h48v14a24 24 0 0 1-24 24 24 24 0 0 1-24-24z"/>
      <path class="cup-handle" d="M328 86h5a8 8 0 0 1 0 16h-7"/>
      <rect class="board" x="0" y="118" width="360" height="7" rx="3"/>
    </svg>`;
}

export function home(ctx) {
  const { store, content } = ctx;
  const { goal, level, mode } = store.settings;
  const today = store.days[store.today()]?.n ?? 0;
  const learned = content.sentences.filter((s) => store.progress(s.id)).length;
  const due = dueSentences(content.sentences, store).length;
  const days = streak(store.days, store.today());
  const left = goal - today;

  const greeting = today === 0
    ? '천천히 해도 괜찮아요.<br>한 문장씩 익혀봐요.'
    : '오늘도 조금씩,<br>영어와 가까워지기';
  const progress = left > 0
    ? (today === 0 ? `오늘은 ${goal}문장을 말해 볼까요?` : `오늘 ${today}문장, 목표까지 ${left}문장 남았어요.`)
    : `오늘 ${today}문장을 말했어요. 책장이 가득 찼네요.`;

  return {
    title: '홈',
    html: `
      <div class="home">
        <header class="home-head">
          <h1 tabindex="-1">${greeting}</h1>
          <a class="round" href="#/settings" aria-label="설정">${icon('gear')}</a>
        </header>
        <section class="today" aria-label="오늘의 학습">
          ${bookshelf(Math.min(today, goal), goal)}
          <p class="today-text">${progress}</p>
          <button class="primary wide" data-act="start" data-key="start">${left > 0 ? '오늘의 학습 시작' : '조금 더 연습하기'}</button>
          ${modePicker(mode)}
          <button class="level-line" data-act="level" data-key="level">
            <span>Level ${level} · ${LEVELS[level - 1].name}</span><span class="link">바꾸기</span>
          </button>
        </section>
        <section class="review-line">
          <div>
            <h2>${due ? `다시 만날 문장이 ${due}개 있어요` : '지금은 복습할 문장이 없어요'}</h2>
            <p>${due ? '잊어버리기 전에 한 번 더 말해 봐요.' : '학습한 문장은 알맞은 때에 여기로 돌아와요.'}</p>
          </div>
          <button class="secondary" data-act="review" data-key="review" ${due ? '' : 'disabled'}>복습 시작</button>
        </section>
        <dl class="facts">
          <div><dt>오늘 학습</dt><dd>${today}<small>문장</small></dd></div>
          <div><dt>누적 학습</dt><dd>${learned}<small>문장</small></dd></div>
          <div><dt>연속 학습</dt><dd>${days}<small>일</small></dd></div>
        </dl>
      </div>`,
    on: {
      ...sharedActions(ctx),
      start: () => ctx.startSession({
        queue: buildDailyQueue(content.pick({ level }), store, { size: left > 0 ? left : 5, mode }),
        title: '오늘의 학습',
      }),
      review: () => ctx.startReview(),
    },
  };
}
