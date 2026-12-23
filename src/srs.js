// 복습 주기 규칙. 화면이나 저장소를 모르는 순수 함수만 둔다.
import { addDays } from './dates.js';

export const INTERVALS = { again: 0, hard: 1, normal: 3, well: 7, mastered: 14 };

export const RATINGS = [
  { id: 'good', label: '잘 기억했어요' },
  { id: 'hard', label: '조금 어려웠어요' },
  { id: 'again', label: '다시 연습할게요' },
];

export const STATUS = {
  new: '신규 문장',
  learning: '학습 중',
  review: '복습 필요',
  mastered: '충분히 익힘',
};

/** 저장된 기록으로부터 현재 상태를 구한다. 복습일이 되면 '복습 필요'가 된다. */
export function statusOf(p, today) {
  if (!p) return 'new';
  if (p.due <= today) return 'review';
  return p.interval >= INTERVALS.mastered ? 'mastered' : 'learning';
}

/**
 * 학습자의 선택으로 다음 복습일을 정한다.
 *  다시 연습 → 오늘 / 어려움 → 1일
 *  잘 기억   → 처음이면 7일, 어려웠던 문장이면 3일(보통)을 거쳐 7일, 그다음 14일(충분히 익힘)
 */
export function schedule(prev, rating, today) {
  const next = (interval) => ({ last: today, due: addDays(today, interval), interval, rating });

  if (rating === 'again') return next(INTERVALS.again);
  if (rating === 'hard') return next(INTERVALS.hard);

  if (!prev || (prev.rating === null && prev.interval === 0)) return next(INTERVALS.well);
  // 복습일 전에 미리 연습한 경우, 간격을 부풀리지 않고 기존 예정일을 지킨다.
  if (prev.due > today) return { ...prev, last: today };
  if (prev.interval < INTERVALS.normal) return next(INTERVALS.normal);
  if (prev.interval < INTERVALS.well) return next(INTERVALS.well);
  return next(INTERVALS.mastered);
}

/** 학습자가 상태를 직접 바꿀 때의 기록. 'new'는 기록 없음(null). */
export function forceStatus(prev, status, today) {
  if (status === 'new') return null;
  const interval = { learning: INTERVALS.normal, review: 0, mastered: INTERVALS.mastered }[status];
  return {
    last: prev?.last ?? null, // 직접 고른 상태는 '오늘 학습'으로 세지 않는다
    due: addDays(today, interval),
    interval,
    rating: prev?.rating ?? null,
  };
}
