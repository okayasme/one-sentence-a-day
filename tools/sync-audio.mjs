// audio/<문장 ID>.mp3(.m4a, .wav) 파일을 찾아 문장 데이터의 경로를 채운다.
import { readdir } from 'node:fs/promises';
import { readAll, root, writeCategory } from './content-files.mjs';

const found = new Map();
for (const f of await readdir(`${root}/audio`)) {
  const m = /^([a-z]+-\d+)\.(mp3|m4a|wav)$/.exec(f);
  if (m) found.set(m[1], `audio/${f}`);
}
let linked = 0;
let total = 0;
for (const { category, list } of await readAll()) {
  for (const s of list) {
    s.audio = found.get(s.id) ?? null;
    total += 1;
    if (s.audio) linked += 1;
    found.delete(s.id);
  }
  await writeCategory(category, list);
}
console.log(`음성이 연결된 문장: ${linked} / ${total}`);
if (found.size) console.log(`맞는 문장이 없는 파일: ${[...found.values()].join(', ')}`);
