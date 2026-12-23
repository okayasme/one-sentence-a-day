-- 한 문장씩: 수파베이스 저장 구조. SQL Editor에서 한 번 실행한다.
-- 여러 번 실행해도 기존 기록은 지워지지 않는다.

-- 1) 문장: 누구나 읽을 수 있고, 앱에서는 고칠 수 없다.
create table if not exists public.sentences (
  id text primary key,
  category text not null,
  level smallint not null check (level between 1 and 5),
  ko text not null,
  en text not null,
  alt text[] not null default '{}',
  audio text,
  reviewed boolean not null default false,
  position integer not null
);
alter table public.sentences enable row level security;
revoke all on public.sentences from anon, authenticated;
grant select on public.sentences to anon, authenticated;
drop policy if exists "누구나 문장 읽기" on public.sentences;
create policy "누구나 문장 읽기" on public.sentences for select to anon, authenticated using (true);

-- 2) 학습 기록: 한 사람당 한 줄. 본인만 읽고 쓸 수 있다.
create table if not exists public.learning_state (
  user_id uuid primary key default auth.uid() references auth.users (id) on delete cascade,
  state jsonb not null check (jsonb_typeof(state) = 'object' and octet_length(state::text) < 1000000),
  rev bigint not null default 1,
  writers jsonb not null default '{}' check (jsonb_typeof(writers) = 'object' and octet_length(writers::text) < 20000),
  updated_at timestamptz not null default now()
);
alter table public.learning_state enable row level security;
revoke all on public.learning_state from anon, authenticated;
grant select, insert, update, delete on public.learning_state to authenticated;
drop policy if exists "본인 기록 읽기" on public.learning_state;
drop policy if exists "본인 기록 만들기" on public.learning_state;
drop policy if exists "본인 기록 고치기" on public.learning_state;
drop policy if exists "본인 기록 지우기" on public.learning_state;
create policy "본인 기록 읽기" on public.learning_state for select to authenticated using ((select auth.uid()) = user_id);
create policy "본인 기록 만들기" on public.learning_state for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "본인 기록 고치기" on public.learning_state for update to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "본인 기록 지우기" on public.learning_state for delete to authenticated using ((select auth.uid()) = user_id);
