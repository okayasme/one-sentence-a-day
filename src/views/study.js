import { RATINGS } from '../srs.js';
import { bar, esc, icon } from '../ui.js';
import { favButton, MODES } from './shared.js';

const IDLE_LIMIT = 90; // 자리를 비운 시간은 학습 시간으로 세지 않는다.

/** 카드 한 장의 상태와 학습 시간을 관리한다. */
export function createStudy(ctx, session) {
  const { store, player } = ctx;
  let revealed = false;
  let justRevealed = false; // 정답이 나타나는 움직임은 한 번만
  let rating = null;
  let base = null;
  let since = Date.now();

  const tick = () => {
    const sec = Math.round((Date.now() - since) / 1000);
    since = Date.now();
    store.addSeconds(Math.min(sec, IDLE_LIMIT));
  };
  const prepare = () => {
    revealed = false;
    rating = null;
    base = session.current ? store.snapshot(session.current.id) : null;
    player.load(session.current?.audio ?? null);
  };
  prepare();

  const listenMode = session.mode === 'listen';
  const canGoNext = () => revealed && (listenMode || rating);

  const on = {
    fav: ({ id }) => { store.toggleFavorite(id); ctx.render(); },
    reveal: () => {
      if (revealed) return;
      tick();
      revealed = true;
      justRevealed = true;
      if (listenMode && session.current.audio) player.toggle();
      ctx.render('#answer');
    },
    listen: () => { tick(); player.toggle(); },
    replay: () => { tick(); player.replay(); },
    retry: () => {
      tick();
      player.stop();
      revealed = false;
      ctx.render('[data-act="reveal"]');
    },
    rate: ({ id }) => {
      rating = id;
      store.rate(session.current.id, id, base);
      ctx.render();
    },
    next: () => {
      if (!canGoNext()) return;
      tick();
      if (listenMode) store.practice(session.current.id);
      const more = session.next(rating);
      prepare();
      if (more) ctx.render('#prompt');
      else ctx.go('#/done');
    },
  };

  const audioButtons = (s) => {
    if (!s.audio || player.state === 'error') {
      return `<button class="secondary" disabled>${icon('play')}발음 듣기</button>
        <p class="audio-note">${s.audio ? '음성 파일을 열지 못했어요.' : '원어민 녹음을 준비하고 있어요.'}</p>`;
    }
    const playing = player.state === 'playing';
    const label = playing ? '일시정지' : player.state === 'paused' ? '이어 듣기' : '발음 듣기';
    return `<button class="secondary" data-act="listen" data-key="listen">${icon(playing ? 'pause' : 'play')}${label}</button>
      <button class="secondary" data-act="replay" data-key="replay">${icon('replay')}처음부터</button>`;
  };

  return {
    on,
    resume: () => { since = Date.now(); },
    leave: () => { tick(); player.stop(); },
    key(e) {
      if (e.target.closest?.('button, a, dialog')) {
        if (e.key === ' ' || e.key === 'Enter') return;
      }
      if (e.key === ' ' && !revealed) { e.preventDefault(); on.reveal(); }
      else if (revealed && !listenMode && ['1', '2', '3'].includes(e.key)) on.rate({ id: RATINGS[e.key - 1].id });
      else if (e.key === 'ArrowRight' || e.key === 'Enter') on.next();
    },
    view() {
      const s = session.current;
      const c = ctx.content.category(s.category);
      const answer = !revealed ? '' : `
        <div class="answer ${justRevealed ? 'appear' : ''}" id="answer" tabindex="-1">
          <p class="en" lang="en">${esc(s.en)}</p>
          ${s.alt.length ? `<div class="alts"><h2>이렇게 말해도 좋아요</h2>
            ${s.alt.map((a) => `<p lang="en">${esc(a)}</p>`).join('')}</div>` : ''}
          <div class="audio">${audioButtons(s)}
            <button class="secondary" data-act="retry" data-key="retry">다시 연습</button></div>
        </div>`;
      justRevealed = false;
      const hint = listenMode
        ? '뜻을 먼저 떠올린 뒤, 영어 문장을 열어 보세요.'
        : '영어로 어떻게 말할까요? 소리 내어 말해 보세요.';
      const controls = !revealed
        ? `<button class="primary wide" data-act="reveal" data-key="reveal">${listenMode ? '영어 문장 보기' : '정답 확인'}</button>`
        : `${listenMode ? '<p class="ask">소리 내어 한 번 따라 말해 보세요.</p>' : `
          <p class="ask" id="ask">한 번 더 말해 보고, 어땠는지 골라 주세요.</p>
          <div class="ratings" role="group" aria-labelledby="ask">
            ${RATINGS.map((r) => `<button class="rating ${r.id}" data-act="rate" data-id="${r.id}" data-key="rate-${r.id}"
              aria-pressed="${rating === r.id}">${r.label}</button>`).join('')}
          </div>`}
          <button class="primary wide" data-act="next" data-key="next" ${canGoNext() ? '' : 'disabled'}>
            ${session.number === session.total && rating !== 'again' ? '마무리하기' : '다음 문장'}</button>`;
      return {
        title: session.title,
        focus: true,
        html: `
          <div class="study ${revealed ? 'is-open' : ''}">
            <header class="study-head">
              <a class="round" href="${session.back}" aria-label="학습 그만하기">${icon('close')}</a>
              <div class="study-where"><strong>${esc(c.name)}</strong><span>${MODES[session.mode].name}</span></div>
              ${favButton(s, store)}
            </header>
            <div class="study-progress">${bar(session.number - 1, session.total)}
              <span><span class="sr">현재 문장 </span>${session.number} / ${session.total}</span></div>
            <div class="card">
              <h1 class="prompt" id="prompt" tabindex="-1">${esc(s.ko)}</h1>
              ${revealed ? '' : `<p class="hint">${hint}</p>`}
              ${answer}
            </div>
            <div class="controls">${controls}</div>
          </div>`,
        on,
      };
    },
  };
}

export function done(ctx, session) {
  const n = session.uniqueCount;
  return {
    title: '학습 마무리',
    focus: true,
    html: `
      <div class="done">
        <svg viewBox="0 0 160 110" aria-hidden="true">
          <path class="steam" d="M66 32c-6-8 6-12 0-22M82 32c-6-8 6-12 0-22"/>
          <path class="cup" d="M44 42h60v18a28 28 0 0 1-28 28h-4a28 28 0 0 1-28-28z"/>
          <path class="cup-handle" d="M104 49h7a10 10 0 0 1 0 20h-9"/>
          <path class="line" d="M30 96h90"/>
        </svg>
        <h1 tabindex="-1">${n}문장을 영어로 말해 봤어요</h1>
        <p>잠깐 숨을 돌려도 좋아요. 익힌 문장은 알맞은 때에 다시 찾아올게요.</p>
        <a class="primary wide" href="#/">홈으로</a>
        <a class="quiet wide" href="${session.back === '#/' ? '#/categories' : session.back}">조금 더 둘러보기</a>
      </div>`,
  };
}
