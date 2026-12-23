import assert from 'node:assert/strict';
import { test } from 'node:test';
import { addDays, dueLabel, weekdayOf } from '../src/dates.js';
import { buildDailyQueue, buildQueue, createSession, dueSentences } from '../src/session.js';
import { schedule, statusOf } from '../src/srs.js';
import { createStore, streak } from '../src/store.js';

function setup(day = '2026-03-01') {
  const mem = { text: null, broken: null };
  const adapter = {
    load: () => mem.text, save: (t) => { mem.text = t; }, keepBroken: (t) => { mem.broken = t; },
  };
  const clock = { day };
  const now = () => new Date(`${clock.day}T12:00:00`);
  return { mem, adapter, clock, store: createStore(adapter, { now }), reopen: () => createStore(adapter, { now }) };
}

test('날짜 계산', () => {
  assert.equal(addDays('2026-12-30', 3), '2027-01-02');
  assert.equal(weekdayOf('2026-12-23'), '수');
  assert.equal(dueLabel('2026-12-24', '2026-12-23'), '내일');
});

test('복습 주기: 당일, 1일, 3일, 7일, 14일', () => {
  const t = '2026-03-01';
  assert.equal(schedule(undefined, 'again', t).due, t);
  assert.equal(schedule(undefined, 'hard', t).due, '2026-03-02');
  assert.equal(schedule(undefined, 'good', t).due, '2026-03-08');
  let p = schedule(undefined, 'hard', t);
  const gaps = [];
  for (let i = 0; i < 4; i++) { p = schedule(p, 'good', p.due); gaps.push(p.interval); }
  assert.deepEqual(gaps, [3, 7, 14, 14]);
  assert.equal(statusOf(p, p.last), 'mastered');
  assert.equal(statusOf(p, p.due), 'review');
});

test('복습일 전에 미리 연습해도 간격이 늘지 않는다', () => {
  const p = schedule(undefined, 'good', '2026-03-01');
  assert.equal(schedule(p, 'good', '2026-03-03').due, p.due);
  assert.equal(schedule(p, 'hard', '2026-03-03').due, '2026-03-04');
});

test('기록은 다시 열어도 유지되고, 같은 문장은 하루 한 번만 센다', () => {
  const { store, clock, reopen } = setup();
  store.rate('a', 'again');
  store.rate('a', 'good');
  store.toggleFavorite('a');
  store.addSeconds(30);
  const again = reopen();
  assert.deepEqual(again.days['2026-03-01'], { n: 1, r: 0, sec: 30 });
  assert.equal(again.progress('a').interval, 3);
  assert.equal(again.isFavorite('a'), true);
  clock.day = '2026-03-04';
  assert.equal(again.status('a'), 'review');
  again.rate('a', 'good');
  assert.equal(again.days['2026-03-04'].r, 1);
});

test('선택을 바꾸면 마지막 선택만 남는다', () => {
  const { store } = setup();
  const base = store.snapshot('a');
  store.rate('a', 'again', base);
  store.rate('a', 'good', base);
  assert.equal(store.progress('a').interval, 7);
  assert.equal(store.days['2026-03-01'].n, 1);
});

test('듣고 따라 말하기는 복습 일정을 바꾸지 않는다', () => {
  const { store } = setup();
  store.practice('new');
  assert.equal(store.status('new'), 'review');
  store.rate('old', 'good');
  const { due } = store.progress('old');
  store.practice('old');
  assert.equal(store.progress('old').due, due);
});

test('상태 직접 변경', () => {
  const { store } = setup();
  for (const s of ['mastered', 'review', 'learning', 'new']) {
    store.setStatus('a', s);
    assert.equal(store.status('a'), s);
  }
  assert.equal(store.days['2026-03-01'], undefined);
});

test('망가진 저장본은 따로 보관하고, 잘못된 백업은 거부한다', () => {
  const { mem, adapter } = setup();
  mem.text = '{oops';
  const store = createStore(adapter);
  assert.equal(mem.broken, '{oops');
  store.rate('a', 'good');
  assert.throws(() => store.importText('{"hello":1}'));
  assert.ok(store.progress('a'));
  const backup = store.exportText();
  store.reset();
  assert.equal(store.progress('a'), undefined);
  store.importText(backup);
  assert.ok(store.progress('a'));
});

test('연속 학습은 오늘 아직 안 했어도 어제까지 이어진다', () => {
  const days = { '2026-03-01': { n: 2 }, '2026-03-02': { n: 1 } };
  assert.equal(streak(days, '2026-03-02'), 2);
  assert.equal(streak(days, '2026-03-03'), 2);
  assert.equal(streak(days, '2026-03-04'), 0);
});

test('학습 순서', () => {
  const { store } = setup();
  const list = ['a1', 'a2', 'b1', 'b2'].map((id) => ({ id, category: id[0] }));
  const ids = (q) => q.map((s) => s.id);
  assert.deepEqual(ids(buildDailyQueue(list, store, { size: 3, mode: 'think' })), ['a1', 'b1', 'a2']);
  store.rate('b2', 'again');
  store.rate('a1', 'good');
  assert.deepEqual(ids(dueSentences(list, store)), ['b2']);
  assert.deepEqual(ids(buildQueue(list, store, { size: 9, mode: 'think' })), ['b2', 'a2', 'b1', 'a1']);
  assert.deepEqual(ids(buildQueue(list, store, { size: 2, mode: 'listen' })), ['a1', 'b2']);
});

test("'다시 연습할게요'는 묶음 끝에 최대 두 번 더 나온다", () => {
  const s = createSession({ queue: [{ id: 'a' }, { id: 'b' }], mode: 'think' });
  s.next('again');
  assert.equal(s.total, 3);
  s.next('good');
  s.next('again');
  assert.equal(s.next('again'), undefined);
  assert.equal(s.uniqueCount, 2);
});
