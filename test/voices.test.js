import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readAll } from '../tools/content-files.mjs';
import { voiceIndex } from '../tools/voices.mjs';

test('목소리 10명이 1,000문장을 고르게 나눠 맡고, 이어지는 문장은 목소리가 다르다', async () => {
  const total = Array(10).fill(0);
  const firsts = new Set();
  (await readAll()).forEach(({ list }, c) => {
    const v = list.map((s) => voiceIndex(s.id, c, 10));
    firsts.add(v[0]);
    v.forEach((x, i) => { total[x] += 1; assert.notEqual(x, v[i - 1]); });
  });
  assert.equal(firsts.size, 8); // 오늘의 학습에서 카테고리가 바뀌어도 목소리가 겹치지 않는다
  assert.ok(Math.max(...total) - Math.min(...total) <= 1, String(total));
});
