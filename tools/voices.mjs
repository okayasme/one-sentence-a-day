// 문장마다 어떤 목소리로 읽을지 정한다. 목소리 목록은 audio/voices.json에 있다.
import { existsSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { root } from './content-files.mjs';

export async function readVoices() {
  const path = `${root}/audio/voices.json`;
  const list = existsSync(path) ? JSON.parse(await readFile(path, 'utf8')) : [];
  if (list.some((v) => !v.id || !v.name)) throw new Error('audio/voices.json에 name이나 id가 빠진 목소리가 있습니다.');
  if (new Set(list.map((v) => v.id)).size !== list.length) throw new Error('audio/voices.json에 같은 목소리가 두 번 있습니다.');
  return list;
}

/**
 * 문장 번호 순서대로 목소리를 돌아가며 맡긴다. 이어지는 문장은 다른 목소리가 되고,
 * 10명이면 1,000문장을 정확히 100개씩 나눈다. 홈의 '오늘의 학습'은 카테고리를 번갈아
 * 고르므로, 카테고리마다 시작하는 목소리도 다르게 한다.
 */
export function voiceIndex(id, categoryIndex, count) {
  const number = Number(id.split('-')[1]);
  const start = Math.floor(categoryIndex / 2) + (categoryIndex % 2) * Math.floor(count / 2);
  return (number - 1 + start) % count;
}
