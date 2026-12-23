// 일레븐랩스로 영어 문장의 음성 파일을 만든다. 키는 .env.local, 목소리는 audio/voices.json에서 읽는다.
//   node tools/make-audio.mjs                     예상 글자 수만 보기 (과금 없음)
//   node tools/make-audio.mjs --make --limit 3    검수된 문장 3개만 만들기
//   node tools/make-audio.mjs --make              검수된 문장 모두 만들기
//   --all 을 붙이면 검수 전 문장도 포함한다.
//   --level 4         Level 4까지만 만든다.
//   --max-credits N   이번 실행에서 N크레딧을 넘기 전에 멈춘다.
import { existsSync } from 'node:fs';
import { readFile, rename, writeFile } from 'node:fs/promises';
import { parseArgs } from 'node:util';
import { readAll, root } from './content-files.mjs';
import { readVoices, voiceIndex } from './voices.mjs';

const { values: opt } = parseArgs({
  options: { make: { type: 'boolean' }, all: { type: 'boolean' }, limit: { type: 'string' }, level: { type: 'string' }, 'max-credits': { type: 'string' } },
});
const limit = opt.limit === undefined ? Infinity : Number(opt.limit);
if (!(limit > 0)) stop('--limit 뒤에는 1 이상의 숫자를 써 주세요.');

const maxLevel = opt.level === undefined ? 5 : Number(opt.level);
if (!(maxLevel >= 1 && maxLevel <= 5)) stop('--level 뒤에는 1~5를 써 주세요.');
const maxCredits = opt['max-credits'] === undefined ? Infinity : Number(opt['max-credits']);
if (!(maxCredits > 0)) stop('--max-credits 뒤에는 1 이상의 숫자를 써 주세요.');

function stop(message) {
  console.error(message);
  process.exit(1);
}

// 어떤 문장과 목소리로 만들었는지 기록해, 둘 중 하나가 바뀐 것만 다시 만든다.
const madePath = `${root}/audio/made.json`;
const made = existsSync(madePath) ? JSON.parse(await readFile(madePath, 'utf8')) : {};
const save = async (path, data) => {
  await writeFile(`${path}.part`, data);
  await rename(`${path}.part`, path);
};

const voices = await readVoices().catch((e) => stop(e.message));
if (!voices.length) stop('audio/voices.json에 목소리를 넣어 주세요.');
const sentences = (await readAll()).flatMap((c, i) =>
  c.list.map((s) => ({ ...s, voice: voices[voiceIndex(s.id, i, voices.length)] })));
const wanted = sentences.filter((s) => (opt.all || s.reviewed) && s.level <= maxLevel);
const missing = wanted.filter((s) => {
  if (!existsSync(`${root}/audio/${s.id}.mp3`)) return true;
  const m = made[s.id];
  return Boolean(m) && (m.en !== s.en || m.voice !== s.voice.id); // 기록에 없는 파일은 직접 녹음한 것이므로 건드리지 않는다.
});
const todo = missing.slice(0, limit);
const chars = todo.reduce((n, s) => n + s.en.length, 0);

console.log(`전체 ${sentences.length}문장, 검수 완료 ${sentences.filter((s) => s.reviewed).length}문장`);
console.log(`이번에 만들 음성: ${todo.length}개, 영어 ${chars.toLocaleString()}자`);
const share = new Map(voices.map((v) => [v.name, 0]));
for (const s of todo) share.set(s.voice.name, share.get(s.voice.name) + 1);
if (todo.length) console.log([...share].filter(([, n]) => n).map(([name, n]) => `${name} ${n}개`).join(', '));
if (!wanted.length) console.log('검수 완료 문장이 없습니다. 검수 전 문장도 만들려면 --all을 붙이세요.');
if (!opt.make) {
  if (todo.length) console.log('실제로 만들려면 --make를 붙이세요. 글자 수만큼 크레딧이 사용됩니다.');
  process.exit(0);
}
if (!todo.length) process.exit(0);

if (existsSync(`${root}/.env.local`)) process.loadEnvFile(`${root}/.env.local`);
const key = process.env.ELEVENLABS_API_KEY?.trim();
const model = process.env.ELEVENLABS_MODEL_ID?.trim() || 'eleven_multilingual_v2';
if (!key) stop('.env.local에 ELEVENLABS_API_KEY를 넣어 주세요.');

const urlFor = (voice) => `https://api.elevenlabs.io/v1/text-to-speech/${encodeURIComponent(voice.id)}?output_format=mp3_44100_64`;
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

async function speak({ en: text, voice }) {
  for (let attempt = 1; ; attempt++) {
    const res = await fetch(urlFor(voice), {
      method: 'POST',
      headers: { 'xi-api-key': key, 'content-type': 'application/json' },
      body: JSON.stringify({ text, model_id: model }),
      signal: AbortSignal.timeout(60000),
    });
    if (res.ok) {
      const data = Buffer.from(await res.arrayBuffer());
      if (!res.headers.get('content-type')?.startsWith('audio/') || !data.length) throw new Error('음성이 아닌 응답이 왔습니다.');
      const cost = Number(res.headers.get('character-cost'));
      return { data, cost: cost > 0 ? cost : text.length };
    }
    const detail = (await res.text()).slice(0, 300);
    if ((res.status === 429 || res.status >= 500) && attempt < 4) { await wait(2000 * attempt); continue; }
    throw new Error(`일레븐랩스 오류 ${res.status} (${voice.name}): ${detail}`);
  }
}

let done = 0;
let failure = null;
let spent = 0; // 실제로 차감된 크레딧
let pending = 0; // 지금 만들고 있는 문장의 예상 크레딧
const record = () => save(madePath, `${JSON.stringify(made, null, 1)}\n`);
const queue = [...todo];
async function worker() {
  while (queue.length && !failure) {
    if (spent + pending + queue[0].en.length > maxCredits) {
      failure ??= new Error(`크레딧 상한 ${maxCredits}에 도달했습니다.`);
      break;
    }
    const s = queue.shift();
    pending += s.en.length;
    try {
      const { data, cost } = await speak(s);
      spent += cost;
      await save(`${root}/audio/${s.id}.mp3`, data);
      made[s.id] = { voice: s.voice.id, en: s.en };
      done += 1;
      if (done % 50 === 0) console.log(`${done} / ${todo.length}, ${spent}크레딧`);
    } catch (e) {
      failure ??= e; // 키나 크레딧 문제일 수 있으니 바로 멈춘다. 다시 실행하면 이어서 만든다.
    } finally {
      pending -= s.en.length;
    }
  }
}
// 도중에 꺼져도 만든 기록이 남도록 한 번씩 저장한다.
let saving = Promise.resolve();
const saver = setInterval(() => { saving = saving.then(record); }, 10000);
await Promise.all([worker(), worker()]);
clearInterval(saver);
await saving;
await record();
console.log(`만든 음성: ${done}개, 사용한 크레딧: ${spent.toLocaleString()}`);
await import('./sync-audio.mjs');
if (failure) stop(`중간에 멈췄습니다. ${failure.message}`);
