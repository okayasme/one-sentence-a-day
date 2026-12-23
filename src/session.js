// 어떤 문장을 어떤 순서로 연습할지 정한다.

const lastOf = (store) => (s) => store.progress(s.id)?.last ?? '';
const oldestFirst = (list, store) => {
  const last = lastOf(store);
  return [...list].sort((a, b) => last(a).localeCompare(last(b)));
};

/** 여러 카테고리의 문장을 번갈아 섞는다. */
function interleave(list) {
  const groups = new Map();
  for (const s of list) {
    if (!groups.has(s.category)) groups.set(s.category, []);
    groups.get(s.category).push(s);
  }
  const lanes = [...groups.values()];
  const out = [];
  for (let i = 0; out.length < list.length; i++) {
    for (const lane of lanes) if (lane[i]) out.push(lane[i]);
  }
  return out;
}

export function dueSentences(list, store) {
  const today = store.today();
  return list
    .filter((s) => store.progress(s.id)?.due <= today)
    .sort((a, b) => store.progress(a.id).due.localeCompare(store.progress(b.id).due));
}

/** 생각하고 말하기는 복습 → 새 문장 순, 듣고 따라 말하기는 배운 문장부터. */
export function buildQueue(list, store, { size, mode }) {
  const seen = list.filter((s) => store.progress(s.id));
  const fresh = interleave(list.filter((s) => !store.progress(s.id)));
  if (mode === 'listen') return [...oldestFirst(seen, store), ...fresh].slice(0, size);
  const due = dueSentences(seen, store);
  const rest = oldestFirst(seen.filter((s) => !due.includes(s)), store);
  return [...due, ...fresh, ...rest].slice(0, size);
}

/** 홈의 '오늘의 학습': 새 문장이 먼저, 복습은 따로 안내한다. */
export function buildDailyQueue(list, store, { size, mode }) {
  if (mode === 'listen') return buildQueue(list, store, { size, mode });
  const fresh = interleave(list.filter((s) => !store.progress(s.id)));
  const seen = oldestFirst(list.filter((s) => store.progress(s.id)), store);
  return [...fresh, ...seen].slice(0, size);
}

const MAX_REPEATS = 2;

export function createSession({ queue, mode, title, back }) {
  const items = [...queue];
  const repeats = new Map();
  let index = 0;
  return {
    mode, title, back,
    get current() { return items[index]; },
    get number() { return index + 1; },
    get total() { return items.length; },
    get uniqueCount() { return new Set(items.slice(0, index).map((s) => s.id)).size; },
    /** '다시 연습할게요'를 고른 문장은 이번 묶음 끝에 한 번 더 나온다. */
    next(rating) {
      const s = items[index];
      const n = repeats.get(s.id) ?? 0;
      if (rating === 'again' && n < MAX_REPEATS) {
        repeats.set(s.id, n + 1);
        items.push(s);
      }
      index += 1;
      return items[index];
    },
  };
}
