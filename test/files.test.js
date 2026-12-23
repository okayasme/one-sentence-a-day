import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { test } from 'node:test';

const root = new URL('../', import.meta.url);
const list = (dir, ext) => readdirSync(new URL(dir, root)).filter((f) => f.endsWith(ext) && !f.startsWith('.')).map((f) => dir + f);

test('오프라인 목록(sw.js)에 모든 화면 코드와 문장 파일이 들어 있다', () => {
  const sw = readFileSync(new URL('sw.js', root), 'utf8');
  for (const f of [...list('src/', '.js'), ...list('src/views/', '.js'), ...list('data/sentences/', '.json')]) {
    assert.ok(sw.includes(`'${f}'`), `${f}가 sw.js에 없습니다`);
  }
});
