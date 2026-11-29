-- ============================================================================
-- 12_cardio.sql — PER-USER cardio & endurance (runs, skipping)
-- Depends on: 00_extensions.sql, 01 (auth)
-- ============================================================================

create table if not exists public.runs (
  id           text not null default public.new_id(),
  user_id      uuid not null references auth.users (id) on delete cascade,
  date         date not null default current_date,
  distance_km  numeric not null default 0,
  duration_min numeric not null default 0,
  rpe          numeric,
  route_notes  text,
  primary key (user_id, id)
);
alter table public.runs enable row level security;
drop policy if exists "runs self rw" on public.runs;
create policy "runs self rw" on public.runs
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);
create index if not exists runs_date_idx on public.runs (user_id, date);

create table if not exists public.skips (
  id           text not null default public.new_id(),
  user_id      uuid not null references auth.users (id) on delete cascade,
  date         date not null default current_date,
  skips        int  not null default 0,
  duration_min numeric not null default 0,
  rounds       int  not null default 0,
  rest_seconds int  not null default 0,
  primary key (user_id, id)
);
alter table public.skips enable row level security;
drop policy if exists "skips self rw" on public.skips;
create policy "skips self rw" on public.skips
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);
create index if not exists skips_date_idx on public.skips (user_id, date);
