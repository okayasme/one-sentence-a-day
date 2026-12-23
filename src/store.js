// 학습 기록 저장소. 문장 콘텐츠(data/)와 완전히 분리되어 있다.
// 기기 간 동기화는 cloud.js가 state()와 replace()로 처리한다.
import { addDays, dayKey } from './dates.js';
import { forceStatus, schedule, statusOf } from './srs.js';

const KEY = 'hanmunjang:v1';
const DAY = /^\d{4}-\d{2}-\d{2}$/;
const RATING = ['good', 'hard', 'again', null];

export function localAdapter(storage = globalThis.localStorage) {
  return {
    load: () => storage.getItem(KEY),
    save: (text) => storage.setItem(KEY, text),
    keepBroken: (text) => storage.setItem(`${KEY}:broken`, text),
    onExternalChange(fn) {
      globalThis.addEventListener?.('storage', (e) => e.key === KEY && fn());
    },
  };
}

export const emptyState = () => ({
  version: 1,
  settings: { goal: 10, level: 1, mode: 'think' },
  progress: {},
  favorites: {},
  days: {},
});

const isObject = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
const count = (v) => (Number.isFinite(v) && v > 0 ? v : 0);

/** 저장본이나 백업 파일을 검사해 쓸 수 있는 값만 남긴다. 형식이 아예 다르면 예외. */
export function parseState(text) {
  const raw = JSON.parse(text);
  if (!isObject(raw) || raw.version !== 1 || !isObject(raw.progress)) {
    throw new Error('학습 기록 형식이 아닙니다.');
  }
  const s = emptyState();
  const set = raw.settings ?? {};
  if ([5, 10, 15, 20].includes(set.goal)) s.settings.goal = set.goal;
  if ([1, 2, 3, 4, 5].includes(set.level)) s.settings.level = set.level;
  if (['think', 'listen'].includes(set.mode)) s.settings.mode = set.mode;
  for (const [id, p] of Object.entries(raw.progress)) {
    if (isObject(p) && (p.last === null || DAY.test(p.last)) && DAY.test(p.due) && Number.isInteger(p.interval)) {
      s.progress[id] = {
        last: p.last,
        due: p.due,
        interval: p.interval,
        rating: RATING.includes(p.rating) ? p.rating : null,
      };
    }
  }
  for (const [id, on] of Object.entries(raw.favorites ?? {})) if (on) s.favorites[id] = 1;
  for (const [day, d] of Object.entries(raw.days ?? {})) {
    if (DAY.test(day) && isObject(d)) {
      s.days[day] = { n: count(d.n), r: count(d.r), sec: count(d.sec) };
    }
  }
  return s;
}

export function createStore(adapter, { now = () => new Date(), onError = () => {}, onChange = () => {} } = {}) {
  let state = emptyState();
  let stored = false; // 읽을 수 있는 기록이 기기에 있는가
  const today = () => dayKey(now());

  function read() {
    const text = adapter.load();
    stored = false;
    if (!text) return emptyState();
    try {
      const s = parseState(text);
      stored = true;
      return s;
    } catch {
      adapter.keepBroken?.(text); // 읽을 수 없는 기록도 지우지 않고 따로 남긴다.
      return emptyState();
    }
  }
  function save(byUser = true) {
    try {
      adapter.save(JSON.stringify(state));
      if (byUser) onChange();
      return true;
    } catch (e) {
      onError(e);
      return false;
    }
  }
  const day = (key = today()) => (state.days[key] ??= { n: 0, r: 0, sec: 0 });

  /** 하루에 같은 문장은 한 번만 센다. */
  function countToday(prev, t) {
    if (prev?.last === t) return null;
    const d = day(t);
    const r = prev && prev.due <= t ? 1 : 0;
    d.n += 1;
    d.r += r;
    return { t, r };
  }

  state = read();
  adapter.onExternalChange?.(() => { state = read(); });

  return {
    today,
    get settings() { return state.settings; },
    get days() { return state.days; },
    progress: (id) => state.progress[id],
    status: (id) => statusOf(state.progress[id], today()),
    isFavorite: (id) => id in state.favorites,

    setSetting(key, value) {
      state.settings[key] = value;
      save();
    },
    toggleFavorite(id) {
      if (id in state.favorites) delete state.favorites[id];
      else state.favorites[id] = 1;
      save();
      return id in state.favorites;
    },

    /** 카드에서 선택을 바꿀 수 있도록, 선택 전 상태를 떠 둔다. */
    snapshot(id) {
      const p = state.progress[id];
      return { p: p && { ...p }, counted: null };
    },
    rate(id, rating, base) {
      const t = today();
      if (base) {
        if (base.p) state.progress[id] = { ...base.p };
        else delete state.progress[id];
        const d = base.counted && state.days[base.counted.t];
        if (d) { d.n = Math.max(0, d.n - 1); d.r = Math.max(0, d.r - base.counted.r); }
      }
      const prev = state.progress[id];
      const counted = countToday(prev, t);
      if (base) base.counted = counted;
      state.progress[id] = schedule(prev, rating, t);
      save();
    },
    /** 듣고 따라 말하기: 평가 없이 연습만 기록한다. 새 문장은 당일 복습 대상이 된다. */
    practice(id) {
      const t = today();
      const prev = state.progress[id];
      if (prev?.last !== t) day(t).n += 1;
      state.progress[id] = prev
        ? { ...prev, last: t }
        : { last: t, due: t, interval: 0, rating: null };
      save();
    },
    setStatus(id, status) {
      const next = forceStatus(state.progress[id], status, today());
      if (next) state.progress[id] = next;
      else delete state.progress[id];
      save();
    },
    addSeconds(sec) {
      if (sec <= 0) return;
      day().sec += sec;
      save();
    },

    /** 동기화용. 기록이 사라졌거나 망가져 새로 시작한 상태라면 isStored는 false다. */
    state: () => state,
    isStored: () => stored,
    replace(fn) {
      const before = state;
      state = fn(state);
      if (!save(false)) { state = before; throw new Error('저장 공간이 부족합니다.'); }
      stored = true;
    },

    exportText: () => JSON.stringify(state, null, 1),
    importText(text) {
      const next = parseState(text);
      const before = state;
      state = next;
      if (!save()) { state = before; throw new Error('저장 공간이 부족합니다.'); }
    },
    reset() {
      state = emptyState();
      save();
    },
  };
}

/** 오늘 또는 어제까지 이어진 연속 학습 일수. */
export function streak(days, today) {
  const studied = (k) => (days[k]?.n ?? 0) > 0;
  let k = studied(today) ? today : addDays(today, -1);
  let n = 0;
  while (studied(k)) { n += 1; k = addDays(k, -1); }
  return n;
}

export function totals(days) {
  return Object.values(days).reduce(
    (a, d) => ({ reviews: a.reviews + d.r, sec: a.sec + d.sec }),
    { reviews: 0, sec: 0 },
  );
}
