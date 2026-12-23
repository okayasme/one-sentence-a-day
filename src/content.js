// 문장 데이터 읽기. 카테고리마다 JSON 파일이 하나씩 있다.
export const LEVELS = [
  { id: 1, name: '기초 문장' },
  { id: 2, name: '기본 일상 회화' },
  { id: 3, name: '다양한 시제와 문장 구조' },
  { id: 4, name: '복합 문장' },
  { id: 5, name: '고급 회화 표현' },
];

async function getJSON(path) {
  const res = await fetch(path);
  if (!res.ok) throw new Error(`${path}: ${res.status}`);
  return res.json();
}

export async function loadContent() {
  const categories = await getJSON('data/categories.json');
  const files = await Promise.all(categories.map((c) => getJSON(`data/sentences/${c.id}.json`)));
  const sentences = files.flatMap((list, i) =>
    list.map((s) => ({ ...s, category: categories[i].id })));
  return {
    categories,
    sentences,
    byId: new Map(sentences.map((s) => [s.id, s])),
    category: (id) => categories.find((c) => c.id === id),
    pick: ({ category, level }) => sentences.filter((s) =>
      (!category || s.category === category) && (!level || s.level === level)),
  };
}
