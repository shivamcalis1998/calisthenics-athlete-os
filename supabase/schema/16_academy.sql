-- ============================================================================
-- 16_academy.sql — PER-USER academy business planner
-- The old `acad` object split into: a single costs row + equipment, pricing
-- levels, and launch-milestone child tables.
-- Depends on: 00_extensions.sql, 01 (auth)
-- ============================================================================

create table if not exists public.academy_plan (
  user_id uuid primary key references auth.users (id) on delete cascade,
  rent    numeric not null default 0,
  instr   numeric not null default 0,
  util    numeric not null default 0,
  mkt     numeric not null default 0,
  ins     numeric not null default 0,
  misc    numeric not null default 0,
  setup   numeric not null default 0,
  updated_at timestamptz not null default now()
);
alter table public.academy_plan enable row level security;
drop policy if exists "academy_plan self rw" on public.academy_plan;
create policy "academy_plan self rw" on public.academy_plan
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);
drop trigger if exists academy_plan_touch on public.academy_plan;
create trigger academy_plan_touch before update on public.academy_plan
  for each row execute function public.touch_updated_at();

-- Equipment line items ([name, qty, unitCost, included]).
create table if not exists public.academy_equipment (
  id        text not null default public.new_id(),
  user_id   uuid not null references auth.users (id) on delete cascade,
  name      text not null,
  qty       numeric not null default 1,
  unit_cost numeric not null default 0,
  included  boolean not null default true,
  sort      int not null default 0,
  primary key (user_id, id)
);
alter table public.academy_equipment enable row level security;
drop policy if exists "academy_equipment self rw" on public.academy_equipment;
create policy "academy_equipment self rw" on public.academy_equipment
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

-- Pricing levels ({ level: [members, monthlyFee] }).
create table if not exists public.academy_levels (
  user_id     uuid not null references auth.users (id) on delete cascade,
  level       text not null,            -- 'Beginner', 'Intermediate', ...
  members     int  not null default 0,
  monthly_fee numeric not null default 0,
  sort        int not null default 0,
  primary key (user_id, level)
);
alter table public.academy_levels enable row level security;
drop policy if exists "academy_levels self rw" on public.academy_levels;
create policy "academy_levels self rw" on public.academy_levels
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

-- Launch milestones ([label, done]).
create table if not exists public.academy_milestones (
  id      text not null default public.new_id(),
  user_id uuid not null references auth.users (id) on delete cascade,
  label   text not null,
  done    boolean not null default false,
  sort    int not null default 0,
  primary key (user_id, id)
);
alter table public.academy_milestones enable row level security;
drop policy if exists "academy_milestones self rw" on public.academy_milestones;
create policy "academy_milestones self rw" on public.academy_milestones
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);
