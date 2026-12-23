import { readFile, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

export const root = fileURLToPath(new URL('..', import.meta.url));
const read = async (p) => JSON.parse(await readFile(`${root}/${p}`, 'utf8'));

export async function readAll() {
  const categories = await read('data/categories.json');
  return Promise.all(categories.map(async ({ id }) => ({
    category: id, list: await read(`data/sentences/${id}.json`),
  })));
}

/** 한 문장을 한 줄로 저장해 수정 이력을 보기 쉽게 한다. */
export const writeCategory = (category, list) => writeFile(
  `${root}/data/sentences/${category}.json`,
  `[\n${list.map((s) => `  ${JSON.stringify(s)}`).join(',\n')}\n]\n`,
);
