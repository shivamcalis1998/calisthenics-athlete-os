-- Phase 2/12: schema 04-09. Apply after phase 1.

-- ===== schema/04_catalog_nutrition.sql =====
-- ============================================================================
-- 04_catalog_nutrition.sql — GLOBAL food catalog (baseline food database)
-- Replaces data/foods.ts (DEFAULT_FOODS + QUICK_FOODS).
-- Per-user custom foods + meals live in 11_nutrition.sql.
-- Depends on: 00_extensions.sql
-- ============================================================================

create table if not exists public.food_catalog (
  id         text primary key default public.new_id(),   -- 'food-1', ...
  name       text not null,
  category   text not null check (category in ('protein','carb','fat','veg','other')),
  serving    text not null,          -- "1 egg", "100 g", "1 scoop"
  calories   numeric not null default 0,
  protein_g  numeric not null default 0,
  carbs_g    numeric not null default 0,
  fat_g      numeric not null default 0,
  is_quick   boolean not null default false,   -- shown in quick-add row
  sort       int not null default 0
);

alter table public.food_catalog enable row level security;
drop policy if exists "food_catalog read" on public.food_catalog;
create policy "food_catalog read" on public.food_catalog
  for select to authenticated using (true);


-- ===== schema/05_catalog_metrics.sql =====
-- ============================================================================
-- 05_catalog_metrics.sql — GLOBAL metric definitions (progress tracker)
-- Replaces data/metrics.ts (DEFAULT_METRICS + category labels).
-- Per-user logged values live in 10_metrics.sql.
-- Depends on: 00_extensions.sql
-- ============================================================================

create table if not exists public.metric_category (
  id    text primary key check (id in ('strength','static','balance','endurance','body')),
  label text not null,
  sort  int  not null default 0
);
alter table public.metric_category enable row level security;
drop policy if exists "metric_category read" on public.metric_category;
create policy "metric_category read" on public.metric_category
  for select to authenticated using (true);

create table if not exists public.metric_catalog (
  id               text primary key,         -- 'm-pullups', ...
  label            text not null,
  unit             text not null,            -- 'reps', 'sec', 'kg', ...
  category         text not null references public.metric_category (id),
  higher_is_better boolean not null default true,
  sort             int not null default 0
);

alter table public.metric_catalog enable row level security;
drop policy if exists "metric_catalog read" on public.metric_catalog;
create policy "metric_catalog read" on public.metric_catalog
  for select to authenticated using (true);


-- ===== schema/06_catalog_programme.sql =====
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


-- ===== schema/07_training_plan.sql =====
-- ============================================================================
-- 07_training_plan.sql — PER-USER editable weekly split
-- Cloned from plan_template_* at onboarding, then freely edited by the user.
-- Depends on: 00_extensions.sql, 01 (auth), 06 (templates)
-- ============================================================================

create table if not exists public.user_plan_days (
  user_id   uuid not null references auth.users (id) on delete cascade,
  key       text not null check (key in
            ('monday','tuesday','wednesday','thursday','friday','saturday','sunday')),
  label     text not null,
  title     text not null default '',
  focus     text not null default '',
  is_rest   boolean not null default false,
  sort      int not null default 0,
  updated_at timestamptz not null default now(),
  primary key (user_id, key)
);

alter table public.user_plan_days enable row level security;
drop policy if exists "user_plan_days self rw" on public.user_plan_days;
create policy "user_plan_days self rw" on public.user_plan_days
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

drop trigger if exists user_plan_days_touch on public.user_plan_days;
create trigger user_plan_days_touch before update on public.user_plan_days
  for each row execute function public.touch_updated_at();

create table if not exists public.user_plan_exercises (
  id            text not null default public.new_id(),
  user_id       uuid not null references auth.users (id) on delete cascade,
  day_key       text not null,
  sort          int  not null default 0,
  name          text not null,
  metric        text not null check (metric in ('reps','hold','duration','distance')),
  sets          int  not null default 3,
  reps          text,
  hold_seconds  text,
  rest_seconds  int  not null default 90,
  weight_kg     numeric,
  notes         text,
  skill_tag     text,
  primary key (user_id, id),
  foreign key (user_id, day_key)
    references public.user_plan_days (user_id, key) on delete cascade
);

alter table public.user_plan_exercises enable row level security;
drop policy if exists "user_plan_exercises self rw" on public.user_plan_exercises;
create policy "user_plan_exercises self rw" on public.user_plan_exercises
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

create index if not exists user_plan_exercises_day_idx
  on public.user_plan_exercises (user_id, day_key, sort);


-- ===== schema/08_sessions.sql =====
-- ============================================================================
-- 08_sessions.sql — PER-USER workout sessions (logs, sets, timing, counts)
-- Covers: completed workout logs, per-set reps/weight/hold/RPE, session
-- timing (started/finished/duration), the in-progress active session, and
-- per-day exercise completion ticks (the old `dayDone`).
-- Depends on: 00_extensions.sql, 01 (auth)
-- ============================================================================

-- ---- Completed sessions --------------------------------------------------
create table if not exists public.workout_logs (
  id              text not null default public.new_id(),
  user_id         uuid not null references auth.users (id) on delete cascade,
  date            date not null,
  started_at      timestamptz not null default now(),
  finished_at     timestamptz,
  day_key         text not null check (day_key in
                  ('monday','tuesday','wednesday','thursday','friday','saturday','sunday')),
  title           text not null default '',
  duration_seconds int not null default 0,
  notes           text,
  -- denormalized session totals (counts + volume)
  total_sets      int not null default 0,
  total_reps      int not null default 0,
  total_volume_kg numeric not null default 0,
  prs             text[] not null default '{}',
  created_at      timestamptz not null default now(),
  primary key (user_id, id)
);

alter table public.workout_logs enable row level security;
drop policy if exists "workout_logs self rw" on public.workout_logs;
create policy "workout_logs self rw" on public.workout_logs
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);
create index if not exists workout_logs_date_idx on public.workout_logs (user_id, date);

create table if not exists public.logged_exercises (
  id            text not null default public.new_id(),
  user_id       uuid not null references auth.users (id) on delete cascade,
  log_id        text not null,
  sort          int  not null default 0,
  exercise_id   text,                 -- soft ref to a plan/catalog exercise
  name          text not null,
  metric        text not null check (metric in ('reps','hold','duration','distance')),
  target_sets   int,
  target_reps   text,
  target_hold   text,
  notes         text,
  skipped       boolean not null default false,
  primary key (user_id, id),
  foreign key (user_id, log_id)
    references public.workout_logs (user_id, id) on delete cascade
);

alter table public.logged_exercises
  add column if not exists target_sets integer;

alter table public.logged_exercises enable row level security;
drop policy if exists "logged_exercises self rw" on public.logged_exercises;
create policy "logged_exercises self rw" on public.logged_exercises
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);
create index if not exists logged_exercises_log_idx
  on public.logged_exercises (user_id, log_id, sort);

create table if not exists public.logged_sets (
  id                  text not null default public.new_id(),
  user_id             uuid not null references auth.users (id) on delete cascade,
  logged_exercise_id  text not null,
  set_index           int  not null default 0,
  reps                int,
  weight_kg           numeric,
  hold_seconds        int,
  rpe                 numeric,
  done                boolean not null default false,
  primary key (user_id, id),
  foreign key (user_id, logged_exercise_id)
    references public.logged_exercises (user_id, id) on delete cascade
);

alter table public.logged_sets enable row level security;
drop policy if exists "logged_sets self rw" on public.logged_sets;
create policy "logged_sets self rw" on public.logged_sets
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);
create index if not exists logged_sets_exercise_idx
  on public.logged_sets (user_id, logged_exercise_id, set_index);

-- ---- In-progress (active) session ---------------------------------------
-- One active session per user (the live workout trainer). Mirrors the log
-- structure so finishing a session is a copy into workout_logs.
create table if not exists public.active_sessions (
  user_id       uuid primary key references auth.users (id) on delete cascade,
  id            text not null default public.new_id(),
  day_key       text not null check (day_key in
                ('monday','tuesday','wednesday','thursday','friday','saturday','sunday')),
  title         text not null default '',
  started_at    timestamptz not null default now(),
  current_index int not null default 0,
  updated_at    timestamptz not null default now()
);
alter table public.active_sessions enable row level security;
drop policy if exists "active_sessions self rw" on public.active_sessions;
create policy "active_sessions self rw" on public.active_sessions
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);
drop trigger if exists active_sessions_touch on public.active_sessions;
create trigger active_sessions_touch before update on public.active_sessions
  for each row execute function public.touch_updated_at();

create table if not exists public.active_session_exercises (
  id            text not null default public.new_id(),
  user_id       uuid not null references auth.users (id) on delete cascade,
  sort          int  not null default 0,
  exercise_id   text,
  name          text not null,
  metric        text not null check (metric in ('reps','hold','duration','distance')),
  target_reps   text,
  target_hold   text,
  notes         text,
  skipped       boolean not null default false,
  primary key (user_id, id),
  foreign key (user_id) references public.active_sessions (user_id) on delete cascade
);
alter table public.active_session_exercises enable row level security;
drop policy if exists "active_session_exercises self rw" on public.active_session_exercises;
create policy "active_session_exercises self rw" on public.active_session_exercises
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

create table if not exists public.active_session_sets (
  id                        text not null default public.new_id(),
  user_id                   uuid not null references auth.users (id) on delete cascade,
  active_session_exercise_id text not null,
  set_index                 int  not null default 0,
  reps                      int,
  weight_kg                 numeric,
  hold_seconds              int,
  rpe                       numeric,
  done                      boolean not null default false,
  primary key (user_id, id),
  foreign key (user_id, active_session_exercise_id)
    references public.active_session_exercises (user_id, id) on delete cascade
);
alter table public.active_session_sets enable row level security;
drop policy if exists "active_session_sets self rw" on public.active_session_sets;
create policy "active_session_sets self rw" on public.active_session_sets
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

-- ---- Per-day exercise completion ticks (old `dayDone`) ------------------
create table if not exists public.day_completions (
  user_id     uuid not null references auth.users (id) on delete cascade,
  date        date not null,
  exercise_id text not null,
  created_at  timestamptz not null default now(),
  primary key (user_id, date, exercise_id)
);
alter table public.day_completions enable row level security;
drop policy if exists "day_completions self rw" on public.day_completions;
create policy "day_completions self rw" on public.day_completions
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);


-- ===== schema/09_skills.sql =====
-- ============================================================================
-- 09_skills.sql — PER-USER skill progress (Skills Lab)
-- References the global skill_catalog; each user tracks pct, current rung,
-- PR, note and a dated history. Users may override the ladder (user_skill_steps).
-- Depends on: 00_extensions.sql, 01 (auth), 03 (skill_catalog)
-- ============================================================================

create table if not exists public.user_skills (
  user_id   uuid not null references auth.users (id) on delete cascade,
  skill_id  text not null,                 -- usually a skill_catalog.id
  name      text not null,
  vis       text,
  pct       int  not null default 0 check (pct between 0 and 100),
  cur_step  int  not null default 0,       -- current rung index
  pr        text not null default '',
  note      text not null default '',
  updated_at timestamptz not null default now(),
  primary key (user_id, skill_id)
);
alter table public.user_skills enable row level security;
drop policy if exists "user_skills self rw" on public.user_skills;
create policy "user_skills self rw" on public.user_skills
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);
drop trigger if exists user_skills_touch on public.user_skills;
create trigger user_skills_touch before update on public.user_skills
  for each row execute function public.touch_updated_at();

-- Per-user progression ladder (cloned from skill_catalog_steps, then editable).
create table if not exists public.user_skill_steps (
  user_id    uuid not null references auth.users (id) on delete cascade,
  skill_id   text not null,
  step_index int  not null,
  label      text not null,
  primary key (user_id, skill_id, step_index),
  foreign key (user_id, skill_id)
    references public.user_skills (user_id, skill_id) on delete cascade
);
alter table public.user_skill_steps enable row level security;
drop policy if exists "user_skill_steps self rw" on public.user_skill_steps;
create policy "user_skill_steps self rw" on public.user_skill_steps
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

-- Dated progress notes per skill (the `hist` array).
create table if not exists public.skill_history (
  id        text not null default public.new_id(),
  user_id   uuid not null references auth.users (id) on delete cascade,
  skill_id  text not null,
  date      date not null default current_date,
  text      text not null default '',
  primary key (user_id, id),
  foreign key (user_id, skill_id)
    references public.user_skills (user_id, skill_id) on delete cascade
);
alter table public.skill_history enable row level security;
drop policy if exists "skill_history self rw" on public.skill_history;
create policy "skill_history self rw" on public.skill_history
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);
create index if not exists skill_history_skill_idx
  on public.skill_history (user_id, skill_id, date);


