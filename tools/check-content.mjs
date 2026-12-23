// 문장 데이터의 형식 오류와 중복을 찾는다.
import { existsSync } from 'node:fs';
import { readAll, root } from './content-files.mjs';

const problems = [];
const ids = new Set();
const korean = new Map();
const perLevel = {};
let total = 0;
let reviewed = 0;

for (const { category, list } of await readAll()) {
  for (const s of list) {
    const bad = (msg) => problems.push(`${s.id ?? category}: ${msg}`);
    total += 1;
    if (s.reviewed) reviewed += 1;
    perLevel[s.level] = (perLevel[s.level] ?? 0) + 1;
    if (!new RegExp(`^${category}-\\d+$`).test(s.id)) bad(`ID는 ${category}-숫자 형식이어야 합니다`);
    if (ids.has(s.id)) bad('ID가 중복됩니다');
    ids.add(s.id);
    if (!/[가-힣]/.test(s.ko ?? '')) bad('한국어 문장이 없습니다');
    if (korean.has(s.ko)) bad(`한국어 문장이 ${korean.get(s.ko)}와 같습니다`);
    korean.set(s.ko, s.id);
    if (!/[A-Za-z]/.test(s.en ?? '') || /[가-힣]/.test(s.en ?? '')) bad('영어 문장을 확인하세요');
    if (!Array.isArray(s.alt) || s.alt.includes(s.en)) bad('대체 표현을 확인하세요');
    if (![1, 2, 3, 4, 5].includes(s.level)) bad('난이도는 1~5여야 합니다');
    if (s.audio && !existsSync(`${root}/${s.audio}`)) bad(`음성 파일이 없습니다: ${s.audio}`);
  }
}
console.log(`문장 ${total}개, 전문가 검수 완료 ${reviewed}개, 난이도별`, perLevel);
if (problems.length) {
  console.error(problems.join('\n'));
  process.exit(1);
}
