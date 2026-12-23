// 웹 앱에서 앱에 넣을 파일만 www로 복사한다. www는 매번 새로 만든다.
import { cp, mkdir, rm } from 'node:fs/promises';

const from = new URL('../', import.meta.url);
const to = new URL('./www/', import.meta.url);
await rm(to, { recursive: true, force: true });
await mkdir(to);
for (const f of ['index.html', 'manifest.webmanifest', 'icons', 'styles', 'src', 'data', 'audio']) {
  await cp(new URL(f, from), new URL(f, to), { recursive: true, filter: (p) => !/(^|\/)(\._[^/]*|\.DS_Store)$|made\.json$/.test(p) });
}
console.log('www 준비 완료');
