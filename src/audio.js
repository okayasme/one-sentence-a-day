// 미리 녹음된 음성 파일만 재생한다. 음성 합성(TTS)은 쓰지 않는다.
export function createPlayer(onChange = () => {}) {
  const el = new Audio();
  el.preload = 'auto';
  let state = 'idle'; // idle | playing | paused | error
  let rate = 1;
  const set = (s) => { if (s !== state) { state = s; onChange(s); } };

  el.addEventListener('playing', () => set('playing'));
  el.addEventListener('pause', () => { if (!el.ended && state === 'playing') set('paused'); });
  el.addEventListener('ended', () => set('idle'));
  el.addEventListener('error', () => { if (el.getAttribute('src')) set('error'); });

  const play = () => el.play().catch((e) => {
    // 자동 재생이 막힌 경우는 오류가 아니다. 버튼을 누르면 재생된다.
    if (e.name === 'NotAllowedError' || e.name === 'AbortError') return;
    set('error');
  });

  return {
    get state() { return state; },
    load(src) {
      el.pause();
      state = 'idle';
      if (src) { el.src = src; el.defaultPlaybackRate = rate; el.playbackRate = rate; }
      else el.removeAttribute('src');
    },
    toggle() { if (state === 'playing') el.pause(); else play(); },
    replay() { el.currentTime = 0; play(); },
    stop() { el.pause(); state = 'idle'; },
    /** 재생 속도 조절 화면을 추가할 때 사용할 자리. */
    setRate(r) { rate = r; el.defaultPlaybackRate = r; el.playbackRate = r; },
  };
}
