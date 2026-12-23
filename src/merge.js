// 두 기기의 학습 기록 합치기. base는 마지막으로 서로 같았던 기록이다.
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

function mergeMap(base, a, b, pick) {
  const out = {};
  for (const id of new Set([...Object.keys(a), ...Object.keys(b)])) {
    const v = same(a[id], b[id]) || same(b[id], base[id]) ? a[id] : same(a[id], base[id]) ? b[id] : pick(a[id], b[id]);
    if (v !== undefined) out[id] = v;
  }
  return out;
}

/** 양쪽에서 모두 바뀐 문장은 나중에 학습한 쪽을, 같은 날이면 먼저 복습하게 되는 쪽을 남긴다. */
function pickProgress(a, b) {
  if (!a || !b) return a ?? b;
  if (a.last !== b.last) return (a.last ?? '') > (b.last ?? '') ? a : b;
  return a.due <= b.due ? a : b;
}

export function mergeStates(base, a, b) {
  const days = {};
  for (const key of new Set([...Object.keys(a.days), ...Object.keys(b.days)])) {
    const at = (s, f) => s.days[key]?.[f] ?? 0;
    const sum = (f) => Math.max(0, at(a, f) + at(b, f) - at(base, f)); // 각 기기에서 늘어난 만큼 더한다.
    const d = { n: sum('n'), r: sum('r'), sec: sum('sec') };
    if (d.n || d.r || d.sec) days[key] = d;
  }
  const settings = {};
  for (const k of Object.keys(b.settings)) settings[k] = a.settings[k] !== base.settings[k] ? a.settings[k] : b.settings[k];
  return {
    version: 1,
    settings,
    progress: mergeMap(base.progress, a.progress, b.progress, pickProgress),
    favorites: mergeMap(base.favorites, a.favorites, b.favorites, (x, y) => x ?? y),
    days,
  };
}
