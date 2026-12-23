// data/의 문장을 수파베이스에 넣는 SQL을 출력한다. 다시 실행하면 바뀐 문장만 갱신된다.
//   node tools/seed-sql.mjs | pbcopy    → 수파베이스 SQL Editor에 붙여 넣고 실행
import { readAll } from './content-files.mjs';

const rows = (await readAll()).flatMap(({ category, list }) => list.map((s) => ({ ...s, category })))
  .map((s, position) => ({ ...s, position }));
const json = JSON.stringify(rows);
if (json.includes('$hm$')) throw new Error('문장에 쓸 수 없는 글자가 있습니다.');
console.log(`with src as (
  select * from jsonb_to_recordset($hm$${json}$hm$::jsonb)
    as t(id text, category text, level smallint, ko text, en text, alt text[], audio text, reviewed boolean, position integer)
), gone as (
  delete from public.sentences where id not in (select id from src)
)
insert into public.sentences (id, category, level, ko, en, alt, audio, reviewed, position)
select id, category, level, ko, en, alt, audio, reviewed, position from src
on conflict (id) do update set category = excluded.category, level = excluded.level, ko = excluded.ko, en = excluded.en,
  alt = excluded.alt, audio = excluded.audio, reviewed = excluded.reviewed, position = excluded.position;`);
