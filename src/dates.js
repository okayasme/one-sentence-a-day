// 날짜는 모두 사용자의 현지 시간 기준 'YYYY-MM-DD' 문자열로 다룬다.
export function dayKey(date = new Date()) {
  const p = (n) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${p(date.getMonth() + 1)}-${p(date.getDate())}`;
}

const toUTC = (key) => {
  const [y, m, d] = key.split('-').map(Number);
  return Date.UTC(y, m - 1, d);
};

export function addDays(key, n) {
  return new Date(toUTC(key) + n * 86400000).toISOString().slice(0, 10);
}

export const daysBetween = (from, to) => Math.round((toUTC(to) - toUTC(from)) / 86400000);

export const weekdayOf = (key) => '일월화수목금토'[new Date(toUTC(key)).getUTCDay()];

export function dueLabel(due, today) {
  const n = daysBetween(today, due);
  if (n <= 0) return '오늘';
  if (n === 1) return '내일';
  return `${n}일 뒤`;
}
