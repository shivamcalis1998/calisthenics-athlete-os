-- ============================================================================
-- 06_catalog_programme.sql — GLOBAL templates for the 12-week programme,
-- the default weekly plan, and roadmap milestones.
-- Replaces data/programme.ts (buildProgramme + DEFAULT_PLAN) and
-- seed.ts DEFAULT_MILESTONES. Per-user copies live in 07 / 14 / 15.
-- Depends on: 00_extensions.sql, 02 (exercise_catalog), 03 (skill_catalog)
-- ============================================================================

-- 12-week programme scaffold (phase, deload, evaluation markers).
create table if not exists public.programme_template (
  week          int primary key check (week between 1 and 52),
  phase         int  not null check (phase in (1,2,3)),
  phase_name    text not null,
  is_deload     boolean not null default false,
  is_evaluation boolean not null default false
);
alter table public.programme_template enable row level security;
drop policy if exists "programme_template read" on public.programme_template;
create policy "programme_template read" on public.programme_template
  for select to authenticated using (true);

-- Default weekly split — the 7 days.
create table if not exists public.plan_template_days (
  key       text primary key check (key in
            ('monday','tuesday','wednesday','thursday','friday','saturday','sunday')),
  label     text not null,
  title     text not null,
  focus     text not null default '',
  is_rest   boolean not null default false,
  sort      int not null default 0
);
alter table public.plan_template_days enable row level security;
drop policy if exists "plan_template_days read" on public.plan_template_days;
create policy "plan_template_days read" on public.plan_template_days
  for select to authenticated using (true);

-- Default exercises per template day (ordered).
create table if not exists public.plan_template_exercises (
  id            text primary key default public.new_id(),
  day_key       text not null references public.plan_template_days (key) on delete cascade,
  sort          int  not null default 0,
  name          text not null,
  metric        text not null check (metric in ('reps','hold','duration','distance')),
  sets          int  not null default 3,
  reps          text,
  hold_seconds  text,
  rest_seconds  int  not null default 90,
  weight_kg     numeric,
  notes         text,
  skill_tag     text          -- soft ref to skill_catalog.id
);
alter table public.plan_template_exercises enable row level security;
drop policy if exists "plan_template_exercises read" on public.plan_template_exercises;
create policy "plan_template_exercises read" on public.plan_template_exercises
  for select to authenticated using (true);
create index if not exists plan_template_exercises_day_idx
  on public.plan_template_exercises (day_key, sort);

-- Roadmap milestone templates (long-term goals).
create table if not exists public.milestone_catalog (
  id    text primary key,       -- 'ms-musclup', ...
  title text not null,
  phase text not null,          -- 'Year 1', 'Year 2', ...
  sort  int  not null default 0
);
alter table public.milestone_catalog enable row level security;
drop policy if exists "milestone_catalog read" on public.milestone_catalog;
create policy "milestone_catalog read" on public.milestone_catalog
  for select to authenticated using (true);
