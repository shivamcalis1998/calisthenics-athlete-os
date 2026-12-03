-- ==========================================================================
-- all_in_one.sql - AUTO-GENERATED from schema/00-26 and seed/01-09.
-- Paste this whole file into the Supabase dashboard SQL editor and Run.
-- If the editor's upstream timeout fires, run all_in_one_part_1.sql through
-- all_in_one_part_12.sql in order, each as a separate request.
-- Re-running is safe (idempotent). Edit sources, then regenerate this file.
-- ==========================================================================

-- Phase 1/12: base catalog schemas 00-03.

-- ===== schema/00_extensions.sql =====
-- ============================================================================
-- 00_extensions.sql â€” extensions + shared helper functions
-- Run FIRST. Everything else depends on the helpers defined here.
-- ============================================================================

-- gen_random_uuid() + crypto helpers (Supabase ships this; safe to re-run).
create extension if not exists pgcrypto;

-- ---------------------------------------------------------------------------
-- Shared trigger fn: keep an updated_at column fresh on every UPDATE.
-- Attach per table with:  create trigger <t>_touch before update on <t>
--                         for each row execute function public.touch_updated_at();
-- ---------------------------------------------------------------------------
create or replace function public.touch_updated_at()
returns trigger language plpgsql as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

-- ---------------------------------------------------------------------------
-- Shared helper: a text id that defaults to a uuid when the client does not
-- supply one. The app generates its own ids (e.g. 'planche', 'm-pullups',
-- 'seed-meal-0'); this default only kicks in when it passes nothing.
-- Used as:  id text primary key default public.new_id()
-- ---------------------------------------------------------------------------
create or replace function public.new_id()
returns text language sql volatile as $$
  select gen_random_uuid()::text;
$$;


-- ===== schema/01_auth_profiles.sql =====
-- ============================================================================
-- 01_auth_profiles.sql â€” login / identity / settings / athlete profile
-- Depends on: 00_extensions.sql
-- ============================================================================

-- ---------------------------------------------------------------------------
-- profiles: one row per authenticated user (identity + onboarding flag).
-- Auto-created by a trigger on auth.users signup (Google login etc).
-- ---------------------------------------------------------------------------
create table if not exists public.profiles (
  id          uuid primary key references auth.users (id) on delete cascade,
  email       text,
  full_name   text,
  avatar_url  text,
  onboarded   boolean not null default false,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

alter table public.profiles enable row level security;

drop policy if exists "profiles self read"   on public.profiles;
drop policy if exists "profiles self insert" on public.profiles;
drop policy if exists "profiles self update" on public.profiles;
create policy "profiles self read"   on public.profiles for select using (auth.uid() = id);
create policy "profiles self insert" on public.profiles for insert with check (auth.uid() = id);
create policy "profiles self update" on public.profiles for update using (auth.uid() = id);

drop trigger if exists profiles_touch on public.profiles;
create trigger profiles_touch before update on public.profiles
  for each row execute function public.touch_updated_at();

-- ---------------------------------------------------------------------------
-- user_settings: app-level per-user flags (units, onboarding, cursors).
-- Replaces the top-level scalar slices of the old JSONB document.
-- ---------------------------------------------------------------------------
create table if not exists public.user_settings (
  user_id       uuid primary key references auth.users (id) on delete cascade,
  units         text    not null default 'metric' check (units in ('metric','imperial')),
  onboarded     boolean not null default false,
  current_week  int     not null default 1,
  roadmap_sel   int     not null default 0,
  schema_version int    not null default 6,
  updated_at    timestamptz not null default now()
);

alter table public.user_settings enable row level security;
drop policy if exists "settings self rw" on public.user_settings;
create policy "settings self rw" on public.user_settings
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

drop trigger if exists user_settings_touch on public.user_settings;
create trigger user_settings_touch before update on public.user_settings
  for each row execute function public.touch_updated_at();

-- ---------------------------------------------------------------------------
-- athlete_profile: the Profile slice (physical stats, training prefs, goals).
-- equipment / objectives kept as text[] (free lists the user curates).
-- ---------------------------------------------------------------------------
create table if not exists public.athlete_profile (
  user_id                 uuid primary key references auth.users (id) on delete cascade,
  name                    text not null default 'Athlete',
  age                     int,
  height_cm               numeric,
  weight_kg               numeric,
  training_days_per_week  int  not null default 6,
  session_minutes         int  not null default 90,
  rest_day                text not null default 'Sunday',
  equipment               text[] not null default '{}',
  objectives              text[] not null default '{}',
  -- baselines (free-text + a couple numeric)
  bl_pull_ups             text,
  bl_dips                 text,
  bl_push_ups             text,
  bl_total_push_ups       text,
  bl_l_sit_seconds        int,
  bl_wall_handstand_seconds int,
  bl_running              text,
  bl_injuries             text,
  start_date              date not null default current_date,
  updated_at              timestamptz not null default now()
);

alter table public.athlete_profile enable row level security;
drop policy if exists "athlete_profile self rw" on public.athlete_profile;
create policy "athlete_profile self rw" on public.athlete_profile
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

drop trigger if exists athlete_profile_touch on public.athlete_profile;
create trigger athlete_profile_touch before update on public.athlete_profile
  for each row execute function public.touch_updated_at();

-- ---------------------------------------------------------------------------
-- Auto-create a profile row whenever a new auth user signs up.
-- ---------------------------------------------------------------------------
create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into public.profiles (id, email, full_name, avatar_url)
  values (
    new.id,
    new.email,
    coalesce(new.raw_user_meta_data ->> 'full_name', new.raw_user_meta_data ->> 'name'),
    new.raw_user_meta_data ->> 'avatar_url'
  )
  on conflict (id) do nothing;

  insert into public.user_settings (user_id) values (new.id)
  on conflict (user_id) do nothing;

  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();


-- ===== schema/02_catalog_exercises.sql =====
-- ============================================================================
-- 02_catalog_exercises.sql â€” GLOBAL catalogs (shared, read-only to users)
-- These replace the hard-coded lists so nothing lives in the app bundle:
--   exercise_catalog   <- data/programme.ts exercises
--   equipment_catalog  <- seed.ts DEFAULT_PROFILE.equipment options
--   objective_catalog  <- seed.ts DEFAULT_PROFILE.objectives options
-- Seeded via supabase/seed/*. Writes happen through the SQL editor / service
-- role (which bypasses RLS); authenticated users get read-only access.
-- Depends on: 00_extensions.sql
-- ============================================================================

create table if not exists public.exercise_catalog (
  id            text primary key default public.new_id(),
  name          text not null,
  metric        text not null check (metric in ('reps','hold','duration','distance')),
  default_sets  int  not null default 3,
  default_reps  text,          -- "5-7", "12"
  default_hold  text,          -- "12-20" (seconds)
  rest_seconds  int  not null default 90,
  weight_kg     numeric,
  notes         text,
  skill_tag     text,          -- links to skill_catalog.id (soft ref)
  sort          int  not null default 0
);

alter table public.exercise_catalog enable row level security;
drop policy if exists "exercise_catalog read" on public.exercise_catalog;
create policy "exercise_catalog read" on public.exercise_catalog
  for select to authenticated using (true);

-- Onboarding equipment options
create table if not exists public.equipment_catalog (
  id    text primary key default public.new_id(),
  label text not null,
  sort  int  not null default 0
);
alter table public.equipment_catalog enable row level security;
drop policy if exists "equipment_catalog read" on public.equipment_catalog;
create policy "equipment_catalog read" on public.equipment_catalog
  for select to authenticated using (true);

-- Onboarding objective / goal options
create table if not exists public.objective_catalog (
  id    text primary key default public.new_id(),
  label text not null,
  sort  int  not null default 0
);
alter table public.objective_catalog enable row level security;
drop policy if exists "objective_catalog read" on public.objective_catalog;
create policy "objective_catalog read" on public.objective_catalog
  for select to authenticated using (true);


-- ===== schema/03_catalog_skills.sql =====
-- ============================================================================
-- 03_catalog_skills.sql â€” GLOBAL skill catalog + progression ladders
-- Replaces data/skills.ts. A skill has an ordered ladder of steps
-- (the progression). Per-user progress lives in 09_skills.sql.
-- Depends on: 00_extensions.sql
-- ============================================================================

create table if not exists public.skill_catalog (
  id        text primary key,             -- 'planche', 'frontlever', ...
  name      text not null,
  vis       text,                         -- 'img:planche' or a pose key
  note      text,
  sort      int  not null default 0
);

alter table public.skill_catalog enable row level security;
drop policy if exists "skill_catalog read" on public.skill_catalog;
create policy "skill_catalog read" on public.skill_catalog
  for select to authenticated using (true);

-- Ordered progression ladder (one row per rung).
create table if not exists public.skill_catalog_steps (
  skill_id    text not null references public.skill_catalog (id) on delete cascade,
  step_index  int  not null,
  label       text not null,
  primary key (skill_id, step_index)
);

alter table public.skill_catalog_steps enable row level security;
drop policy if exists "skill_catalog_steps read" on public.skill_catalog_steps;
create policy "skill_catalog_steps read" on public.skill_catalog_steps
  for select to authenticated using (true);


-- ===== schema/04_catalog_nutrition.sql =====
-- ============================================================================
-- 04_catalog_nutrition.sql â€” GLOBAL food catalog (baseline food database)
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
-- 05_catalog_metrics.sql â€” GLOBAL metric definitions (progress tracker)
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
-- 06_catalog_programme.sql â€” GLOBAL templates for the 12-week programme,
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

-- Default weekly split â€” the 7 days.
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
-- 07_training_plan.sql â€” PER-USER editable weekly split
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
-- 08_sessions.sql â€” PER-USER workout sessions (logs, sets, timing, counts)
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
-- 09_skills.sql â€” PER-USER skill progress (Skills Lab)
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


-- ===== schema/10_metrics.sql =====
-- ============================================================================
-- 10_metrics.sql â€” PER-USER progress tracker entries (+ custom metric defs)
-- Logged values reference metric_catalog.id OR a user's own custom metric.
-- Depends on: 00_extensions.sql, 01 (auth), 05 (metric_catalog)
-- ============================================================================

-- Optional user-defined metrics (beyond the global catalog).
create table if not exists public.user_metric_defs (
  user_id          uuid not null references auth.users (id) on delete cascade,
  id               text not null,
  label            text not null,
  unit             text not null default '',
  category         text not null default 'body'
                     check (category in ('strength','static','balance','endurance','body')),
  higher_is_better boolean not null default true,
  primary key (user_id, id)
);
alter table public.user_metric_defs enable row level security;
drop policy if exists "user_metric_defs self rw" on public.user_metric_defs;
create policy "user_metric_defs self rw" on public.user_metric_defs
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

-- Logged metric values over time. metric_id may point at metric_catalog or
-- user_metric_defs (soft ref so either works).
create table if not exists public.metric_entries (
  id         text not null default public.new_id(),
  user_id    uuid not null references auth.users (id) on delete cascade,
  metric_id  text not null,
  date       date not null default current_date,
  value      numeric not null,
  note       text,
  primary key (user_id, id)
);
alter table public.metric_entries enable row level security;
drop policy if exists "metric_entries self rw" on public.metric_entries;
create policy "metric_entries self rw" on public.metric_entries
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);
create index if not exists metric_entries_metric_idx
  on public.metric_entries (user_id, metric_id, date);


-- ===== schema/11_nutrition.sql =====
-- ============================================================================
-- 11_nutrition.sql â€” PER-USER diet: targets, custom foods, meals, water
-- Catalog foods live in 04_catalog_nutrition.sql; meals snapshot macros so
-- edits to a food never rewrite history.
-- Depends on: 00_extensions.sql, 01 (auth)
-- ============================================================================

create table if not exists public.nutrition_targets (
  user_id    uuid primary key references auth.users (id) on delete cascade,
  calories   numeric not null default 2800,
  protein_g  numeric not null default 140,
  carbs_g    numeric not null default 350,
  fat_g      numeric not null default 70,
  water_ml   numeric not null default 3000,
  updated_at timestamptz not null default now()
);
alter table public.nutrition_targets enable row level security;
drop policy if exists "nutrition_targets self rw" on public.nutrition_targets;
create policy "nutrition_targets self rw" on public.nutrition_targets
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);
drop trigger if exists nutrition_targets_touch on public.nutrition_targets;
create trigger nutrition_targets_touch before update on public.nutrition_targets
  for each row execute function public.touch_updated_at();

-- User-added custom foods (catalog foods stay in food_catalog).
create table if not exists public.user_foods (
  id         text not null default public.new_id(),
  user_id    uuid not null references auth.users (id) on delete cascade,
  name       text not null,
  category   text not null check (category in ('protein','carb','fat','veg','other')),
  serving    text not null default '1 serving',
  calories   numeric not null default 0,
  protein_g  numeric not null default 0,
  carbs_g    numeric not null default 0,
  fat_g      numeric not null default 0,
  primary key (user_id, id)
);
alter table public.user_foods enable row level security;
drop policy if exists "user_foods self rw" on public.user_foods;
create policy "user_foods self rw" on public.user_foods
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

-- Logged meals (macros snapshotted at log time).
create table if not exists public.meals (
  id         text not null default public.new_id(),
  user_id    uuid not null references auth.users (id) on delete cascade,
  date       date not null default current_date,
  meal       text not null check (meal in
             ('breakfast','midmorning','lunch','preworkout','postworkout','dinner','snack')),
  food_id    text,                 -- soft ref: food_catalog | user_foods | 'sample'
  food_name  text not null,
  quantity   numeric not null default 1,
  calories   numeric not null default 0,
  protein_g  numeric not null default 0,
  carbs_g    numeric not null default 0,
  fat_g      numeric not null default 0,
  primary key (user_id, id)
);
alter table public.meals enable row level security;
drop policy if exists "meals self rw" on public.meals;
create policy "meals self rw" on public.meals
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);
create index if not exists meals_date_idx on public.meals (user_id, date);

-- Water log (one row per day; sum ml).
create table if not exists public.water_entries (
  user_id uuid not null references auth.users (id) on delete cascade,
  date    date not null default current_date,
  ml      numeric not null default 0,
  primary key (user_id, date)
);
alter table public.water_entries enable row level security;
drop policy if exists "water_entries self rw" on public.water_entries;
create policy "water_entries self rw" on public.water_entries
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);


-- ===== schema/12_cardio.sql =====
-- ============================================================================
-- 12_cardio.sql â€” PER-USER cardio & endurance (runs, skipping)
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


-- ===== schema/13_recovery.sql =====
-- ============================================================================
-- 13_recovery.sql â€” PER-USER recovery log (one entry per day, with history)
-- The old model stored a single RecObj; this makes it a dated series so
-- readiness/sleep/soreness can be tracked over time (nothing static).
-- Depends on: 00_extensions.sql, 01 (auth)
-- ============================================================================

create table if not exists public.recovery_entries (
  user_id    uuid not null references auth.users (id) on delete cascade,
  date       date not null default current_date,
  sleep_min  int  not null default 0,            -- minutes slept
  energy     numeric not null default 0,         -- 1-10
  fatigue    numeric not null default 0,         -- 1-10
  soreness   text not null default 'Low' check (soreness in ('Low','Moderate','High')),
  readiness  numeric not null default 0,         -- 1-10
  updated_at timestamptz not null default now(),
  primary key (user_id, date)
);
alter table public.recovery_entries enable row level security;
drop policy if exists "recovery_entries self rw" on public.recovery_entries;
create policy "recovery_entries self rw" on public.recovery_entries
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);
drop trigger if exists recovery_entries_touch on public.recovery_entries;
create trigger recovery_entries_touch before update on public.recovery_entries
  for each row execute function public.touch_updated_at();

-- Completed mobility items per day (the `mob` array).
create table if not exists public.recovery_mobility (
  user_id uuid not null references auth.users (id) on delete cascade,
  date    date not null default current_date,
  item    text not null,
  primary key (user_id, date, item)
);
alter table public.recovery_mobility enable row level security;
drop policy if exists "recovery_mobility self rw" on public.recovery_mobility;
create policy "recovery_mobility self rw" on public.recovery_mobility
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);


-- ===== schema/14_programme.sql =====
-- ============================================================================
-- 14_programme.sql â€” PER-USER 12-week programme progress
-- The week scaffold (phase/deload/eval) is global (programme_template);
-- here we store the user's per-week notes and per-day completed/missed ticks.
-- Depends on: 00_extensions.sql, 01 (auth), 06 (programme_template)
-- ============================================================================

create table if not exists public.user_programme_progress (
  user_id uuid not null references auth.users (id) on delete cascade,
  week    int  not null references public.programme_template (week),
  notes   text not null default '',
  updated_at timestamptz not null default now(),
  primary key (user_id, week)
);
alter table public.user_programme_progress enable row level security;
drop policy if exists "user_programme_progress self rw" on public.user_programme_progress;
create policy "user_programme_progress self rw" on public.user_programme_progress
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);
drop trigger if exists user_programme_progress_touch on public.user_programme_progress;
create trigger user_programme_progress_touch before update on public.user_programme_progress
  for each row execute function public.touch_updated_at();

-- Per-day status within a programme week.
create table if not exists public.user_programme_days (
  user_id uuid not null references auth.users (id) on delete cascade,
  week    int  not null,
  day_key text not null check (day_key in
          ('monday','tuesday','wednesday','thursday','friday','saturday','sunday')),
  status  text not null check (status in ('completed','missed')),
  primary key (user_id, week, day_key),
  foreign key (user_id, week)
    references public.user_programme_progress (user_id, week) on delete cascade
);
alter table public.user_programme_days enable row level security;
drop policy if exists "user_programme_days self rw" on public.user_programme_days;
create policy "user_programme_days self rw" on public.user_programme_days
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);


-- ===== schema/15_roadmap.sql =====
-- ============================================================================
-- 15_roadmap.sql â€” PER-USER long-term roadmap milestone state
-- Milestone definitions are global (milestone_catalog); this stores whether
-- the user has achieved each, when, and any note. Custom milestones allowed.
-- Depends on: 00_extensions.sql, 01 (auth), 06 (milestone_catalog)
-- ============================================================================

create table if not exists public.user_milestones (
  user_id     uuid not null references auth.users (id) on delete cascade,
  milestone_id text not null,            -- milestone_catalog.id or a custom id
  title       text not null,
  phase       text not null default '',
  achieved    boolean not null default false,
  achieved_on date,
  note        text,
  sort        int not null default 0,
  updated_at  timestamptz not null default now(),
  primary key (user_id, milestone_id)
);
alter table public.user_milestones enable row level security;
drop policy if exists "user_milestones self rw" on public.user_milestones;
create policy "user_milestones self rw" on public.user_milestones
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);
drop trigger if exists user_milestones_touch on public.user_milestones;
create trigger user_milestones_touch before update on public.user_milestones
  for each row execute function public.touch_updated_at();


-- ===== schema/16_academy.sql =====
-- ============================================================================
-- 16_academy.sql â€” PER-USER academy business planner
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


-- ===== schema/17_provisioning.sql =====
-- ============================================================================
-- 17_provisioning.sql â€” seed a brand-new user's own data from the catalogs
-- Call once at onboarding:  select public.seed_user_defaults(auth.uid());
-- (exposed to the backend via RPC). Idempotent â€” safe to call again.
-- Depends on: all catalog (02-06) + per-user (07-16) tables.
-- ============================================================================

create or replace function public.seed_user_defaults(uid uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  -- Only the owner (or the service role) may provision a given user.
  if auth.uid() is not null and auth.uid() <> uid then
    raise exception 'not authorized to seed another user';
  end if;

  -- settings + profile + targets --------------------------------------------
  insert into public.user_settings (user_id) values (uid)
    on conflict (user_id) do nothing;

  -- NOTE: baselines are intentionally EMPTY here â€” they are the user's own
  -- onboarding input, not canned defaults. Seeding fake values ('8-10 strict',
  -- '120' handstand, '10 km in 50-60 min', â€¦) made the dashboard show made-up
  -- "current status". Onboarding fills these in; until then they read blank/0.
  insert into public.athlete_profile (
    user_id, name, height_cm, weight_kg, training_days_per_week, session_minutes,
    rest_day, equipment, objectives,
    bl_pull_ups, bl_dips, bl_push_ups, bl_total_push_ups,
    bl_l_sit_seconds, bl_wall_handstand_seconds, bl_running, bl_injuries, start_date
  ) values (
    uid, 'Athlete', 181, 70, 6, 90, 'Sunday',
    array['Gymnastic rings','Pull-up bars','5 kg weights','Planned weighted vest (up to 25 kg)'],
    (select coalesce(array_agg(label order by sort), '{}') from public.objective_catalog),
    '', '', '', '',
    0, 0, '', '', current_date
  ) on conflict (user_id) do nothing;

  insert into public.nutrition_targets (user_id) values (uid)
    on conflict (user_id) do nothing;

  -- weekly plan (clone the template) -----------------------------------------
  insert into public.user_plan_days (user_id, key, label, title, focus, is_rest, sort)
  select uid, d.key, d.label, d.title, d.focus, d.is_rest, d.sort
  from public.plan_template_days d
  on conflict (user_id, key) do nothing;

  insert into public.user_plan_sections (user_id, id, day_key, name, sort)
  select uid, s.id, s.day_key, s.name, s.sort
  from public.plan_template_sections s
  on conflict (user_id, id) do nothing;

  insert into public.user_plan_exercises
    (id, user_id, day_key, section_id, sort, name, metric, sets, reps,
     hold_seconds, rest_seconds, notes, skill_tag, image_url)
  select e.id, uid, e.day_key, e.section_id, e.sort, e.name, e.metric, e.sets, e.reps,
         e.hold_seconds, e.rest_seconds, e.notes, e.skill_tag, e.image_url
  from public.plan_template_exercises e
  on conflict (user_id, id) do nothing;

  -- skills + ladders ---------------------------------------------------------
  insert into public.user_skills (user_id, skill_id, name, vis, pct, cur_step, pr, note)
  select uid, s.id, s.name, s.vis, 0, 0, '', coalesce(s.note, '')
  from public.skill_catalog s
  on conflict (user_id, skill_id) do nothing;

  insert into public.user_skill_steps (user_id, skill_id, step_index, label)
  select uid, st.skill_id, st.step_index, st.label
  from public.skill_catalog_steps st
  on conflict (user_id, skill_id, step_index) do nothing;

  -- programme progress rows (empty notes) ------------------------------------
  insert into public.user_programme_progress (user_id, week, notes)
  select uid, t.week, '' from public.programme_template t
  on conflict (user_id, week) do nothing;

  -- roadmap milestones -------------------------------------------------------
  insert into public.user_milestones (user_id, milestone_id, title, phase, achieved, sort)
  select uid, m.id, m.title, m.phase, false, m.sort
  from public.milestone_catalog m
  on conflict (user_id, milestone_id) do nothing;

  -- academy planner defaults (data/seed.ts DEFAULT_ACAD) ---------------------
  insert into public.academy_plan (user_id, rent, instr, util, mkt, ins, misc, setup)
  values (uid, 60000, 45000, 8000, 10000, 3000, 5000, 150000)
  on conflict (user_id) do nothing;

  insert into public.academy_equipment (user_id, name, qty, unit_cost, included, sort)
  select uid, v.name, v.qty, v.unit_cost, v.included, v.sort
  from (values
    ('Pull-up rig / bars', 2, 45000, true, 1),
    ('Parallettes', 8, 4500, true, 2),
    ('Gymnastic rings', 8, 3000, true, 3),
    ('Floor mats (sq ft)', 400, 90, true, 4),
    ('Resistance bands', 20, 600, false, 5),
    ('Wall bars / handstand wall', 1, 40000, false, 6)
  ) as v(name, qty, unit_cost, included, sort)
  where not exists (select 1 from public.academy_equipment ae where ae.user_id = uid);

  insert into public.academy_levels (user_id, level, members, monthly_fee, sort)
  select uid, v.level, v.members, v.fee, v.sort
  from (values
    ('Beginner', 14, 3000, 1),
    ('Intermediate', 10, 3500, 2),
    ('Advanced', 8, 4500, 3),
    ('Freestyle', 8, 4500, 4)
  ) as v(level, members, fee, sort)
  on conflict (user_id, level) do nothing;

  insert into public.academy_milestones (user_id, label, done, sort)
  select uid, v.label, false, v.sort
  from (values
    ('Define curriculum & levels', 1),
    ('Complete coaching certification', 2),
    ('Pick a location & budget', 3),
    ('Secure equipment quotes', 4),
    ('Pilot classes with a small group', 5),
    ('Legal, licence & insurance', 6),
    ('Launch plan & brand', 7),
    ('Open the academy', 8)
  ) as v(label, sort)
  where not exists (select 1 from public.academy_milestones am where am.user_id = uid);

  -- mark onboarded
  update public.user_settings set onboarded = true where user_id = uid;
  update public.profiles set onboarded = true where id = uid;
end;
$$;

revoke all on function public.seed_user_defaults(uuid) from public;
grant execute on function public.seed_user_defaults(uuid) to authenticated;


-- ===== schema/18_plan_sections.sql =====
-- ============================================================================
-- 18_plan_sections.sql â€” day SECTIONS (Warm-up / Skill / Coreâ€¦) + exercise images
-- Turns the flat plan into: day â†’ sections[] â†’ exercises[], fully editable,
-- plus a per-exercise image stored in Supabase Storage.
-- Depends on: 06 (plan templates), 07 (user plan), 00 (helpers)
-- ============================================================================

-- ---- Template sections (seeded from sitecontent groups) -------------------
create table if not exists public.plan_template_sections (
  id      text primary key,
  day_key text not null references public.plan_template_days (key) on delete cascade,
  name    text not null,
  sort    int  not null default 0
);
alter table public.plan_template_sections enable row level security;
drop policy if exists "plan_template_sections read" on public.plan_template_sections;
create policy "plan_template_sections read" on public.plan_template_sections
  for select to authenticated using (true);

-- Template exercises gain a section + optional image.
alter table public.plan_template_exercises add column if not exists section_id text;
alter table public.plan_template_exercises add column if not exists image_url  text;

-- ---- Per-user sections ----------------------------------------------------
create table if not exists public.user_plan_sections (
  user_id    uuid not null references auth.users (id) on delete cascade,
  id         text not null default public.new_id(),
  day_key    text not null,
  name       text not null,
  sort       int  not null default 0,
  updated_at timestamptz not null default now(),
  primary key (user_id, id),
  foreign key (user_id, day_key)
    references public.user_plan_days (user_id, key) on delete cascade
);
alter table public.user_plan_sections enable row level security;
drop policy if exists "user_plan_sections self rw" on public.user_plan_sections;
create policy "user_plan_sections self rw" on public.user_plan_sections
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);
drop trigger if exists user_plan_sections_touch on public.user_plan_sections;
create trigger user_plan_sections_touch before update on public.user_plan_sections
  for each row execute function public.touch_updated_at();

-- Per-user exercises gain a section + optional uploaded image.
alter table public.user_plan_exercises add column if not exists section_id text;
alter table public.user_plan_exercises add column if not exists image_url  text;
create index if not exists user_plan_exercises_section_idx
  on public.user_plan_exercises (user_id, section_id, sort);

-- ---- Storage bucket for uploaded exercise images --------------------------
insert into storage.buckets (id, name, public)
values ('exercise-images', 'exercise-images', true)
on conflict (id) do nothing;

-- Public read (images render via plain URL); writes limited to the owner's
-- own folder â€” files are stored under "<auth.uid()>/<filename>".
drop policy if exists "exercise-images public read"  on storage.objects;
drop policy if exists "exercise-images owner insert"  on storage.objects;
drop policy if exists "exercise-images owner update"  on storage.objects;
drop policy if exists "exercise-images owner delete"  on storage.objects;

create policy "exercise-images public read" on storage.objects
  for select using (bucket_id = 'exercise-images');

create policy "exercise-images owner insert" on storage.objects
  for insert to authenticated
  with check (bucket_id = 'exercise-images'
              and (storage.foldername(name))[1] = auth.uid()::text);

create policy "exercise-images owner update" on storage.objects
  for update to authenticated
  using (bucket_id = 'exercise-images'
         and (storage.foldername(name))[1] = auth.uid()::text);

create policy "exercise-images owner delete" on storage.objects
  for delete to authenticated
  using (bucket_id = 'exercise-images'
         and (storage.foldername(name))[1] = auth.uid()::text);


-- ===== schema/20_cycle_keys.sql =====
-- ============================================================================
-- 20_cycle_keys.sql â€” allow arbitrary plan-day keys (10-day rotating cycle)
-- The original schema pinned day keys to the 7 weekday names via CHECK
-- constraints. The plan is now a rotating cycle (`day-01`..`day-N`), so these
-- checks are dropped. Keys stay plain text (still PK / FK constrained).
-- Run AFTER the tables exist (02/06/07/08/14). Idempotent.
-- Depends on: 06, 07, 08, 14
-- ============================================================================

alter table public.plan_template_days    drop constraint if exists plan_template_days_key_check;
alter table public.user_plan_days         drop constraint if exists user_plan_days_key_check;
alter table public.workout_logs           drop constraint if exists workout_logs_day_key_check;
alter table public.active_sessions        drop constraint if exists active_sessions_day_key_check;
alter table public.user_programme_days    drop constraint if exists user_programme_days_day_key_check;


-- ===== schema/21_admin_usage.sql =====
-- ============================================================================
-- 21_admin_usage.sql â€” cross-user USAGE dashboard aggregation
-- A SECURITY DEFINER function that bypasses RLS to return one summary row per
-- user (workouts, training days, push/pull/legs reps, cardio, skills, PRs,
-- recovery). The app currently has NO admin/user role split â€” every signed-in
-- user is effectively an admin â€” so this is callable by any authenticated user.
-- (To restrict it later: uncomment the all-list guard below and grant per role.)
-- Depends on: 00_extensions.sql, 01 (auth), 08 (sessions), 09 (skills),
--             10 (metrics), 12 (cardio), 13 (recovery), 14 (programme)
-- ============================================================================

create or replace function public.admin_user_usage()
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  result jsonb;
  -- caller_email text := coalesce(auth.jwt() ->> 'email', '');
  -- admin_emails text[] := array['shivam.s@trutech.org'];
begin
  -- No role split yet: any authenticated user may read usage for everyone.
  -- To lock this down later, uncomment:
  -- if not (caller_email = any(admin_emails)) then
  --   raise exception 'Not authorized (admin only).' using errcode = '42501';
  -- end if;

  with
  -- completed workout logs: counts, totals + distinct training dates
  wl as (
    select user_id,
           count(*)                            as cnt,
           coalesce(sum(total_sets), 0)        as sets,
           coalesce(sum(total_reps), 0)        as reps,
           coalesce(sum(total_volume_kg), 0)   as volume,
           coalesce(sum(duration_seconds), 0)  as dur,
           max(date)                           as last_date,
           array_agg(distinct date order by date) as dates
    from workout_logs group by user_id
  ),
  -- per-exercise completion ticks (the "day completed" count)
  dc as (
    select user_id, count(*) as days, array_agg(date order by date) as dates
    from (
      select user_id, date from day_completions
      union
      select user_id, date from workout_logs
    ) activity_dates
    group by user_id
  ),
  -- categorized reps/holds from logged sets (push / pull / legs)
  er as (
    select e.user_id,
      coalesce(sum(case when e.name ~* '(push|dip|press|hspu)'                      then coalesce(s.reps, 0) else 0 end), 0) as push_reps,
      coalesce(sum(case when e.name ~* '(pull|row|muscle|chin|lat)'                 then coalesce(s.reps, 0) else 0 end), 0) as pull_reps,
      coalesce(sum(case when e.name ~* '(squat|lunge|pistol|calf|glute|bridge|leg)' then coalesce(s.reps, 0) else 0 end), 0) as leg_reps,
      coalesce(sum(coalesce(s.reps, 0)), 0)         as all_reps,
      coalesce(sum(coalesce(s.hold_seconds, 0)), 0) as hold_sec
    from logged_exercises e
    left join logged_sets s
      on s.user_id = e.user_id and s.logged_exercise_id = e.id
    group by e.user_id
  ),
  run_agg as (
    select user_id, count(*) as cnt,
           coalesce(sum(distance_km), 0)  as km,
           coalesce(sum(duration_min), 0) as mins
    from runs group by user_id
  ),
  skip_agg as (
    select user_id, count(*) as cnt,
           coalesce(sum(skips), 0)        as total,
           coalesce(sum(duration_min), 0) as mins
    from skips group by user_id
  ),
  sk as (
    select user_id,
           count(*)                       as cnt,
           coalesce(round(avg(pct)), 0)   as avg_pct,
           coalesce(max(pct), 0)          as max_pct,
           count(*) filter (where pct >= 90) as mastered,
           jsonb_agg(jsonb_build_object('name', name, 'pct', pct, 'id', skill_id)
                     order by pct desc)   as list
    from user_skills group by user_id
  ),
  pr as (
    select user_id, jsonb_object_agg(metric_id, mx) as prs
    from (
      select user_id, metric_id, max(value) as mx
      from metric_entries group by user_id, metric_id
    ) t
    group by user_id
  ),
  rec as (
    select user_id, count(*) as cnt,
           coalesce(round(avg(readiness)::numeric, 1), 0) as avg_read,
           max(date) as last_date
    from recovery_entries group by user_id
  ),
  rec_latest as (
    select distinct on (user_id) user_id, readiness, sleep_min, date
    from recovery_entries order by user_id, date desc
  ),
  prog as (
    select user_id, count(*) filter (where status = 'completed') as completed
    from user_programme_days group by user_id
  )
  select coalesce(jsonb_agg(q.obj order by q.last_active desc nulls last), '[]'::jsonb)
  into result
  from (
    select
      greatest(wl.last_date::timestamptz, rec.last_date::timestamptz, p.created_at) as last_active,
      jsonb_build_object(
        'id',            p.id,
        'email',         p.email,
        'name',          coalesce(ap.name, p.full_name, split_part(coalesce(p.email, 'athlete'), '@', 1)),
        'avatar',        p.avatar_url,
        'onboarded',     p.onboarded,
        'joined',        p.created_at,
        'lastActive',    greatest(wl.last_date::timestamptz, rec.last_date::timestamptz, p.created_at),
        'currentWeek',   coalesce(us.current_week, 1),
        'startDate',     ap.start_date,
        'weightKg',      ap.weight_kg,
        'trainingDaysPerWeek', ap.training_days_per_week,
        'trainingDays',  coalesce(dc.days, coalesce(array_length(wl.dates, 1), 0)),
        'trainingDates', to_jsonb(coalesce(dc.dates, wl.dates, array[]::date[])),
        'workouts', jsonb_build_object(
          'count',            coalesce(wl.cnt, 0),
          'totalSets',        coalesce(wl.sets, 0),
          'totalReps',        coalesce(wl.reps, 0),
          'totalVolumeKg',    coalesce(wl.volume, 0),
          'totalDurationSec', coalesce(wl.dur, 0)
        ),
        'push',        coalesce(er.push_reps, 0),
        'pull',        coalesce(er.pull_reps, 0),
        'legs',        coalesce(er.leg_reps, 0),
        'holdSeconds', coalesce(er.hold_sec, 0),
        'cardio', jsonb_build_object(
          'runs',         coalesce(run_agg.cnt, 0),
          'runKm',        coalesce(run_agg.km, 0),
          'runMin',       coalesce(run_agg.mins, 0),
          'skipSessions', coalesce(skip_agg.cnt, 0),
          'skipCount',    coalesce(skip_agg.total, 0),
          'skipMin',      coalesce(skip_agg.mins, 0)
        ),
        'skills', jsonb_build_object(
          'count',    coalesce(sk.cnt, 0),
          'avgPct',   coalesce(sk.avg_pct, 0),
          'maxPct',   coalesce(sk.max_pct, 0),
          'mastered', coalesce(sk.mastered, 0),
          'list',     coalesce(sk.list, '[]'::jsonb)
        ),
        'prs',                   coalesce(pr.prs, '{}'::jsonb),
        'programmeDaysCompleted', coalesce(prog.completed, 0),
        'recovery', jsonb_build_object(
          'entries',         coalesce(rec.cnt, 0),
          'avgReadiness',    coalesce(rec.avg_read, 0),
          'latestReadiness', coalesce(rl.readiness, 0),
          'latestSleepMin',  coalesce(rl.sleep_min, 0)
        )
      ) as obj
    from profiles p
    left join user_settings  us       on us.user_id       = p.id
    left join athlete_profile ap      on ap.user_id       = p.id
    left join wl                      on wl.user_id       = p.id
    left join dc                      on dc.user_id       = p.id
    left join er                      on er.user_id       = p.id
    left join run_agg                 on run_agg.user_id  = p.id
    left join skip_agg                on skip_agg.user_id = p.id
    left join sk                      on sk.user_id       = p.id
    left join pr                      on pr.user_id       = p.id
    left join rec                     on rec.user_id      = p.id
    left join rec_latest rl           on rl.user_id       = p.id
    left join prog                    on prog.user_id     = p.id
  ) q;

  return result;
end;
$$;

revoke all on function public.admin_user_usage() from public, anon;
grant execute on function public.admin_user_usage() to authenticated;

-- ============================================================================
-- admin_user_day_detail(target) â€” per-day / per-exercise completion for ONE
-- user. For every plan day (day-01â€¦) it returns the day's exercises and, for
-- each, whether that user has ever completed it (via day_completions ticks),
-- how many times, and the last date â€” plus how many of the day's exercises are
-- done vs missed, and how many logged sessions that day has. Loaded on demand
-- when a user is opened in the Usage dashboard. Same open access as above.
-- ============================================================================
create or replace function public.admin_user_day_detail(target uuid)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  result jsonb;
begin
  with ex as (
    select
      ue.day_key,
      ue.id,
      ue.name,
      ue.sort,
      coalesce(sec.name, '') as section,
      (select count(distinct dc.date) from day_completions dc
         where dc.user_id = ue.user_id and dc.exercise_id = ue.id) as completions,
      (select max(dc.date) from day_completions dc
         where dc.user_id = ue.user_id and dc.exercise_id = ue.id) as last_date
    from user_plan_exercises ue
    left join user_plan_sections sec
      on sec.user_id = ue.user_id and sec.id = ue.section_id
    where ue.user_id = target
  ),
  per_day_ex as (
    select day_key,
      jsonb_agg(jsonb_build_object(
        'id', id, 'name', name, 'section', section,
        'done', completions > 0, 'completions', completions, 'lastDate', last_date
      ) order by sort) as exercises,
      count(*)                               as total,
      count(*) filter (where completions > 0) as done_count,
      max(last_date)                          as last_date
    from ex group by day_key
  ),
  workout_exercises as (
    select le.log_id,
      jsonb_agg(jsonb_build_object(
        'exerciseId', le.exercise_id,
        'name', le.name,
        'metric', le.metric,
        'targetSets', coalesce(
          nullif(to_jsonb(le) ->> 'target_sets', '')::int,
          nullif(substring(le.notes from '\[\[target-sets:([0-9]+)\]\]'), '')::int,
          (select ue.sets from user_plan_exercises ue
           where ue.user_id = target and (ue.id = le.exercise_id or lower(trim(ue.name)) = lower(trim(le.name)))
           order by case when ue.id = le.exercise_id then 0 else 1 end limit 1)
        ),
        'targetReps', le.target_reps,
        'targetHold', le.target_hold,
        'skipped', le.skipped,
        'sets', coalesce(set_rows.items, '[]'::jsonb)
      ) order by le.sort) as exercises
    from logged_exercises le
    left join lateral (
      select jsonb_agg(jsonb_build_object(
        'reps', ls.reps,
        'holdSeconds', ls.hold_seconds,
        'weightKg', ls.weight_kg,
        'rpe', ls.rpe,
        'done', ls.done
      ) order by ls.set_index) as items
      from logged_sets ls
      where ls.user_id = le.user_id and ls.logged_exercise_id = le.id
    ) set_rows on true
    where le.user_id = target
    group by le.log_id
  ),
  sess as (
    select wl.day_key, count(*) as cnt, max(wl.date) as last_date,
      jsonb_agg(jsonb_build_object(
        'id', wl.id,
        'date', wl.date,
        'startedAt', wl.started_at,
        'finishedAt', wl.finished_at,
        'title', wl.title,
        'durationSeconds', wl.duration_seconds,
        'totalSets', wl.total_sets,
        'totalReps', wl.total_reps,
        'totalVolumeKg', wl.total_volume_kg,
        'exercises', coalesce(we.exercises, '[]'::jsonb)
      ) order by wl.started_at desc) as workouts
    from workout_logs wl
    left join workout_exercises we on we.log_id = wl.id
    where wl.user_id = target
    group by wl.day_key
  ),
  day_rows as (
    select d.key, d.label, d.title, d.focus, d.is_rest, d.sort
    from user_plan_days d
    where d.user_id = target
    union all
    select distinct wl.day_key, 'Other', 'Additional training', '', false, 9999
    from workout_logs wl
    where wl.user_id = target
      and not exists (
        select 1 from user_plan_days d where d.user_id = target and d.key = wl.day_key
      )
  )
  select coalesce(jsonb_agg(jsonb_build_object(
    'key',       d.key,
    'label',     d.label,
    'title',     d.title,
    'focus',     d.focus,
    'isRest',    d.is_rest,
    'sort',      d.sort,
    'total',     coalesce(pde.total, 0),
    'doneCount', coalesce(pde.done_count, 0),
    'lastDate',  greatest(pde.last_date, s.last_date),
    'sessions',  coalesce(s.cnt, 0),
    'exercises', coalesce(pde.exercises, '[]'::jsonb),
    'workouts',  coalesce(s.workouts, '[]'::jsonb)
  ) order by d.sort, d.key), '[]'::jsonb)
  into result
  from day_rows d
  left join per_day_ex pde on pde.day_key = d.key
  left join sess s         on s.day_key   = d.key;

  return result;
end;
$$;

revoke all on function public.admin_user_day_detail(uuid) from public, anon;
grant execute on function public.admin_user_day_detail(uuid) to authenticated;


-- ===== schema/22_delete_account.sql =====
-- ============================================================================
-- 22_delete_account.sql â€” self-service account deletion
-- Deleting a row from auth.users cascades to every per-user public table
-- (they all `references auth.users(id) on delete cascade`). The cookie/anon
-- client cannot touch auth.users, so this SECURITY DEFINER function lets a
-- signed-in user delete ONLY their own account (auth.uid()).
-- NOTE: uploaded exercise images are NOT removed here â€” Supabase blocks raw
-- DELETEs on storage.objects ("use the Storage API instead"), so the API route
-- (/api/account/delete) clears them via the Storage API before calling this.
-- Depends on: 01 (auth)
-- ============================================================================

create or replace function public.delete_my_account()
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  uid uuid := auth.uid();
begin
  if uid is null then
    raise exception 'Not authenticated.' using errcode = '42501';
  end if;

  -- Delete the auth user; all public per-user rows cascade via their FKs.
  delete from auth.users where id = uid;
end;
$$;

revoke all on function public.delete_my_account() from public, anon;
grant execute on function public.delete_my_account() to authenticated;


-- ===== schema/23_exercise_library.sql =====
-- Structured exercise library metadata, category membership and relationships.
-- Safe to run after the existing exercise and skill catalog schemas.

alter table public.exercise_catalog
  add column if not exists category text not null default 'General',
  add column if not exists difficulty text not null default 'Intermediate'
    check (difficulty in ('Beginner','Intermediate','Advanced','Elite')),
  add column if not exists equipment text[] not null default '{}',
  add column if not exists primary_muscles text[] not null default '{}',
  add column if not exists secondary_muscles text[] not null default '{}',
  add column if not exists movement_pattern text not null default 'general',
  add column if not exists exercise_type text not null default 'repetition',
  add column if not exists skill_tags text[] not null default '{}',
  add column if not exists instructions text,
  add column if not exists instruction_steps text[] not null default '{}',
  add column if not exists technique_cues text[] not null default '{}',
  add column if not exists common_mistakes text[] not null default '{}',
  add column if not exists safety_notes text,
  add column if not exists image_url text,
  add column if not exists video_url text;

create table if not exists public.exercise_category_catalog (
  id text primary key,
  name text not null,
  sort int not null default 0
);
alter table public.exercise_category_catalog enable row level security;
drop policy if exists "exercise categories read" on public.exercise_category_catalog;
create policy "exercise categories read" on public.exercise_category_catalog
  for select to authenticated using (true);

create table if not exists public.exercise_catalog_categories (
  exercise_id text not null references public.exercise_catalog(id) on delete cascade,
  category_id text not null references public.exercise_category_catalog(id) on delete cascade,
  sort_index int not null default 0,
  primary key (exercise_id, category_id)
);
create index if not exists exercise_catalog_categories_category_idx
  on public.exercise_catalog_categories(category_id, sort_index);
alter table public.exercise_catalog_categories enable row level security;
drop policy if exists "exercise category links read" on public.exercise_catalog_categories;
create policy "exercise category links read" on public.exercise_catalog_categories
  for select to authenticated using (true);

create table if not exists public.exercise_catalog_skills (
  exercise_id text not null references public.exercise_catalog(id) on delete cascade,
  skill_id text not null references public.skill_catalog(id) on delete cascade,
  relationship_type text not null default 'related_skill'
    check (relationship_type in ('related_skill','supporting','prerequisite')),
  primary key (exercise_id, skill_id, relationship_type)
);
create index if not exists exercise_catalog_skills_skill_idx
  on public.exercise_catalog_skills(skill_id, relationship_type);
alter table public.exercise_catalog_skills enable row level security;
drop policy if exists "exercise skill links read" on public.exercise_catalog_skills;
create policy "exercise skill links read" on public.exercise_catalog_skills
  for select to authenticated using (true);

create table if not exists public.exercise_relationships (
  id text primary key,
  source_exercise_id text not null references public.exercise_catalog(id) on delete cascade,
  target_exercise_id text not null references public.exercise_catalog(id) on delete cascade,
  relationship_type text not null check (relationship_type in (
    'progression','regression','easier_variation','harder_variation',
    'alternative','supporting','prerequisite','equipment_variation',
    'related_movement_pattern'
  )),
  notes text,
  check (source_exercise_id <> target_exercise_id),
  unique (source_exercise_id, target_exercise_id, relationship_type)
);
create index if not exists exercise_relationships_source_idx
  on public.exercise_relationships(source_exercise_id, relationship_type);
create index if not exists exercise_relationships_target_idx
  on public.exercise_relationships(target_exercise_id, relationship_type);
alter table public.exercise_relationships enable row level security;
drop policy if exists "exercise relationships read" on public.exercise_relationships;
create policy "exercise relationships read" on public.exercise_relationships
  for select to authenticated using (true);

-- Progression edges point from the easier rung to the harder rung. Reject an
-- edge that would make a cycle, while allowing alternative/supporting links.
create or replace function public.prevent_exercise_progression_cycle()
returns trigger language plpgsql as $$
begin
  if new.relationship_type = 'progression' then
    if exists (
      with recursive reachable(id) as (
        select new.target_exercise_id
        union
        select r.target_exercise_id
        from public.exercise_relationships r
        join reachable on reachable.id = r.source_exercise_id
        where r.relationship_type = 'progression'
      )
      select 1 from reachable where id = new.source_exercise_id
    ) then
      raise exception 'Exercise progression would create a cycle';
    end if;
  end if;
  return new;
end;
$$;
drop trigger if exists exercise_progression_cycle_guard on public.exercise_relationships;
create trigger exercise_progression_cycle_guard
  before insert or update of source_exercise_id, target_exercise_id, relationship_type
  on public.exercise_relationships
  for each row execute function public.prevent_exercise_progression_cycle();


-- ===== schema/24_session_target_sets.sql =====
-- Preserve the exercise set count prescribed by the plan at session time.
-- Existing session rows remain readable and have no assumed target count.
alter table public.logged_exercises
  add column if not exists target_sets integer;


-- ===== schema/25_usage_session_history.sql =====
-- ============================================================================
-- 25_usage_session_history.sql â€” include every session in user usage history
-- A SECURITY DEFINER function that bypasses RLS to return one summary row per
-- user (workouts, training days, push/pull/legs reps, cardio, skills, PRs,
-- recovery). The app currently has NO admin/user role split â€” every signed-in
-- user is effectively an admin â€” so this is callable by any authenticated user.
-- (To restrict it later: uncomment the all-list guard below and grant per role.)
-- Depends on: 00_extensions.sql, 01 (auth), 08 (sessions), 09 (skills),
--             10 (metrics), 12 (cardio), 13 (recovery), 14 (programme)
-- ============================================================================

create or replace function public.admin_user_usage()
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  result jsonb;
  -- caller_email text := coalesce(auth.jwt() ->> 'email', '');
  -- admin_emails text[] := array['shivam.s@trutech.org'];
begin
  -- No role split yet: any authenticated user may read usage for everyone.
  -- To lock this down later, uncomment:
  -- if not (caller_email = any(admin_emails)) then
  --   raise exception 'Not authorized (admin only).' using errcode = '42501';
  -- end if;

  with
  -- completed workout logs: counts, totals + distinct training dates
  wl as (
    select user_id,
           count(*)                            as cnt,
           coalesce(sum(total_sets), 0)        as sets,
           coalesce(sum(total_reps), 0)        as reps,
           coalesce(sum(total_volume_kg), 0)   as volume,
           coalesce(sum(duration_seconds), 0)  as dur,
           max(date)                           as last_date,
           array_agg(distinct date order by date) as dates
    from workout_logs group by user_id
  ),
  -- per-exercise completion ticks (the "day completed" count)
  dc as (
    select user_id, count(*) as days, array_agg(date order by date) as dates
    from (
      select user_id, date from day_completions
      union
      select user_id, date from workout_logs
    ) activity_dates
    group by user_id
  ),
  -- categorized reps/holds from logged sets (push / pull / legs)
  er as (
    select e.user_id,
      coalesce(sum(case when e.name ~* '(push|dip|press|hspu)'                      then coalesce(s.reps, 0) else 0 end), 0) as push_reps,
      coalesce(sum(case when e.name ~* '(pull|row|muscle|chin|lat)'                 then coalesce(s.reps, 0) else 0 end), 0) as pull_reps,
      coalesce(sum(case when e.name ~* '(squat|lunge|pistol|calf|glute|bridge|leg)' then coalesce(s.reps, 0) else 0 end), 0) as leg_reps,
      coalesce(sum(coalesce(s.reps, 0)), 0)         as all_reps,
      coalesce(sum(coalesce(s.hold_seconds, 0)), 0) as hold_sec
    from logged_exercises e
    left join logged_sets s
      on s.user_id = e.user_id and s.logged_exercise_id = e.id
    group by e.user_id
  ),
  run_agg as (
    select user_id, count(*) as cnt,
           coalesce(sum(distance_km), 0)  as km,
           coalesce(sum(duration_min), 0) as mins
    from runs group by user_id
  ),
  skip_agg as (
    select user_id, count(*) as cnt,
           coalesce(sum(skips), 0)        as total,
           coalesce(sum(duration_min), 0) as mins
    from skips group by user_id
  ),
  sk as (
    select user_id,
           count(*)                       as cnt,
           coalesce(round(avg(pct)), 0)   as avg_pct,
           coalesce(max(pct), 0)          as max_pct,
           count(*) filter (where pct >= 90) as mastered,
           jsonb_agg(jsonb_build_object('name', name, 'pct', pct, 'id', skill_id)
                     order by pct desc)   as list
    from user_skills group by user_id
  ),
  pr as (
    select user_id, jsonb_object_agg(metric_id, mx) as prs
    from (
      select user_id, metric_id, max(value) as mx
      from metric_entries group by user_id, metric_id
    ) t
    group by user_id
  ),
  rec as (
    select user_id, count(*) as cnt,
           coalesce(round(avg(readiness)::numeric, 1), 0) as avg_read,
           max(date) as last_date
    from recovery_entries group by user_id
  ),
  rec_latest as (
    select distinct on (user_id) user_id, readiness, sleep_min, date
    from recovery_entries order by user_id, date desc
  ),
  prog as (
    select user_id, count(*) filter (where status = 'completed') as completed
    from user_programme_days group by user_id
  )
  select coalesce(jsonb_agg(q.obj order by q.last_active desc nulls last), '[]'::jsonb)
  into result
  from (
    select
      greatest(wl.last_date::timestamptz, rec.last_date::timestamptz, p.created_at) as last_active,
      jsonb_build_object(
        'id',            p.id,
        'email',         p.email,
        'name',          coalesce(ap.name, p.full_name, split_part(coalesce(p.email, 'athlete'), '@', 1)),
        'avatar',        p.avatar_url,
        'onboarded',     p.onboarded,
        'joined',        p.created_at,
        'lastActive',    greatest(wl.last_date::timestamptz, rec.last_date::timestamptz, p.created_at),
        'currentWeek',   coalesce(us.current_week, 1),
        'startDate',     ap.start_date,
        'weightKg',      ap.weight_kg,
        'trainingDaysPerWeek', ap.training_days_per_week,
        'trainingDays',  coalesce(dc.days, coalesce(array_length(wl.dates, 1), 0)),
        'trainingDates', to_jsonb(coalesce(dc.dates, wl.dates, array[]::date[])),
        'workouts', jsonb_build_object(
          'count',            coalesce(wl.cnt, 0),
          'totalSets',        coalesce(wl.sets, 0),
          'totalReps',        coalesce(wl.reps, 0),
          'totalVolumeKg',    coalesce(wl.volume, 0),
          'totalDurationSec', coalesce(wl.dur, 0)
        ),
        'push',        coalesce(er.push_reps, 0),
        'pull',        coalesce(er.pull_reps, 0),
        'legs',        coalesce(er.leg_reps, 0),
        'holdSeconds', coalesce(er.hold_sec, 0),
        'cardio', jsonb_build_object(
          'runs',         coalesce(run_agg.cnt, 0),
          'runKm',        coalesce(run_agg.km, 0),
          'runMin',       coalesce(run_agg.mins, 0),
          'skipSessions', coalesce(skip_agg.cnt, 0),
          'skipCount',    coalesce(skip_agg.total, 0),
          'skipMin',      coalesce(skip_agg.mins, 0)
        ),
        'skills', jsonb_build_object(
          'count',    coalesce(sk.cnt, 0),
          'avgPct',   coalesce(sk.avg_pct, 0),
          'maxPct',   coalesce(sk.max_pct, 0),
          'mastered', coalesce(sk.mastered, 0),
          'list',     coalesce(sk.list, '[]'::jsonb)
        ),
        'prs',                   coalesce(pr.prs, '{}'::jsonb),
        'programmeDaysCompleted', coalesce(prog.completed, 0),
        'recovery', jsonb_build_object(
          'entries',         coalesce(rec.cnt, 0),
          'avgReadiness',    coalesce(rec.avg_read, 0),
          'latestReadiness', coalesce(rl.readiness, 0),
          'latestSleepMin',  coalesce(rl.sleep_min, 0)
        )
      ) as obj
    from profiles p
    left join user_settings  us       on us.user_id       = p.id
    left join athlete_profile ap      on ap.user_id       = p.id
    left join wl                      on wl.user_id       = p.id
    left join dc                      on dc.user_id       = p.id
    left join er                      on er.user_id       = p.id
    left join run_agg                 on run_agg.user_id  = p.id
    left join skip_agg                on skip_agg.user_id = p.id
    left join sk                      on sk.user_id       = p.id
    left join pr                      on pr.user_id       = p.id
    left join rec                     on rec.user_id      = p.id
    left join rec_latest rl           on rl.user_id       = p.id
    left join prog                    on prog.user_id     = p.id
  ) q;

  return result;
end;
$$;

revoke all on function public.admin_user_usage() from public, anon;
grant execute on function public.admin_user_usage() to authenticated;

-- ============================================================================
-- admin_user_day_detail(target) â€” per-day / per-exercise completion for ONE
-- user. For every plan day (day-01â€¦) it returns the day's exercises and, for
-- each, whether that user has ever completed it (via day_completions ticks),
-- how many times, and the last date â€” plus how many of the day's exercises are
-- done vs missed, and how many logged sessions that day has. Loaded on demand
-- when a user is opened in the Usage dashboard. Same open access as above.
-- ============================================================================
create or replace function public.admin_user_day_detail(target uuid)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  result jsonb;
begin
  with ex as (
    select
      ue.day_key,
      ue.id,
      ue.name,
      ue.sort,
      coalesce(sec.name, '') as section,
      (select count(distinct dc.date) from day_completions dc
         where dc.user_id = ue.user_id and dc.exercise_id = ue.id) as completions,
      (select max(dc.date) from day_completions dc
         where dc.user_id = ue.user_id and dc.exercise_id = ue.id) as last_date
    from user_plan_exercises ue
    left join user_plan_sections sec
      on sec.user_id = ue.user_id and sec.id = ue.section_id
    where ue.user_id = target
  ),
  per_day_ex as (
    select day_key,
      jsonb_agg(jsonb_build_object(
        'id', id, 'name', name, 'section', section,
        'done', completions > 0, 'completions', completions, 'lastDate', last_date
      ) order by sort) as exercises,
      count(*)                               as total,
      count(*) filter (where completions > 0) as done_count,
      max(last_date)                          as last_date
    from ex group by day_key
  ),
  workout_exercises as (
    select le.log_id,
      jsonb_agg(jsonb_build_object(
        'exerciseId', le.exercise_id,
        'name', le.name,
        'metric', le.metric,
        'targetSets', coalesce(
          nullif(to_jsonb(le) ->> 'target_sets', '')::int,
          nullif(substring(le.notes from '\[\[target-sets:([0-9]+)\]\]'), '')::int,
          (select ue.sets from user_plan_exercises ue
           where ue.user_id = target and (ue.id = le.exercise_id or lower(trim(ue.name)) = lower(trim(le.name)))
           order by case when ue.id = le.exercise_id then 0 else 1 end limit 1)
        ),
        'targetReps', le.target_reps,
        'targetHold', le.target_hold,
        'skipped', le.skipped,
        'sets', coalesce(set_rows.items, '[]'::jsonb)
      ) order by le.sort) as exercises
    from logged_exercises le
    left join lateral (
      select jsonb_agg(jsonb_build_object(
        'reps', ls.reps,
        'holdSeconds', ls.hold_seconds,
        'weightKg', ls.weight_kg,
        'rpe', ls.rpe,
        'done', ls.done
      ) order by ls.set_index) as items
      from logged_sets ls
      where ls.user_id = le.user_id and ls.logged_exercise_id = le.id
    ) set_rows on true
    where le.user_id = target
    group by le.log_id
  ),
  sess as (
    select wl.day_key, count(*) as cnt, max(wl.date) as last_date,
      jsonb_agg(jsonb_build_object(
        'id', wl.id,
        'date', wl.date,
        'startedAt', wl.started_at,
        'finishedAt', wl.finished_at,
        'title', wl.title,
        'durationSeconds', wl.duration_seconds,
        'totalSets', wl.total_sets,
        'totalReps', wl.total_reps,
        'totalVolumeKg', wl.total_volume_kg,
        'exercises', coalesce(we.exercises, '[]'::jsonb)
      ) order by wl.started_at desc) as workouts
    from workout_logs wl
    left join workout_exercises we on we.log_id = wl.id
    where wl.user_id = target
    group by wl.day_key
  ),
  day_rows as (
    select d.key, d.label, d.title, d.focus, d.is_rest, d.sort
    from user_plan_days d
    where d.user_id = target
    union all
    select distinct wl.day_key, 'Other', 'Additional training', '', false, 9999
    from workout_logs wl
    where wl.user_id = target
      and not exists (
        select 1 from user_plan_days d where d.user_id = target and d.key = wl.day_key
      )
  )
  select coalesce(jsonb_agg(jsonb_build_object(
    'key',       d.key,
    'label',     d.label,
    'title',     d.title,
    'focus',     d.focus,
    'isRest',    d.is_rest,
    'sort',      d.sort,
    'total',     coalesce(pde.total, 0),
    'doneCount', coalesce(pde.done_count, 0),
    'lastDate',  greatest(pde.last_date, s.last_date),
    'sessions',  coalesce(s.cnt, 0),
    'exercises', coalesce(pde.exercises, '[]'::jsonb),
    'workouts',  coalesce(s.workouts, '[]'::jsonb)
  ) order by d.sort, d.key), '[]'::jsonb)
  into result
  from day_rows d
  left join per_day_ex pde on pde.day_key = d.key
  left join sess s         on s.day_key   = d.key;

  return result;
end;
$$;

revoke all on function public.admin_user_day_detail(uuid) from public, anon;
grant execute on function public.admin_user_day_detail(uuid) to authenticated;


-- ===== schema/19_grants.sql =====
-- ============================================================================
-- 19_grants.sql â€” role privileges for the API (the `authenticated` role)
-- Tables created via the SQL editor are NOT auto-granted to Supabase's
-- anon/authenticated roles, which causes "permission denied for table â€¦"
-- even with RLS policies in place (RLS gates rows; GRANT gates the table).
-- This grants table/sequence/function access; RLS still restricts each row.
-- Run LAST. Idempotent.
-- ============================================================================

grant usage on schema public to anon, authenticated;

-- Full table access for signed-in users (row visibility still enforced by RLS).
grant select, insert, update, delete on all tables in schema public to authenticated;
-- Catalog reads for anon too (their RLS policies are "to authenticated", so this
-- is harmless, but keeps parity with Supabase defaults).
grant select on all tables in schema public to anon;

grant usage, select on all sequences in schema public to anon, authenticated;
grant execute on all functions in schema public to anon, authenticated;

-- Make the same grants apply to any tables/sequences/functions added later.
alter default privileges in schema public
  grant select, insert, update, delete on tables to authenticated;
alter default privileges in schema public
  grant select on tables to anon;
alter default privileges in schema public
  grant usage, select on sequences to anon, authenticated;
alter default privileges in schema public
  grant execute on functions to anon, authenticated;


-- ===== seed/01_equipment_objectives.sql =====
-- ============================================================================
-- seed/01_equipment_objectives.sql â€” onboarding option lists
-- Source: data/seed.ts DEFAULT_PROFILE.equipment / .objectives
-- Idempotent (upsert by id).
-- ============================================================================

insert into public.equipment_catalog (id, label, sort) values
  ('eq-rings',   'Gymnastic rings', 1),
  ('eq-bars',    'Pull-up bars', 2),
  ('eq-5kg',     '5 kg weights', 3),
  ('eq-vest',    'Planned weighted vest (up to 25 kg)', 4),
  ('eq-parallettes', 'Parallettes', 5),
  ('eq-bands',   'Resistance bands', 6)
on conflict (id) do update set label = excluded.label, sort = excluded.sort;

insert into public.objective_catalog (id, label, sort) values
  ('ob-physique',   'Lean muscular physique', 1),
  ('ob-strength',   'Advanced calisthenics strength', 2),
  ('ob-muscleup',   'Muscle-up', 3),
  ('ob-handstand',  'Freestanding handstand', 4),
  ('ob-planche',    'Planche', 5),
  ('ob-planche-pu', 'Planche push-ups', 6),
  ('ob-hspu',       'Handstand push-ups', 7),
  ('ob-frontlever', 'Front lever', 8),
  ('ob-backlever',  'Back lever', 9),
  ('ob-flag',       'Human flag', 10),
  ('ob-oapu',       'One-arm pull-up', 11),
  ('ob-freestyle',  'Freestyle calisthenics', 12),
  ('ob-stage',      'Stage performance', 13),
  ('ob-pro',        'Professional athlete development', 14),
  ('ob-academy',    'Establish my own calisthenics academy', 15)
on conflict (id) do update set label = excluded.label, sort = excluded.sort;


-- ===== seed/02_skills.sql =====
-- ============================================================================
-- seed/02_skills.sql â€” skill catalog + progression ladders
-- Source: data/skillLibrary.ts SKILL_LIBRARY (kept in sync)
-- Idempotent. Re-running ADDS any new skills to existing users too (the
-- provisioning RPC inserts catalog skills they don't yet have).
-- ============================================================================

insert into public.skill_catalog (id, name, vis, note, sort) values
  ('planche',       'Planche',                 'img:planche',  'Straight-arm pushing hold. Protract hard, lean until the wrists load, keep the hips level.', 1),
  ('pseudoplanche', 'Pseudo-Planche Push-up',  'psPush',       'Hands low by the hips, scapula fully protracted, lean forward - the protraction is what keeps collapsing. Build the protracted hold first.', 2),
  ('ninety',        '90-degree Push-up',       'plancheLean',  'Bent-arm planche push-up. Build a strong pseudo-planche push-up and planche lean first.', 3),
  ('hspu',          'Handstand Push-up',       'wallHS',       'Vertical pressing power. Build pike strength, add range on the wall, then go freestanding.', 4),
  ('ringdips',      'Ring Dips',               'ringPush',     'The rings fight you for balance. Own the support hold, turn the rings out, then add depth and load.', 5),
  ('muscleup',      'Muscle-up',               'img:muscleUp', 'Bar pull-to-dip transition. Explosive chest-to-bar pulling plus a confident false grip unlock the turnover.', 6),
  ('ringmuscleup',  'Ring Muscle-up',          'muscleUp',     'The hardest muscle-up - the rings add instability on top of the false grip. Own ring dips and a false-grip pull-up first.', 7),
  ('frontlever',    'Front Lever',             'frontLever',   'Depress and retract the scapula, hollow the body, drive the bar toward the hips.', 8),
  ('backlever',     'Back Lever',              'backLever',    'Shoulder-extension hold. Earn the German hang before holding - go slow.', 9),
  ('onearm',        'One-Arm Pull-up',         'oneArm',       'Long-term pulling goal. Bank weighted pull-up and archer volume first.', 10),
  ('handstand',     'Handstand',               'handstand',    'Stack wrists, shoulders and hips. Spread the fingers and push the floor away.', 11),
  ('humanflag',     'Human Flag',              'humanFlag',    'Push with the bottom arm, pull with the top; lateral core and shoulders are the limiter.', 12),
  ('lsit',          'L-Sit',                   'lsit',         'Depress the shoulders, lock the knees, point the toes. Compression sets the ceiling.', 13),
  ('dragonflag',    'Dragon Flag',             'hollow',       'Full-body anterior core. Keep the body rigid and lower under control - no piking.', 14),
  ('pistol',        'Pistol Squat',            'squat',        'Single-leg squat. Ankle mobility and a controlled deep squat come first.', 15)
on conflict (id) do update
  set name = excluded.name, vis = excluded.vis, note = excluded.note, sort = excluded.sort;

delete from public.skill_catalog_steps where skill_id in
  ('planche','pseudoplanche','ninety','hspu','ringdips','muscleup','ringmuscleup',
   'frontlever','backlever','onearm','handstand','humanflag','lsit','dragonflag','pistol');

insert into public.skill_catalog_steps (skill_id, step_index, label) values
  ('planche',0,'Planche lean'),('planche',1,'Frog stand'),('planche',2,'Tuck planche'),
  ('planche',3,'Advanced tuck planche'),('planche',4,'Straddle planche'),('planche',5,'Full planche'),

  ('pseudoplanche',0,'Protracted plank hold'),('pseudoplanche',1,'Pseudo-planche hold'),
  ('pseudoplanche',2,'Pseudo-planche push-up (slight lean)'),('pseudoplanche',3,'Deep pseudo-planche push-up'),
  ('pseudoplanche',4,'Feet-elevated pseudo-planche push-up'),('pseudoplanche',5,'Full-lean pseudo-planche push-up'),

  ('ninety',0,'Pseudo-planche push-up'),('ninety',1,'Deep pseudo-planche push-up'),
  ('ninety',2,'Planche-lean push-up'),('ninety',3,'Tuck 90-degree hold'),
  ('ninety',4,'Straddle 90-degree push-up'),('ninety',5,'Full 90-degree push-up'),

  ('hspu',0,'Pike push-up'),('hspu',1,'Feet-elevated pike push-up'),('hspu',2,'Wall HSPU negative'),
  ('hspu',3,'Wall HSPU (full range)'),('hspu',4,'Deficit wall HSPU'),('hspu',5,'Freestanding HSPU'),

  ('ringdips',0,'Parallel-bar dips'),('ringdips',1,'Ring support hold'),
  ('ringdips',2,'Ring support turned out (RTO)'),('ringdips',3,'Ring dip negatives'),
  ('ringdips',4,'Ring dips'),('ringdips',5,'Ring dips turned out'),('ringdips',6,'Weighted ring dips'),

  ('muscleup',0,'Explosive pull-up'),('muscleup',1,'Chest-to-bar pull-up'),
  ('muscleup',2,'False-grip hang & pull'),('muscleup',3,'Transition negative'),
  ('muscleup',4,'Low-bar / jumping muscle-up'),('muscleup',5,'Bar muscle-up'),

  ('ringmuscleup',0,'Ring support hold (RTO)'),('ringmuscleup',1,'False-grip ring row'),
  ('ringmuscleup',2,'False-grip ring pull-up'),('ringmuscleup',3,'Ring dips'),
  ('ringmuscleup',4,'Ring transition negative'),('ringmuscleup',5,'Banded / jumping ring muscle-up'),
  ('ringmuscleup',6,'Strict ring muscle-up'),

  ('frontlever',0,'Tuck front lever'),('frontlever',1,'Advanced tuck front lever'),
  ('frontlever',2,'One-leg front lever'),('frontlever',3,'Straddle front lever'),
  ('frontlever',4,'Half-lay front lever'),('frontlever',5,'Full front lever'),

  ('backlever',0,'Skin the cat'),('backlever',1,'German hang'),('backlever',2,'Tuck back lever'),
  ('backlever',3,'Advanced tuck back lever'),('backlever',4,'One-leg back lever'),
  ('backlever',5,'Straddle back lever'),('backlever',6,'Full back lever'),

  ('onearm',0,'Weighted pull-up'),('onearm',1,'Archer pull-up'),('onearm',2,'Typewriter pull-up'),
  ('onearm',3,'Assisted one-arm (band)'),('onearm',4,'One-arm negative'),('onearm',5,'One-arm pull-up'),

  ('handstand',0,'Wrist prep & wall plank'),('handstand',1,'Chest-to-wall hold'),
  ('handstand',2,'Kick-up to wall'),('handstand',3,'Heel-pull balance'),
  ('handstand',4,'Freestanding handstand'),('handstand',5,'Handstand walk'),

  ('humanflag',0,'Support press hold'),('humanflag',1,'Vertical flag'),('humanflag',2,'Chamber hold'),
  ('humanflag',3,'Tuck flag'),('humanflag',4,'Straddle flag'),('humanflag',5,'Full flag'),

  ('lsit',0,'Foot-supported L-sit'),('lsit',1,'Tuck L-sit'),('lsit',2,'One-leg L-sit'),
  ('lsit',3,'Full L-sit'),('lsit',4,'L-sit to V-sit raise'),('lsit',5,'V-sit'),

  ('dragonflag',0,'Hollow body hold'),('dragonflag',1,'Tuck dragon flag negative'),
  ('dragonflag',2,'Tuck dragon flag'),('dragonflag',3,'Straddle dragon flag'),
  ('dragonflag',4,'Single-leg dragon flag'),('dragonflag',5,'Full dragon flag'),

  ('pistol',0,'Box squat (assisted)'),('pistol',1,'Deep squat hold'),('pistol',2,'Elevated pistol'),
  ('pistol',3,'Rolling pistol'),('pistol',4,'Band / TRX-assisted pistol'),('pistol',5,'Full pistol squat');


-- ===== seed/03_foods.sql =====
-- ============================================================================
-- seed/03_foods.sql â€” baseline food database + quick-add foods
-- Source: data/foods.ts DEFAULT_FOODS + QUICK_FOODS
-- Idempotent.
-- ============================================================================

insert into public.food_catalog (id, name, category, serving, calories, protein_g, carbs_g, fat_g, is_quick, sort) values
  -- Protein
  ('food-1','Egg (whole)','protein','1 egg',72,6.3,0.4,5,false,1),
  ('food-2','Egg whites','protein','100 g',52,11,0.7,0.2,false,2),
  ('food-3','Paneer','protein','100 g',296,18,3.4,23,false,3),
  ('food-4','Chicken breast (cooked)','protein','100 g',165,31,0,3.6,false,4),
  ('food-5','Soy chunks (dry)','protein','50 g',173,26,17,0.5,false,5),
  ('food-6','Dal (cooked)','protein','1 bowl (150 g)',150,9,20,3,false,6),
  ('food-7','Rajma (cooked)','protein','1 bowl (150 g)',170,10,25,2,false,7),
  ('food-8','Chole (cooked)','protein','1 bowl (150 g)',190,10,27,4,false,8),
  ('food-9','Curd / Dahi','protein','1 bowl (150 g)',90,5,7,5,false,9),
  ('food-10','Milk (toned)','protein','250 ml',125,8,12,5,false,10),
  ('food-11','Tofu','protein','100 g',144,15,3,9,false,11),
  ('food-12','Whey protein','protein','1 scoop (30 g)',120,24,3,1.5,false,12),
  ('food-13','Roasted chana','protein','50 g',180,10,30,3,false,13),
  -- Carbs
  ('food-14','Cooked rice','carb','1 bowl (150 g)',195,4,42,0.4,false,14),
  ('food-15','Roti (whole wheat)','carb','1 medium',110,3,22,1,false,15),
  ('food-16','Oats (dry)','carb','50 g',190,6.5,33,3.5,false,16),
  ('food-17','Banana','carb','1 medium',105,1.3,27,0.4,false,17),
  ('food-18','Potato (boiled)','carb','100 g',87,2,20,0.1,false,18),
  ('food-19','Apple','carb','1 medium',95,0.5,25,0.3,false,19),
  ('food-20','Toast (whole wheat)','carb','1 slice',75,3,13,1,false,20),
  -- Fats
  ('food-21','Almonds','fat','10 pieces',70,2.6,2.4,6,false,21),
  ('food-22','Peanuts','fat','30 g',170,7,5,14,false,22),
  ('food-23','Mixed seeds','fat','15 g',85,3,3,7,false,23),
  ('food-24','Peanut butter','fat','1 tbsp (16 g)',95,4,3,8,false,24),
  ('food-25','Cooking oil','fat','1 tsp (5 ml)',45,0,0,5,false,25),
  ('food-26','Ghee','fat','1 tsp (5 g)',45,0,0,5,false,26),
  -- Veg / other
  ('food-27','Mixed vegetables (cooked)','veg','1 bowl (150 g)',80,3,12,2,false,27),
  ('food-28','Green salad','veg','1 bowl',35,2,6,0.3,false,28),
  -- Quick-add foods (category estimated; macros from QUICK_FOODS)
  ('qf-1','Poha with peanuts','carb','1 plate',330,8,52,10,true,101),
  ('qf-2','Idli Ã— 3 with sambar','carb','3 idli',300,10,58,3,true,102),
  ('qf-3','Egg bhurji Ã— 3 eggs','protein','3 eggs',280,20,3,21,true,103),
  ('qf-4','Chicken curry + 2 roti','protein','1 plate',620,42,55,22,true,104),
  ('qf-5','Dal + rice bowl','carb','1 bowl',480,18,82,8,true,105),
  ('qf-6','Paneer tikka (150 g)','protein','150 g',360,24,8,26,true,106),
  ('qf-7','Whey shake','protein','1 shake',130,25,3,2,true,107),
  ('qf-8','Curd bowl (200 g)','protein','200 g',130,8,10,6,true,108),
  ('qf-9','Banana (quick)','carb','1 medium',105,1,27,0,true,109)
on conflict (id) do update set
  name = excluded.name, category = excluded.category, serving = excluded.serving,
  calories = excluded.calories, protein_g = excluded.protein_g, carbs_g = excluded.carbs_g,
  fat_g = excluded.fat_g, is_quick = excluded.is_quick, sort = excluded.sort;


-- ===== seed/04_metrics.sql =====
-- ============================================================================
-- seed/04_metrics.sql â€” metric categories + metric definitions
-- Source: data/metrics.ts DEFAULT_METRICS + METRIC_CATEGORY_LABELS
-- Idempotent.
-- ============================================================================

insert into public.metric_category (id, label, sort) values
  ('strength','Strength',1),
  ('static','Static Skills',2),
  ('balance','Balance',3),
  ('endurance','Endurance',4),
  ('body','Body Measurements',5)
on conflict (id) do update set label = excluded.label, sort = excluded.sort;

insert into public.metric_catalog (id, label, unit, category, higher_is_better, sort) values
  ('m-pullups','Pull-ups (max)','reps','strength',true,1),
  ('m-dips','Dips (max)','reps','strength',true,2),
  ('m-pushups','Push-ups (continuous)','reps','strength',true,3),
  ('m-wpullups','Weighted pull-up','kg added','strength',true,4),
  ('m-wdips','Weighted dip','kg added','strength',true,5),
  ('m-squats','Squats (max)','reps','strength',true,6),
  ('m-bss','Bulgarian split squat','reps/leg','strength',true,7),

  ('m-planche','Planche hold','sec','static',true,8),
  ('m-frontlever','Front lever hold','sec','static',true,9),
  ('m-backlever','Back lever hold','sec','static',true,10),
  ('m-lsit','L-sit','sec','static',true,11),
  ('m-vsit','V-sit','sec','static',true,12),
  ('m-flag','Human flag hold','sec','static',true,13),

  ('m-wallhs','Wall handstand','sec','balance',true,14),
  ('m-freehs','Freestanding handstand','sec','balance',true,15),
  ('m-hswalk','Handstand walk','steps','balance',true,16),

  ('m-run1k','1 km run','min','endurance',false,17),
  ('m-run5k','5 km run','min','endurance',false,18),
  ('m-run10k','10 km run','min','endurance',false,19),
  ('m-skip','Skipping (unbroken)','skips','endurance',true,20),

  ('m-weight','Bodyweight','kg','body',true,21),
  ('m-waist','Waist','cm','body',false,22),
  ('m-chest','Chest','cm','body',true,23),
  ('m-shoulders','Shoulders','cm','body',true,24),
  ('m-arms','Arms','cm','body',true,25),
  ('m-thighs','Thighs','cm','body',true,26),
  ('m-bodyfat','Body fat (est.)','%','body',false,27)
on conflict (id) do update set
  label = excluded.label, unit = excluded.unit, category = excluded.category,
  higher_is_better = excluded.higher_is_better, sort = excluded.sort;


-- ===== seed/05_programme_and_milestones.sql =====
-- ============================================================================
-- seed/05_programme_and_milestones.sql â€” 12-week scaffold + roadmap milestones
-- Source: data/programme.ts buildProgramme() + data/seed.ts DEFAULT_MILESTONES
-- Idempotent.
-- ============================================================================

-- 12-week programme: phase 1 (w1-4), phase 2 (w5-8), phase 3 (w9-12);
-- deload on weeks 4 & 8; evaluation on week 12.
insert into public.programme_template (week, phase, phase_name, is_deload, is_evaluation)
select
  w,
  case when w <= 4 then 1 when w <= 8 then 2 else 3 end as phase,
  case when w <= 4 then 'Foundation'
       when w <= 8 then 'Strength & Skill Development'
       else 'Consolidation & Testing' end as phase_name,
  (w = 4 or w = 8) as is_deload,
  (w = 12) as is_evaluation
from generate_series(1, 12) as w
on conflict (week) do update set
  phase = excluded.phase, phase_name = excluded.phase_name,
  is_deload = excluded.is_deload, is_evaluation = excluded.is_evaluation;

insert into public.milestone_catalog (id, title, phase, sort) values
  ('ms-musclup','First muscle-up','Year 1',1),
  ('ms-free-hs','First freestanding handstand','Year 1',2),
  ('ms-10s-hs','First 10-second handstand','Year 1',3),
  ('ms-tuck-planche','First tuck planche','Year 1',4),
  ('ms-tuck-fl','First tuck front lever','Year 1',5),
  ('ms-backlever','First back lever','Year 2',6),
  ('ms-flag','First human flag','Year 2',7),
  ('ms-oapu','First one-arm pull-up','Year 3',8),
  ('ms-freestyle','First freestyle performance','Year 3',9),
  ('ms-first-batch','First coaching batch','Years 4-6+',10),
  ('ms-academy','Academy launch','Years 4-6+',11)
on conflict (id) do update set
  title = excluded.title, phase = excluded.phase, sort = excluded.sort;


-- ===== seed/06_plan_template.sql =====
-- ============================================================================
-- seed/06_plan_template.sql â€” default 10-DAY ROTATING CYCLE (days + exercises)
-- Source: data/programme.ts DEFAULT_PLAN (beginner skill + strength cycle).
-- Keys are day-01..day-10 (not weekdays): the app picks "today" from the
-- calendar date modulo the cycle length. Also derives exercise_catalog.
-- Idempotent. Clears the old (weekday) template first so re-seeding is clean.
-- ============================================================================

delete from public.plan_template_exercises;
delete from public.plan_template_sections;
delete from public.plan_template_days;

insert into public.plan_template_days (key, label, title, focus, is_rest, sort) values
  ('day-01','Day 1','Pull Strength','Build your first strict pull-up - negatives, band work and rows',false,1),
  ('day-02','Day 2','Push Strength','Push-up and dip strength, first planche and HSPU foundations',false,2),
  ('day-03','Day 3','Legs + Core','Lower-body strength, single-leg control and midline',false,3),
  ('day-04','Day 4','Active Recovery + Mobility','Light movement, mobility and short handstand prep',false,4),
  ('day-05','Day 5','Pull + Muscle-up Prep','More pulling strength plus the muscle-up grip and explosive pull',false,5),
  ('day-06','Day 6','Push + Handstand','Handstand balance plus pressing and dip strength',false,6),
  ('day-07','Day 7','Legs + Conditioning','Lower-body power and conditioning to stay lean',false,7),
  ('day-08','Day 8','Active Recovery + Mobility','Second recovery day - mobility, light handstand, easy cardio',false,8),
  ('day-09','Day 9','Skill + Full Body','Fresh skill practice plus a light full-body strength touch',false,9),
  ('day-10','Day 10','Rest','Full recovery - sleep, nutrition, light walking only',true,10)
on conflict (key) do update set
  label = excluded.label, title = excluded.title, focus = excluded.focus,
  is_rest = excluded.is_rest, sort = excluded.sort;

insert into public.plan_template_exercises
  (id, day_key, sort, name, metric, sets, reps, hold_seconds, rest_seconds, notes, skill_tag) values
  -- Day 1 â€” Pull Strength
  ('pt-d01-01','day-01',1,'Dead hang','hold',3,null,'15-30',60,'Warm-up - build grip',null),
  ('pt-d01-02','day-01',2,'Scapular pull-ups','reps',3,'8-10',null,45,'Shoulders down, no elbow bend',null),
  ('pt-d01-03','day-01',3,'Negative pull-ups','reps',4,'3-5',null,120,'Jump to the top, 2s hold, 3-5s lower',null),
  ('pt-d01-04','day-01',4,'Band-assisted pull-ups','reps',3,'5-8',null,120,'Only as many as stay strict',null),
  ('pt-d01-05','day-01',5,'Australian rows','reps',3,'8-12',null,90,'Lower the bar to make it harder',null),
  ('pt-d01-06','day-01',6,'Ring / inverted rows','reps',3,'8-12',null,90,null,null),
  ('pt-d01-07','day-01',7,'Hollow body hold','hold',3,null,'20-40',60,null,'dragonflag'),
  ('pt-d01-08','day-01',8,'Ring biceps curls','reps',2,'10-12',null,90,null,null),

  -- Day 2 â€” Push Strength
  ('pt-d02-01','day-02',1,'Wrist & shoulder prep','duration',1,null,'90',30,'Warm-up',null),
  ('pt-d02-02','day-02',2,'Push-ups (incline to full)','reps',4,'8-12',null,90,'Use an incline until you reach full depth',null),
  ('pt-d02-03','day-02',3,'Pseudo-planche push-ups','reps',3,'5-8',null,120,'Keep the scapula protracted','pseudoplanche'),
  ('pt-d02-04','day-02',4,'Planche lean','hold',3,null,'10-20',90,null,'planche'),
  ('pt-d02-05','day-02',5,'Dips (bench to parallel bar)','reps',3,'5-8',null,120,'Bench/support-assisted until strong',null),
  ('pt-d02-06','day-02',6,'Pike push-ups','reps',3,'6-10',null,90,null,'hspu'),
  ('pt-d02-07','day-02',7,'Diamond push-ups','reps',2,'8-12',null,60,null,null),
  ('pt-d02-08','day-02',8,'Hollow rocks','reps',3,'12-16',null,60,null,null),

  -- Day 3 â€” Legs + Core
  ('pt-d03-01','day-03',1,'Leg swings & hip openers','duration',1,null,'90',30,'Warm-up',null),
  ('pt-d03-02','day-03',2,'Bodyweight squats','reps',4,'15-20',null,90,null,null),
  ('pt-d03-03','day-03',3,'Bulgarian split squats','reps',3,'8-12 each leg',null,90,null,null),
  ('pt-d03-04','day-03',4,'Pistol squat progression','reps',3,'3-6 each leg',null,90,'Box/assisted until controlled','pistol'),
  ('pt-d03-05','day-03',5,'Nordic curl negatives','reps',3,'4-6',null,90,null,null),
  ('pt-d03-06','day-03',6,'Calf raises','reps',3,'15-20',null,60,null,null),
  ('pt-d03-07','day-03',7,'Hanging knee raises','reps',3,'8-12',null,90,null,'lsit'),
  ('pt-d03-08','day-03',8,'Plank','hold',3,null,'30-45',60,null,null),

  -- Day 4 â€” Active Recovery + Mobility
  ('pt-d04-01','day-04',1,'Full-body mobility flow','duration',1,null,'900',0,'Shoulders, hips, wrists, thoracic - slow',null),
  ('pt-d04-02','day-04',2,'Handstand wrist & shoulder prep','duration',1,null,'300',0,'Daily handstand prep - frequency over intensity','handstand'),
  ('pt-d04-03','day-04',3,'Easy zone-2 cardio','duration',1,null,'1200-1800',0,'20-30 min walk/cycle - stay lean',null),
  ('pt-d04-04','day-04',4,'Deep stretch & foam roll','duration',1,null,'600',0,'Hamstrings, hips, chest',null),

  -- Day 5 â€” Pull + Muscle-up Prep
  ('pt-d05-01','day-05',1,'Dead hang + scap pulls','hold',2,null,'30',60,'Warm-up',null),
  ('pt-d05-02','day-05',2,'Pull-ups or negatives','reps',4,'3-6',null,120,'Strict reps if you have them, else slow negatives',null),
  ('pt-d05-03','day-05',3,'False-grip hang','hold',3,null,'10-20',90,'Builds the muscle-up grip','muscleup'),
  ('pt-d05-04','day-05',4,'Explosive / chest-to-bar attempts','reps',4,'2-4',null,150,'Pull as high and as fast as you can','muscleup'),
  ('pt-d05-05','day-05',5,'Tuck front lever hold','hold',3,null,'8-15',120,null,'frontlever'),
  ('pt-d05-06','day-05',6,'Ring rows','reps',3,'8-12',null,90,null,null),
  ('pt-d05-07','day-05',7,'Hanging knee raises','reps',3,'8-12',null,90,null,'lsit'),

  -- Day 6 â€” Push + Handstand
  ('pt-d06-01','day-06',1,'Wrist & shoulder prep','duration',1,null,'120',30,'Warm-up',null),
  ('pt-d06-02','day-06',2,'Wall plank (hollow)','hold',2,null,'30-45',60,null,'handstand'),
  ('pt-d06-03','day-06',3,'Chest-to-wall handstand hold','hold',4,null,'20-45',90,'Ribs in, push tall, point the toes','handstand'),
  ('pt-d06-04','day-06',4,'Pike push-ups / wall HSPU negatives','reps',3,'5-8',null,120,null,'hspu'),
  ('pt-d06-05','day-06',5,'Dips','reps',3,'5-8',null,120,'Parallel bar; try rings when stable','ringdips'),
  ('pt-d06-06','day-06',6,'Push-ups','reps',3,'10-15',null,90,null,null),
  ('pt-d06-07','day-06',7,'Hollow body hold','hold',3,null,'20-40',60,null,'dragonflag'),

  -- Day 7 â€” Legs + Conditioning
  ('pt-d07-01','day-07',1,'Leg swings & ankle prep','duration',1,null,'90',30,'Warm-up',null),
  ('pt-d07-02','day-07',2,'Squats / jump squats','reps',4,'12-15',null,90,null,null),
  ('pt-d07-03','day-07',3,'Walking lunges','reps',3,'10 each leg',null,90,null,null),
  ('pt-d07-04','day-07',4,'Step-ups','reps',3,'10 each leg',null,60,null,null),
  ('pt-d07-05','day-07',5,'Skipping intervals','duration',1,null,'600',0,'30s on / 30s off x 10',null),
  ('pt-d07-06','day-07',6,'Easy-moderate run','duration',1,null,'1200-1500',0,'20-25 min',null),
  ('pt-d07-07','day-07',7,'Side plank','hold',3,null,'20-40 each side',60,null,null),

  -- Day 8 â€” Active Recovery + Mobility
  ('pt-d08-01','day-08',1,'Full-body mobility flow','duration',1,null,'900',0,'Slow, controlled',null),
  ('pt-d08-02','day-08',2,'Handstand wall holds (easy)','hold',3,null,'20-40',60,'Light practice - little and often','handstand'),
  ('pt-d08-03','day-08',3,'Easy zone-2 cardio','duration',1,null,'1200-1800',0,'20-30 min easy',null),
  ('pt-d08-04','day-08',4,'Stretch & breathe','duration',1,null,'600',0,null,null),

  -- Day 9 â€” Skill + Full Body
  ('pt-d09-01','day-09',1,'Handstand free practice','duration',1,null,'600',0,'Fresh - chase balance','handstand'),
  ('pt-d09-02','day-09',2,'Tuck front lever hold','hold',3,null,'8-15',120,null,'frontlever'),
  ('pt-d09-03','day-09',3,'Skin the cat / tuck back lever','reps',3,'3-5',null,90,'Ease slowly into the shoulders','backlever'),
  ('pt-d09-04','day-09',4,'Ring support + dips','reps',3,'5-8',null,120,null,'ringdips'),
  ('pt-d09-05','day-09',5,'Pull-ups or rows','reps',3,'5-10',null,120,null,null),
  ('pt-d09-06','day-09',6,'L-sit (tuck to full)','hold',3,null,'10-20',90,null,'lsit'),
  ('pt-d09-07','day-09',7,'Dragon flag negatives','reps',3,'3-5',null,90,null,'dragonflag')
on conflict (id) do update set
  day_key = excluded.day_key, sort = excluded.sort, name = excluded.name,
  metric = excluded.metric, sets = excluded.sets, reps = excluded.reps,
  hold_seconds = excluded.hold_seconds, rest_seconds = excluded.rest_seconds,
  notes = excluded.notes, skill_tag = excluded.skill_tag;
  -- Day 10 â€” Rest (no exercises)

-- Derive a de-duplicated exercise library from the plan (stable hash ids).
insert into public.exercise_catalog as catalog
  (id, name, metric, default_sets, default_reps, default_hold, rest_seconds, notes, skill_tag, sort)
select distinct on (lower(plan.name))
  'exc-' || substr(md5(lower(plan.name)), 1, 12),
  plan.name, plan.metric, plan.sets, plan.reps, plan.hold_seconds, plan.rest_seconds, plan.notes, plan.skill_tag, plan.sort
from public.plan_template_exercises as plan
where true
order by lower(plan.name), plan.sort
on conflict (id) do update set
  metric = excluded.metric, skill_tag = excluded.skill_tag
where catalog.metric is distinct from excluded.metric
   or catalog.skill_tag is distinct from excluded.skill_tag;


-- ===== seed/07_plan_sections.sql =====
-- ============================================================================
-- seed/07_plan_sections.sql â€” template sections + exerciseâ†’section mapping
-- Source: the 10-day DEFAULT_PLAN structure (Warm-up / Skill / Strength / Core).
-- Must run AFTER seed/06 (which (re)creates plan_template_days + exercises).
-- Idempotent.
-- ============================================================================

delete from public.plan_template_sections;

insert into public.plan_template_sections (id, day_key, name, sort) values
  ('sec-d01-1','day-01','Warm-up',1),
  ('sec-d01-2','day-01','Pull Strength',2),
  ('sec-d01-3','day-01','Rows & Arms',3),
  ('sec-d01-4','day-01','Core',4),

  ('sec-d02-1','day-02','Warm-up',1),
  ('sec-d02-2','day-02','Push Strength',2),
  ('sec-d02-3','day-02','Dips & Triceps',3),
  ('sec-d02-4','day-02','Core',4),

  ('sec-d03-1','day-03','Warm-up',1),
  ('sec-d03-2','day-03','Leg Strength',2),
  ('sec-d03-3','day-03','Core',3),

  ('sec-d04-1','day-04','Mobility & Prep',1),
  ('sec-d04-2','day-04','Light Cardio',2),
  ('sec-d04-3','day-04','Cooldown',3),

  ('sec-d05-1','day-05','Warm-up',1),
  ('sec-d05-2','day-05','Pull Strength',2),
  ('sec-d05-3','day-05','Muscle-up Prep',3),
  ('sec-d05-4','day-05','Lever & Core',4),

  ('sec-d06-1','day-06','Warm-up',1),
  ('sec-d06-2','day-06','Handstand',2),
  ('sec-d06-3','day-06','Push Strength',3),
  ('sec-d06-4','day-06','Core',4),

  ('sec-d07-1','day-07','Warm-up',1),
  ('sec-d07-2','day-07','Leg Strength',2),
  ('sec-d07-3','day-07','Conditioning',3),
  ('sec-d07-4','day-07','Core',4),

  ('sec-d08-1','day-08','Mobility & Skill',1),
  ('sec-d08-2','day-08','Light Cardio',2),
  ('sec-d08-3','day-08','Cooldown',3),

  ('sec-d09-1','day-09','Skill Practice',1),
  ('sec-d09-2','day-09','Strength',2),
  ('sec-d09-3','day-09','Core',3)
on conflict (id) do update set day_key = excluded.day_key, name = excluded.name, sort = excluded.sort;

-- Assign each template exercise to its section.
update public.plan_template_exercises set section_id = 'sec-d01-1' where id in ('pt-d01-01','pt-d01-02');
update public.plan_template_exercises set section_id = 'sec-d01-2' where id in ('pt-d01-03','pt-d01-04');
update public.plan_template_exercises set section_id = 'sec-d01-3' where id in ('pt-d01-05','pt-d01-06','pt-d01-08');
update public.plan_template_exercises set section_id = 'sec-d01-4' where id in ('pt-d01-07');

update public.plan_template_exercises set section_id = 'sec-d02-1' where id in ('pt-d02-01');
update public.plan_template_exercises set section_id = 'sec-d02-2' where id in ('pt-d02-02','pt-d02-03','pt-d02-04');
update public.plan_template_exercises set section_id = 'sec-d02-3' where id in ('pt-d02-05','pt-d02-06','pt-d02-07');
update public.plan_template_exercises set section_id = 'sec-d02-4' where id in ('pt-d02-08');

update public.plan_template_exercises set section_id = 'sec-d03-1' where id in ('pt-d03-01');
update public.plan_template_exercises set section_id = 'sec-d03-2' where id in ('pt-d03-02','pt-d03-03','pt-d03-04','pt-d03-05','pt-d03-06');
update public.plan_template_exercises set section_id = 'sec-d03-3' where id in ('pt-d03-07','pt-d03-08');

update public.plan_template_exercises set section_id = 'sec-d04-1' where id in ('pt-d04-01','pt-d04-02');
update public.plan_template_exercises set section_id = 'sec-d04-2' where id in ('pt-d04-03');
update public.plan_template_exercises set section_id = 'sec-d04-3' where id in ('pt-d04-04');

update public.plan_template_exercises set section_id = 'sec-d05-1' where id in ('pt-d05-01');
update public.plan_template_exercises set section_id = 'sec-d05-2' where id in ('pt-d05-02');
update public.plan_template_exercises set section_id = 'sec-d05-3' where id in ('pt-d05-03','pt-d05-04');
update public.plan_template_exercises set section_id = 'sec-d05-4' where id in ('pt-d05-05','pt-d05-06','pt-d05-07');

update public.plan_template_exercises set section_id = 'sec-d06-1' where id in ('pt-d06-01');
update public.plan_template_exercises set section_id = 'sec-d06-2' where id in ('pt-d06-02','pt-d06-03');
update public.plan_template_exercises set section_id = 'sec-d06-3' where id in ('pt-d06-04','pt-d06-05','pt-d06-06');
update public.plan_template_exercises set section_id = 'sec-d06-4' where id in ('pt-d06-07');

update public.plan_template_exercises set section_id = 'sec-d07-1' where id in ('pt-d07-01');
update public.plan_template_exercises set section_id = 'sec-d07-2' where id in ('pt-d07-02','pt-d07-03','pt-d07-04');
update public.plan_template_exercises set section_id = 'sec-d07-3' where id in ('pt-d07-05','pt-d07-06');
update public.plan_template_exercises set section_id = 'sec-d07-4' where id in ('pt-d07-07');

update public.plan_template_exercises set section_id = 'sec-d08-1' where id in ('pt-d08-01','pt-d08-02');
update public.plan_template_exercises set section_id = 'sec-d08-2' where id in ('pt-d08-03');
update public.plan_template_exercises set section_id = 'sec-d08-3' where id in ('pt-d08-04');

update public.plan_template_exercises set section_id = 'sec-d09-1' where id in ('pt-d09-01','pt-d09-02','pt-d09-03');
update public.plan_template_exercises set section_id = 'sec-d09-2' where id in ('pt-d09-04','pt-d09-05');
update public.plan_template_exercises set section_id = 'sec-d09-3' where id in ('pt-d09-06','pt-d09-07');


-- ===== seed/08_exercise_library.sql =====
-- Full source import: 378 category placements, 369 distinct names.
-- Re-running updates catalog metadata and links without duplicate records.
insert into public.exercise_category_catalog(id,name,sort) values
('01-push-exercises','Push Exercises',1)
,('02-ring-push-exercises','Ring Push Exercises',2)
,('03-dip-and-bar-push-exercises','Dip and Bar Push Exercises',3)
,('04-pull-exercises','Pull Exercises',4)
,('05-ring-pull-exercises','Ring Pull Exercises',5)
,('06-muscle-up-exercises','Muscle-up Exercises',6)
,('07-planche-progressions','Planche Progressions',7)
,('08-front-lever-progressions','Front Lever Progressions',8)
,('09-back-lever-progressions','Back Lever Progressions',9)
,('10-handstand-progressions','Handstand Progressions',10)
,('11-human-flag-progressions','Human Flag Progressions',11)
,('12-l-sit-v-sit-and-compression','L-Sit, V-Sit and Compression',12)
,('13-core-exercises','Core Exercises',13)
,('14-leg-exercises','Leg Exercises',14)
,('15-freestyle-and-dynamic-movements','Freestyle and Dynamic Movements',15)
,('16-cardio-and-endurance','Cardio and Endurance',16)
,('17-warm-up-and-mobility','Warm-up and Mobility',17)
,('18-recovery','Recovery',18)
,('19-main-skills-lab','Main Skills Lab',19)
on conflict(id) do update set name=excluded.name,sort=excluded.sort;

create temporary table if not exists exercise_library_source(category_id text,sort_index int,name text);
truncate table exercise_library_source;
insert into exercise_library_source(category_id,sort_index,name) values
('01-push-exercises',1,'Standard Push-up')
,('01-push-exercises',2,'Incline Push-up')
,('01-push-exercises',3,'Decline Push-up')
,('01-push-exercises',4,'Wide-Grip Push-up')
,('01-push-exercises',5,'Close-Grip Push-up')
,('01-push-exercises',6,'Diamond Push-up')
,('01-push-exercises',7,'Archer Push-up')
,('01-push-exercises',8,'One-Arm Push-up')
,('01-push-exercises',9,'Incline One-Arm Push-up')
,('01-push-exercises',10,'Straddle One-Arm Push-up')
,('01-push-exercises',11,'Knee Push-up')
,('01-push-exercises',12,'Negative Push-up')
,('01-push-exercises',13,'Explosive Push-up')
,('01-push-exercises',14,'Clap Push-up')
,('01-push-exercises',15,'Full-Body Explosive Push-up')
,('01-push-exercises',16,'Pike Push-up')
,('01-push-exercises',17,'Elevated Pike Push-up')
,('01-push-exercises',18,'Feet-Elevated Pike Push-up')
,('01-push-exercises',19,'Wall Pike Push-up')
,('01-push-exercises',20,'Hindu Push-up')
,('01-push-exercises',21,'Sphinx Push-up')
,('01-push-exercises',22,'Tiger Bend Push-up')
,('01-push-exercises',23,'Plyometric Push-up')
,('01-push-exercises',24,'Aztec Push-up')
,('01-push-exercises',25,'180-Degree Push-up')
,('01-push-exercises',26,'Scapular Push-up')
,('01-push-exercises',27,'Deficit Push-up on Parallettes')
,('02-ring-push-exercises',1,'Ring Push-up')
,('02-ring-push-exercises',2,'Deep Ring Push-up')
,('02-ring-push-exercises',3,'Wide Ring Push-up')
,('02-ring-push-exercises',4,'Ring Archer Push-up')
,('02-ring-push-exercises',5,'Ring Turned-Out Push-up')
,('02-ring-push-exercises',6,'Ring Support Hold')
,('02-ring-push-exercises',7,'Ring Turn-Out Support Hold')
,('02-ring-push-exercises',8,'Ring Dip')
,('02-ring-push-exercises',9,'Ring Triceps Dip')
,('02-ring-push-exercises',10,'Ring Triceps Extension')
,('02-ring-push-exercises',11,'Ring Chest Fly')
,('02-ring-push-exercises',12,'Ring Pike Push-up')
,('02-ring-push-exercises',13,'Bulgarian Ring Dip')
,('02-ring-push-exercises',14,'Ring L-Sit Dip')
,('02-ring-push-exercises',15,'Ring RTO Dip')
,('02-ring-push-exercises',16,'Ring Forward-Lean Dip')
,('02-ring-push-exercises',17,'Ring Support Hold with RTO')
,('03-dip-and-bar-push-exercises',1,'Parallel Bar Dip')
,('03-dip-and-bar-push-exercises',2,'Straight Bar Dip')
,('03-dip-and-bar-push-exercises',3,'Bench Dip')
,('03-dip-and-bar-push-exercises',4,'Assisted Dip')
,('03-dip-and-bar-push-exercises',5,'Negative Dip')
,('03-dip-and-bar-push-exercises',6,'Deep Dip Hold')
,('03-dip-and-bar-push-exercises',7,'Weighted Dip')
,('03-dip-and-bar-push-exercises',8,'L-Sit Dip')
,('03-dip-and-bar-push-exercises',9,'Wide Dip')
,('03-dip-and-bar-push-exercises',10,'Forward-Lean Dip')
,('03-dip-and-bar-push-exercises',11,'Korean Dip')
,('03-dip-and-bar-push-exercises',12,'Russian Dip')
,('03-dip-and-bar-push-exercises',13,'One-Arm Dip')
,('03-dip-and-bar-push-exercises',14,'Impossible Dip Progression')
,('03-dip-and-bar-push-exercises',15,'RTO Dip')
,('03-dip-and-bar-push-exercises',16,'RTO Lean Dip')
,('03-dip-and-bar-push-exercises',17,'Parallel Bar Support Hold')
,('04-pull-exercises',1,'Strict Pull-up')
,('04-pull-exercises',2,'Chin-up')
,('04-pull-exercises',3,'Wide-Grip Pull-up')
,('04-pull-exercises',4,'Close-Grip Pull-up')
,('04-pull-exercises',5,'Neutral-Grip Pull-up')
,('04-pull-exercises',6,'Archer Pull-up')
,('04-pull-exercises',7,'Typewriter Pull-up')
,('04-pull-exercises',8,'One-Arm Pull-up')
,('04-pull-exercises',9,'Assisted One-Arm Pull-up')
,('04-pull-exercises',10,'Negative One-Arm Pull-up')
,('04-pull-exercises',11,'One-Arm Chin-up')
,('04-pull-exercises',12,'One-Arm High Pull-up')
,('04-pull-exercises',13,'Negative Pull-up')
,('04-pull-exercises',14,'Band-Assisted Pull-up')
,('04-pull-exercises',15,'Explosive Pull-up')
,('04-pull-exercises',16,'High Pull-up')
,('04-pull-exercises',17,'Chest-to-Bar Pull-up')
,('04-pull-exercises',18,'Explosive Chest-to-Bar Pull-up')
,('04-pull-exercises',19,'Sternum Pull-up')
,('04-pull-exercises',20,'Weighted Pull-up')
,('04-pull-exercises',21,'L-Sit Pull-up')
,('04-pull-exercises',22,'False-Grip Pull-up')
,('04-pull-exercises',23,'Towel Pull-up')
,('04-pull-exercises',24,'Scapular Pull-up')
,('04-pull-exercises',25,'Australian Pull-up')
,('04-pull-exercises',26,'Incline Bodyweight Row')
,('04-pull-exercises',27,'Inverted Row')
,('04-pull-exercises',28,'Feet-Elevated Inverted Row')
,('04-pull-exercises',29,'One-Arm Dead Hang')
,('04-pull-exercises',30,'Passive Dead Hang')
,('04-pull-exercises',31,'Active Hang')
,('04-pull-exercises',32,'Chin-Over-Bar Hold')
,('05-ring-pull-exercises',1,'Ring Row')
,('05-ring-pull-exercises',2,'Feet-Elevated Ring Row')
,('05-ring-pull-exercises',3,'Horizontal Ring Row')
,('05-ring-pull-exercises',4,'Archer Ring Row')
,('05-ring-pull-exercises',5,'Ring High Row')
,('05-ring-pull-exercises',6,'Ring Scapular Row')
,('05-ring-pull-exercises',7,'Ring Face Pull')
,('05-ring-pull-exercises',8,'Ring Rear Delt Row')
,('05-ring-pull-exercises',9,'Ring Biceps Curl')
,('05-ring-pull-exercises',10,'Ring Bodyweight Curl')
,('05-ring-pull-exercises',11,'Ring Chin-up')
,('05-ring-pull-exercises',12,'Ring Pull-up')
,('05-ring-pull-exercises',13,'Ring False-Grip Hang')
,('05-ring-pull-exercises',14,'Ring False-Grip Pull-up')
,('06-muscle-up-exercises',1,'Jumping Muscle-up')
,('06-muscle-up-exercises',2,'Low-Bar Muscle-up Transition')
,('06-muscle-up-exercises',3,'Low-Ring Muscle-up')
,('06-muscle-up-exercises',4,'Assisted Muscle-up Transition')
,('06-muscle-up-exercises',5,'Band-Assisted Muscle-up')
,('06-muscle-up-exercises',6,'Negative Muscle-up')
,('06-muscle-up-exercises',7,'Kipping Muscle-up')
,('06-muscle-up-exercises',8,'Bar Muscle-up')
,('06-muscle-up-exercises',9,'Strict Bar Muscle-up')
,('06-muscle-up-exercises',10,'Ring Muscle-up')
,('06-muscle-up-exercises',11,'Strict Ring Muscle-up')
,('06-muscle-up-exercises',12,'Weighted Muscle-up')
,('06-muscle-up-exercises',13,'Wide Muscle-up')
,('06-muscle-up-exercises',14,'L-Sit Muscle-up')
,('06-muscle-up-exercises',15,'Archer Muscle-up')
,('06-muscle-up-exercises',16,'Assisted One-Arm Muscle-up')
,('06-muscle-up-exercises',17,'Full One-Arm Muscle-up')
,('06-muscle-up-exercises',18,'Muscle-up Top Support')
,('07-planche-progressions',1,'Planche Lean')
,('07-planche-progressions',2,'Wide Planche Lean')
,('07-planche-progressions',3,'Frog Stand')
,('07-planche-progressions',4,'Straight-Arm Frog Stand')
,('07-planche-progressions',5,'Crow Stand')
,('07-planche-progressions',6,'Tuck Planche')
,('07-planche-progressions',7,'Advanced Tuck Planche')
,('07-planche-progressions',8,'Half-Lay Planche')
,('07-planche-progressions',9,'One-Leg Planche')
,('07-planche-progressions',10,'Straddle Planche')
,('07-planche-progressions',11,'Full Planche')
,('07-planche-progressions',12,'Band-Assisted Planche')
,('07-planche-progressions',13,'Pseudo-Planche Push-up')
,('07-planche-progressions',14,'Tuck Planche Push-up')
,('07-planche-progressions',15,'Advanced Tuck Planche Push-up')
,('07-planche-progressions',16,'Straddle Planche Push-up')
,('07-planche-progressions',17,'Full Planche Push-up')
,('07-planche-progressions',18,'Planche Lean Push-up')
,('07-planche-progressions',19,'Planche Raise')
,('07-planche-progressions',20,'Planche to Maltese Lean')
,('07-planche-progressions',21,'Maltese Progression')
,('07-planche-progressions',22,'Tuck Maltese')
,('07-planche-progressions',23,'Full Maltese')
,('08-front-lever-progressions',1,'Tuck Front Lever')
,('08-front-lever-progressions',2,'Advanced Tuck Front Lever')
,('08-front-lever-progressions',3,'Half-Lay Front Lever')
,('08-front-lever-progressions',4,'One-Leg Front Lever')
,('08-front-lever-progressions',5,'Straddle Front Lever')
,('08-front-lever-progressions',6,'Full Front Lever')
,('08-front-lever-progressions',7,'One-Arm Tuck Front Lever')
,('08-front-lever-progressions',8,'One-Arm Advanced Tuck Front Lever')
,('08-front-lever-progressions',9,'One-Arm Straddle Front Lever')
,('08-front-lever-progressions',10,'One-Arm Full Front Lever')
,('08-front-lever-progressions',11,'Tuck Front Lever Raise')
,('08-front-lever-progressions',12,'Front Lever Raise')
,('08-front-lever-progressions',13,'Band-Assisted Front Lever Raise')
,('08-front-lever-progressions',14,'Front Lever Negative')
,('08-front-lever-progressions',15,'Front Lever Pull')
,('08-front-lever-progressions',16,'Tuck Front Lever Row')
,('08-front-lever-progressions',17,'Advanced Tuck Front Lever Row')
,('08-front-lever-progressions',18,'Front Lever Scapular Pull')
,('08-front-lever-progressions',19,'Pseudo Front Lever Row')
,('09-back-lever-progressions',1,'German Hang Preparation')
,('09-back-lever-progressions',2,'German Hang')
,('09-back-lever-progressions',3,'Skin the Cat')
,('09-back-lever-progressions',4,'Tuck Back Lever')
,('09-back-lever-progressions',5,'Advanced Tuck Back Lever')
,('09-back-lever-progressions',6,'Half-Lay Back Lever')
,('09-back-lever-progressions',7,'One-Leg Back Lever')
,('09-back-lever-progressions',8,'One-Arm Tuck Back Lever')
,('09-back-lever-progressions',9,'Straddle Back Lever')
,('09-back-lever-progressions',10,'Full Back Lever')
,('09-back-lever-progressions',11,'One-Arm Straddle Back Lever')
,('09-back-lever-progressions',12,'One-Arm Full Back Lever')
,('09-back-lever-progressions',13,'Back Lever Negative')
,('09-back-lever-progressions',14,'Back Lever Pull')
,('09-back-lever-progressions',15,'Back Lever Weight Shift')
,('10-handstand-progressions',1,'Wall Handstand')
,('10-handstand-progressions',2,'Chest-to-Wall Handstand')
,('10-handstand-progressions',3,'Back-to-Wall Handstand')
,('10-handstand-progressions',4,'Wall Handstand Shoulder Shrugs')
,('10-handstand-progressions',5,'Handstand Heel Pulls')
,('10-handstand-progressions',6,'Handstand Toe Pulls')
,('10-handstand-progressions',7,'Handstand Kick-ups')
,('10-handstand-progressions',8,'Freestanding Handstand')
,('10-handstand-progressions',9,'Freestanding Balance')
,('10-handstand-progressions',10,'Handstand Weight Shifts')
,('10-handstand-progressions',11,'Wall Shoulder Taps')
,('10-handstand-progressions',12,'Handstand Shoulder Taps')
,('10-handstand-progressions',13,'Handstand Walking')
,('10-handstand-progressions',14,'Straddle Handstand')
,('10-handstand-progressions',15,'Handstand Turns')
,('10-handstand-progressions',16,'Handstand Bail')
,('10-handstand-progressions',17,'Wall-Assisted Handstand Push-up')
,('10-handstand-progressions',18,'Chest-to-Wall Handstand Push-up')
,('10-handstand-progressions',19,'Back-to-Wall Handstand Push-up')
,('10-handstand-progressions',20,'Freestanding Handstand Push-up')
,('10-handstand-progressions',21,'Explosive Wall Handstand Push-up')
,('10-handstand-progressions',22,'Handstand Clap Push-up')
,('10-handstand-progressions',23,'Fingertip One-Arm Handstand')
,('10-handstand-progressions',24,'One-Arm Handstand')
,('11-human-flag-progressions',1,'Side Plank')
,('11-human-flag-progressions',2,'Side Hang')
,('11-human-flag-progressions',3,'Vertical Pole Grip')
,('11-human-flag-progressions',4,'Tuck Human Flag')
,('11-human-flag-progressions',5,'Tuck Human Flag Raise')
,('11-human-flag-progressions',6,'One-Leg Human Flag')
,('11-human-flag-progressions',7,'Straddle Human Flag')
,('11-human-flag-progressions',8,'Full Human Flag')
,('11-human-flag-progressions',9,'Human Flag Negative')
,('11-human-flag-progressions',10,'Human Flag Pull')
,('11-human-flag-progressions',11,'Human Flag Hold')
,('11-human-flag-progressions',12,'Vertical Flag')
,('12-l-sit-v-sit-and-compression',1,'Parallel Bar Support Hold')
,('12-l-sit-v-sit-and-compression',2,'Tuck L-Sit')
,('12-l-sit-v-sit-and-compression',3,'One-Leg L-Sit')
,('12-l-sit-v-sit-and-compression',4,'Full L-Sit')
,('12-l-sit-v-sit-and-compression',5,'Floor L-Sit')
,('12-l-sit-v-sit-and-compression',6,'Parallel Bar L-Sit')
,('12-l-sit-v-sit-and-compression',7,'Ring L-Sit')
,('12-l-sit-v-sit-and-compression',8,'L-Sit on Parallettes')
,('12-l-sit-v-sit-and-compression',9,'Advanced L-Sit')
,('12-l-sit-v-sit-and-compression',10,'L-Sit Pull-up')
,('12-l-sit-v-sit-and-compression',11,'V-Sit')
,('12-l-sit-v-sit-and-compression',12,'V-Sit Progression')
,('12-l-sit-v-sit-and-compression',13,'Seated Leg Lift')
,('12-l-sit-v-sit-and-compression',14,'Compression Pike Lift')
,('12-l-sit-v-sit-and-compression',15,'Straddle Compression')
,('12-l-sit-v-sit-and-compression',16,'Manna Progression')
,('12-l-sit-v-sit-and-compression',17,'Back Support Hold')
,('13-core-exercises',1,'Hollow Body Hold')
,('13-core-exercises',2,'Hollow Body Rock')
,('13-core-exercises',3,'Arch Body Hold')
,('13-core-exercises',4,'Plank')
,('13-core-exercises',5,'Forearm Plank')
,('13-core-exercises',6,'Side Plank')
,('13-core-exercises',7,'Reverse Plank')
,('13-core-exercises',8,'Reverse Crunch')
,('13-core-exercises',9,'Crunch')
,('13-core-exercises',10,'Sit-up')
,('13-core-exercises',11,'V-Up')
,('13-core-exercises',12,'Dead Bug')
,('13-core-exercises',13,'Lying Leg Raise')
,('13-core-exercises',14,'Hanging Knee Raise')
,('13-core-exercises',15,'Hanging Leg Raise')
,('13-core-exercises',16,'Toes-to-Bar')
,('13-core-exercises',17,'Hanging Windshield Wiper')
,('13-core-exercises',18,'Lying Windshield Wiper')
,('13-core-exercises',19,'Dragon Flag')
,('13-core-exercises',20,'Tuck Dragon Flag')
,('13-core-exercises',21,'Negative Dragon Flag')
,('13-core-exercises',22,'Full Dragon Flag')
,('13-core-exercises',23,'Candlestick Hold')
,('13-core-exercises',24,'Flutter Kicks')
,('13-core-exercises',25,'Bicycle Crunch')
,('13-core-exercises',26,'Mountain Climber')
,('13-core-exercises',27,'Hanging Knee Raise Combination')
,('13-core-exercises',28,'Elbow Lever')
,('14-leg-exercises',1,'Bodyweight Squat')
,('14-leg-exercises',2,'Deep Squat')
,('14-leg-exercises',3,'Jump Squat')
,('14-leg-exercises',4,'Assisted Squat')
,('14-leg-exercises',5,'Bulgarian Split Squat')
,('14-leg-exercises',6,'Forward Lunge')
,('14-leg-exercises',7,'Reverse Lunge')
,('14-leg-exercises',8,'Walking Lunge')
,('14-leg-exercises',9,'Jumping Lunge')
,('14-leg-exercises',10,'Pistol Squat')
,('14-leg-exercises',11,'Assisted Pistol Squat')
,('14-leg-exercises',12,'Box Pistol Squat')
,('14-leg-exercises',13,'Shrimp Squat')
,('14-leg-exercises',14,'Assisted Shrimp Squat')
,('14-leg-exercises',15,'Full Shrimp Squat')
,('14-leg-exercises',16,'Cossack Squat')
,('14-leg-exercises',17,'Sissy Squat')
,('14-leg-exercises',18,'Assisted Sissy Squat')
,('14-leg-exercises',19,'Nordic Curl')
,('14-leg-exercises',20,'Negative Nordic Curl')
,('14-leg-exercises',21,'Glute Bridge')
,('14-leg-exercises',22,'Single-Leg Glute Bridge')
,('14-leg-exercises',23,'Hip Thrust')
,('14-leg-exercises',24,'Single-Leg Deadlift')
,('14-leg-exercises',25,'Good Morning')
,('14-leg-exercises',26,'Hamstring Walkout')
,('14-leg-exercises',27,'Reverse Nordic Hold')
,('14-leg-exercises',28,'Reverse Nordic Curl')
,('14-leg-exercises',29,'Calf Raise')
,('14-leg-exercises',30,'Single-Leg Calf Raise')
,('14-leg-exercises',31,'Wall Sit')
,('14-leg-exercises',32,'Step-up')
,('14-leg-exercises',33,'Box Jump')
,('14-leg-exercises',34,'High Knees')
,('15-freestyle-and-dynamic-movements',1,'Bar Swing')
,('15-freestyle-and-dynamic-movements',2,'Controlled Bar Transition')
,('15-freestyle-and-dynamic-movements',3,'Bar Grip Change')
,('15-freestyle-and-dynamic-movements',4,'Bar Movement Combination')
,('15-freestyle-and-dynamic-movements',5,'Ring Transition')
,('15-freestyle-and-dynamic-movements',6,'Ring Support Transition')
,('15-freestyle-and-dynamic-movements',7,'Ring Swing')
,('15-freestyle-and-dynamic-movements',8,'Dynamic Ring Movement')
,('15-freestyle-and-dynamic-movements',9,'Freestyle Bar Movement')
,('15-freestyle-and-dynamic-movements',10,'Freestyle Ring Movement')
,('15-freestyle-and-dynamic-movements',11,'Controlled Dismount')
,('15-freestyle-and-dynamic-movements',12,'Calisthenics Performance Pose')
,('15-freestyle-and-dynamic-movements',13,'Freestyle Routine')
,('15-freestyle-and-dynamic-movements',14,'360 Push-up')
,('15-freestyle-and-dynamic-movements',15,'Full-Body Jump Push-up')
,('15-freestyle-and-dynamic-movements',16,'Planche 360')
,('15-freestyle-and-dynamic-movements',17,'Hefesto Progression')
,('15-freestyle-and-dynamic-movements',18,'Negative Hefesto')
,('15-freestyle-and-dynamic-movements',19,'Full Hefesto')
,('15-freestyle-and-dynamic-movements',20,'Victorian Lean')
,('15-freestyle-and-dynamic-movements',21,'Tuck Victorian')
,('15-freestyle-and-dynamic-movements',22,'Full Victorian')
,('15-freestyle-and-dynamic-movements',23,'Maltese-to-Planche Transition')
,('16-cardio-and-endurance',1,'Easy Running')
,('16-cardio-and-endurance',2,'Distance Running')
,('16-cardio-and-endurance',3,'Outdoor Running')
,('16-cardio-and-endurance',4,'Track Running')
,('16-cardio-and-endurance',5,'Sprinting')
,('16-cardio-and-endurance',6,'Running Intervals')
,('16-cardio-and-endurance',7,'Warm-up Jog')
,('16-cardio-and-endurance',8,'Cooldown Walking')
,('16-cardio-and-endurance',9,'Jump Rope Skipping')
,('16-cardio-and-endurance',10,'Basic Skipping')
,('16-cardio-and-endurance',11,'High-Knee Skipping')
,('16-cardio-and-endurance',12,'Double Under Skipping')
,('16-cardio-and-endurance',13,'Jump Rope Endurance')
,('16-cardio-and-endurance',14,'Recovery Walking')
,('17-warm-up-and-mobility',1,'Wrist Circles')
,('17-warm-up-and-mobility',2,'Wrist Flexor Stretch')
,('17-warm-up-and-mobility',3,'Wrist Extensor Stretch')
,('17-warm-up-and-mobility',4,'Wrist Warm-up')
,('17-warm-up-and-mobility',5,'Palm Pulses')
,('17-warm-up-and-mobility',6,'Shoulder Circles')
,('17-warm-up-and-mobility',7,'Arm Circles')
,('17-warm-up-and-mobility',8,'Shoulder Dislocates')
,('17-warm-up-and-mobility',9,'Scapular Push-up')
,('17-warm-up-and-mobility',10,'Scapular Pull-up')
,('17-warm-up-and-mobility',11,'Active Hang')
,('17-warm-up-and-mobility',12,'Passive Hang')
,('17-warm-up-and-mobility',13,'Shoulder Mobility')
,('17-warm-up-and-mobility',14,'Thoracic Extension Mobility')
,('17-warm-up-and-mobility',15,'Cat-Cow')
,('17-warm-up-and-mobility',16,'Lat Stretch')
,('17-warm-up-and-mobility',17,'Chest Stretch')
,('17-warm-up-and-mobility',18,'Hip Flexor Stretch')
,('17-warm-up-and-mobility',19,'Couch Stretch')
,('17-warm-up-and-mobility',20,'Hamstring Stretch')
,('17-warm-up-and-mobility',21,'Pancake Stretch')
,('17-warm-up-and-mobility',22,'Straddle Stretch')
,('17-warm-up-and-mobility',23,'Pike Stretch')
,('17-warm-up-and-mobility',24,'Ankle Mobility')
,('17-warm-up-and-mobility',25,'Deep Squat Hold')
,('17-warm-up-and-mobility',26,'Lunge with Rotation')
,('17-warm-up-and-mobility',27,'Child''s Pose')
,('17-warm-up-and-mobility',28,'Gentle Recovery Stretch')
,('17-warm-up-and-mobility',29,'Foam Rolling')
,('17-warm-up-and-mobility',30,'Mobility Flow')
,('18-recovery',1,'Gentle Recovery Stretching')
,('18-recovery',2,'Relaxed Walking')
,('18-recovery',3,'Cooldown Walking')
,('18-recovery',4,'Foam Rolling')
,('18-recovery',5,'Breathing Exercises')
,('18-recovery',6,'Rest and Recovery')
,('19-main-skills-lab',1,'Planche')
,('19-main-skills-lab',2,'Front Lever')
,('19-main-skills-lab',3,'Back Lever')
,('19-main-skills-lab',4,'Handstand')
,('19-main-skills-lab',5,'Muscle-up')
,('19-main-skills-lab',6,'Human Flag')
,('19-main-skills-lab',7,'L-Sit')
,('19-main-skills-lab',8,'One-Arm Pull-up');

with primary_rows as (
  select distinct on(lower(trim(s.name))) s.name,s.category_id,c.name category
  from exercise_library_source s join public.exercise_category_catalog c on c.id=s.category_id
  order by lower(trim(s.name)),s.category_id,s.sort_index
)
insert into public.exercise_catalog(id,name,metric,default_sets,default_reps,default_hold,rest_seconds,notes,sort)
select 'lib-'||substr(md5(lower(trim(p.name))),1,12),p.name,
  case when p.category_id like '16-%' or p.category_id like '17-%' or p.category_id like '18-%' then 'duration'
       when lower(p.name) ~ '(hold|hang|stand|lean|plank|flag|lever|support|pose|balance)' then 'hold' else 'reps' end,
  case when p.category_id like '16-%' or p.category_id like '17-%' or p.category_id like '18-%' then 1 else 3 end,
  case when p.category_id like '16-%' or p.category_id like '17-%' or p.category_id like '18-%' or lower(p.name) ~ '(hold|hang|stand|lean|plank|flag|lever|support|pose|balance)' then null else '6-10' end,
  case when lower(p.name) ~ '(hold|hang|stand|lean|plank|flag|lever|support|pose|balance)' then '10-20'
       when p.category_id like '16-%' or p.category_id like '17-%' or p.category_id like '18-%' then '300-600' else null end,
  case when p.category_id like '16-%' or p.category_id like '17-%' or p.category_id like '18-%' then 0 else 90 end,
  'Library default; adjust to your ability and available equipment.',1000
from primary_rows p where not exists(select 1 from public.exercise_catalog e where lower(trim(e.name))=lower(trim(p.name)))
on conflict(id) do nothing;

with primary_rows as (
  select distinct on(lower(trim(s.name))) s.name,s.category_id,c.name category
  from exercise_library_source s join public.exercise_category_catalog c on c.id=s.category_id
  order by lower(trim(s.name)),s.category_id,s.sort_index
)
update public.exercise_catalog e set
  category=p.category,
  difficulty=case
    when lower(e.name) ~ '(one-arm|one arm|full planche|full front lever|full back lever|full maltese|full victorian|full hefesto|fingertip|impossible)' then 'Elite'
    when lower(e.name) ~ '(advanced|straddle|archer|typewriter|explosive|freestanding|weighted|full dragon flag|handstand walking|one-leg)' then 'Advanced'
    when lower(e.name) ~ '(assisted|incline|knee|negative|tuck|wall|preparation|jumping)' then 'Beginner' else 'Intermediate' end,
  equipment=case
    when lower(e.name) like '%ring%' then array['Gymnastics rings']::text[]
    when lower(e.name) like '%parallette%' or lower(e.name) like '%parallel bar%' then array['Parallel bars']::text[]
    when lower(e.name) like '%pull-up%' or lower(e.name) like '%pull up%' or lower(e.name) like '%hang%' or lower(e.name) like '%bar%' then array['Pull-up bar']::text[]
    when lower(e.name) like '%pole%' or lower(e.name) like '%flag%' then array['Vertical pole']::text[]
    when lower(e.name) like '%skipping%' or lower(e.name) like '%jump rope%' or lower(e.name) like '%double under%' then array['Jump rope']::text[] else '{}'::text[] end,
  primary_muscles=case
    when p.category_id like '01-%' or p.category_id like '02-%' or p.category_id like '03-%' then array['Chest','Triceps','Shoulders']::text[]
    when p.category_id like '04-%' or p.category_id like '05-%' or p.category_id like '06-%' then array['Back','Biceps','Forearms']::text[]
    when p.category_id like '07-%' then array['Shoulders','Chest','Core']::text[]
    when p.category_id like '08-%' or p.category_id like '09-%' then array['Back','Core','Shoulders']::text[]
    when p.category_id like '10-%' then array['Shoulders','Core','Wrists']::text[]
    when p.category_id like '11-%' then array['Obliques','Shoulders','Back']::text[]
    when p.category_id like '12-%' or p.category_id like '13-%' then array['Core','Hip flexors','Shoulders']::text[]
    when p.category_id like '14-%' then array['Quadriceps','Glutes','Hamstrings']::text[]
    when p.category_id like '16-%' then array['Cardiovascular system','Legs']::text[] else array['Shoulders','Hips','Core']::text[] end,
  secondary_muscles=case when p.category_id like '14-%' then array['Core','Calves']::text[] else array['Core','Forearms']::text[] end,
  movement_pattern=case
    when p.category_id like '01-%' or p.category_id like '02-%' or p.category_id like '03-%' or p.category_id like '07-%' or p.category_id like '10-%' then 'push'
    when p.category_id like '04-%' or p.category_id like '05-%' or p.category_id like '06-%' or p.category_id like '08-%' or p.category_id like '09-%' then 'pull'
    when p.category_id like '11-%' then 'lateral_core' when p.category_id like '12-%' or p.category_id like '13-%' then 'core'
    when p.category_id like '14-%' then 'squat_hinge_jump' when p.category_id like '15-%' then 'dynamic_skill'
    when p.category_id like '16-%' then 'locomotion' when p.category_id like '17-%' then 'mobility'
    when p.category_id like '18-%' then 'recovery' else 'skill' end,
  exercise_type=case when p.category_id like '16-%' then 'cardio' when p.category_id like '17-%' or p.category_id like '18-%' then 'mobility'
    when lower(e.name) ~ '(hold|hang|stand|lean|plank|flag|lever|support|pose|balance)' then 'isometric'
    when p.category_id='19-main-skills-lab' then 'skill' else 'repetition' end,
  instructions=case when p.category_id like '16-%' then 'Use an effort and duration suited to your current conditioning; build gradually.'
    when p.category_id like '17-%' or p.category_id like '18-%' then 'Move gently through a comfortable range and do not force end positions.'
    when p.category_id like '14-%' then 'Move with control, keep the foot stable, and use a comfortable range.'
    else 'Use a variation you can control and keep each repetition or hold steady.' end,
  technique_cues=case when p.category_id like '16-%' then array['Start at a manageable pace','Increase volume gradually']::text[]
    when p.category_id like '17-%' or p.category_id like '18-%' then array['Breathe steadily','Stay in a pain-free range']::text[]
    when p.category_id like '04-%' or p.category_id like '05-%' or p.category_id like '06-%' or p.category_id like '08-%' or p.category_id like '09-%' then array['Control the shoulder blades','Avoid swinging','Scale as needed']::text[]
    else array['Brace and stay controlled','Scale the variation to your ability','Stop if pain occurs']::text[] end,
  safety_notes='Scale to a variation you can control. Stop for sharp pain, numbness, or unusual discomfort.'
from primary_rows p where lower(trim(e.name))=lower(trim(p.name));

-- Every imported exercise receives a numbered, variation-aware form guide and
-- common mistakes. The names are supplied by the source list; the step copy is
-- intentionally conservative and teaches a scalable version first.
with primary_rows as (
  select distinct on(lower(trim(s.name))) s.name,s.category_id
  from exercise_library_source s order by lower(trim(s.name)),s.category_id,s.sort_index
)
update public.exercise_catalog e set
  instruction_steps=case
    when lower(e.name) like '%support hold%' and (lower(e.name) like '%rto%' or lower(e.name) like '%turned-out%' or lower(e.name) like '%turn-out%') then array[
      'Mount safely: Grip the rings or bars and use foot support to enter the straight-arm support if needed.',
      'Stabilize first: Keep rings close to your hips and shoulders pushed down before turning them out.',
      'Rotate gently: Turn the rings outward only as far as you can keep elbows straight and shoulders comfortable.',
      'Hold and exit: Keep ribs stacked, breathe steadily, and step down before the rings or shoulders lose control.'
    ]::text[]
    when lower(e.name) like '%ring dip%' then array[
      'Start in support: Begin only from a stable ring support with straight elbows, controlled shoulders, and rings close to your sides.',
      'Lower with control: Brace your trunk, bend your elbows slowly, and keep the rings close while lowering to a comfortable depth.',
      'Press back up: Press the rings down until you return to stable support; do not kick or swing to finish.',
      'Scale first: If you cannot hold the top position steady, practice ring support holds or assisted/parallel-bar dips before ring dips.'
    ]::text[]
    when lower(e.name)='side plank' then array[
      'Set your base: Lie on one side and place your forearm under your shoulder; stack or stagger your feet for balance.',
      'Brace: Tighten your abdomen and glutes while keeping your neck in line with your body.',
      'Lift: Press the forearm into the floor and raise your hips until shoulders, hips, and ankles form a straight line.',
      'Hold and switch: Keep hips lifted without rolling forward, then lower gently and repeat on the other side.',
      'Scale: Bend your knees and support yourself from the knees if the full side plank is not steady.'
    ]::text[]
    when lower(e.name) like '%ring support hold%' then array[
      'Grip the rings: Stand between the rings, take a firm neutral grip, and use a box or light foot support to mount if needed.',
      'Press to support: Press the rings down beside your hips until your elbows are straight; keep the rings close to your sides.',
      'Brace and hold: Push your shoulders down, keep ribs stacked over hips, and hold the rings still without swinging.',
      'Exit safely: Start with a short hold, then step down before releasing. Build a steady support hold before ring dips.'
    ]::text[]
    when p.category_id like '01-%' and lower(e.name) like '%pike push-up%' then array[
      'Set your base: Place hands about shoulder width apart and lift hips into an inverted V with feet planted.',
      'Brace: Tighten your trunk and keep your neck in line with your spine.',
      'Lower: Bend elbows so your head travels toward the floor just in front of your hands.',
      'Press: Push the floor away to return to the inverted V without letting your lower back sag.',
      'Scale: Elevate hands or shorten the range if you cannot control the descent.'
    ]::text[]
    when p.category_id like '01-%' and lower(e.name) ~ '(one-arm|archer)' then array[
      'Set your base: Widen your feet and brace your body in a straight line.',
      'Load one side: Shift your chest over the working hand; keep the other arm extended or lightly assisting as the variation allows.',
      'Lower: Bend the working elbow slowly through a comfortable range without twisting your hips.',
      'Press: Push the floor away and return to the start while keeping your trunk square.',
      'Scale: Use an archer, incline, or wider-foot version before a full one-arm repetition.'
    ]::text[]
    when p.category_id like '01-%' and lower(e.name) ~ '(explosive|plyometric|clap|aztec|180-degree)' then array[
      'Prepare: Set a firm push-up plank and make sure there is clear space around you.',
      'Load: Lower under control while keeping your trunk and legs aligned.',
      'Drive: Push forcefully through both hands to leave the floor and perform only the clap/turn your level allows.',
      'Land: Catch yourself softly with elbows slightly bent and hands under control.',
      'Reset: Pause between repetitions; use standard push-ups if you cannot land quietly and stay aligned.'
    ]::text[]
    when p.category_id like '01-%' and lower(e.name) like '%scapular push-up%' then array[
      'Set up in a high plank with hands under shoulders and elbows straight.',
      'Keep your arms straight and let your chest sink slightly as the shoulder blades come together.',
      'Push the floor away and spread the shoulder blades without rounding your whole back.',
      'Move through a small, smooth range; keep hips still and breathe normally.'
    ]::text[]
    when p.category_id like '01-%' then array[
      'Set your hand position: Place palms flat slightly wider than shoulder width, fingers spread, and shoulders over wrists.',
      'Get into a plank: Step feet back onto toes and align head, hips, and heels; use the incline/knee position named by the variation.',
      'Brace: Tighten core and glutes, keep neck neutral, and prevent hips from sagging or piking.',
      'Lower with control: Bend elbows at a comfortable 30â€“45 degree angle and lower chest toward the floor.',
      'Press and breathe: Push the floor away to return to the start; inhale down and exhale as you press.'
    ]::text[]
    when p.category_id like '02-%' and lower(e.name) like '%support hold%' then array[
      'Mount with control: Grip the rings and step or lightly jump to a straight-arm support; use foot assistance if needed.',
      'Set the rings: Keep them close to your hips; for a turned-out hold rotate only as far as your shoulders can control.',
      'Hold tall: Press shoulders down, lock elbows comfortably, brace your trunk, and keep the rings from drifting.',
      'Step down safely and shorten the hold before form starts to shake.'
    ]::text[]
    when p.category_id like '02-%' and lower(e.name) like '%turned-out push-up%' then array[
      'Set rings low and stable, grip firmly, and begin in a straight-body push-up plank.',
      'Keep shoulders over wrists and gently rotate rings outward only as far as wrists and shoulders remain comfortable.',
      'Brace your trunk, lower chest between the rings with elbows at a comfortable angle, and keep rings from drifting.',
      'Press back to plank and return the rings to neutral if you cannot stabilize the turned-out position.'
    ]::text[]
    when p.category_id like '02-%' and lower(e.name) ~ '(triceps extension|chest fly)' then array[
      'Anchor the rings securely and lean forward with a braced, straight body.',
      'Keep shoulders controlled and elbows softly bent; set the range small enough to stay stable.',
      'For extensions, bend and straighten elbows; for flyes, open and close the arms while keeping the same slight elbow bend.',
      'Return slowly without letting the rings pull your shoulders forward; step closer to make it easier.'
    ]::text[]
    when p.category_id like '02-%' then array[
      'Set rings around lower-chest height and stand or plank with a firm body line.',
      'Stabilize the rings beside your chest; keep wrists neutral and shoulders away from your ears.',
      'Lower your chest between the rings with elbows at a comfortable angle and a range you can control.',
      'Press the rings down and inward enough to return to the start without them swinging.',
      'Raise the rings or reduce depth if you cannot keep them steady.'
    ]::text[]
    when p.category_id like '03-%' and lower(e.name) like '%support hold%' then array[
      'Grip the parallel bars and step or lightly jump into a straight-arm support.',
      'Press shoulders down, keep elbows straight, and hold your body tall with bars beside your hips.',
      'Breathe steadily and keep the bars from moving while you hold.',
      'Step down under control; build this support before adding dips or L-sit holds.'
    ]::text[]
    when p.category_id like '03-%' and lower(e.name) like '%hold%' then array[
      'Grip the bars and mount with assistance if needed; keep wrists and shoulders comfortable.',
      'Brace your trunk and lower or lean only into the position your current variation calls for.',
      'Pause while elbows, shoulders, and torso stay controlled; do not bounce into the bottom.',
      'Press or step out slowly and reduce depth if the hold is unstable.'
    ]::text[]
    when p.category_id like '03-%' then array[
      'Take a secure grip on the bars and begin in stable support with elbows straight.',
      'Brace your abdomen and lower slowly by bending elbows; keep shoulders controlled and use a comfortable depth.',
      'Pause briefly without bouncing, then press the bars down to return to support.',
      'Use assistance or a reduced range if you cannot keep a steady body position.',
      'For weighted dips, add load only after unweighted repetitions are controlled.'
    ]::text[]
    when p.category_id like '04-%' and lower(e.name) like '%row%' then array[
      'Set the bar at a height that lets you hold a straight body line; bend knees or raise the bar to make it easier.',
      'Begin with arms extended and shoulders controlled.',
      'Pull your chest toward the bar by drawing shoulder blades back; keep hips from sagging.',
      'Lower slowly until arms are long again, then repeat without swinging.'
    ]::text[]
    when p.category_id like '04-%' and lower(e.name) like '%one-arm dead hang%' then array[
      'Use a secure bar and grip with one hand; keep the other hand close to the bar or use foot support to assist.',
      'Draw the working shoulder gently down so you do not hang passively on a shrugged joint.',
      'Keep ribs and hips quiet and hold only while grip and shoulder feel secure.',
      'Place feet back on a box before changing hands or releasing; build time gradually.'
    ]::text[]
    when p.category_id like '04-%' and lower(e.name) like '%chin-over-bar hold%' then array[
      'Use a box, band, or jump to reach the top of a pull-up with chin above the bar.',
      'Grip firmly, keep shoulders active, and hold your chin clear without craning your neck.',
      'Breathe steadily for the planned time while keeping legs still.',
      'Step down or lower with control before grip fails; use more assistance to build longer holds.'
    ]::text[]
    when p.category_id like '04-%' and lower(e.name) like '%hang%' then array[
      'Check that the bar is secure and take the grip named by the variation.',
      'Hang with feet clear; for an active hang, gently pull shoulders away from your ears.',
      'Keep breathing and hold only while grip and shoulder position stay comfortable.',
      'Put feet on a box or the floor before releasing; use support to reduce the load.'
    ]::text[]
    when p.category_id like '04-%' and lower(e.name) like '%scapular pull-up%' then array[
      'Take a shoulder-width overhand grip and hang with elbows straight.',
      'Without bending elbows, draw shoulders down and lift your body a small amount.',
      'Pause briefly, then relax back to the starting hang without swinging.',
      'Keep the movement small and smooth; use foot support if the hang is too demanding.'
    ]::text[]
    when p.category_id like '04-%' and lower(e.name) like '%negative%' then array[
      'Use a step or jump to reach the top position; do not jump down into the repetition.',
      'Brace your trunk and begin with chin near or above the bar.',
      'Lower slowly for the planned count while keeping shoulders controlled.',
      'Return feet to the support and reset each repetition; stop if the descent becomes a drop.'
    ]::text[]
    when p.category_id like '04-%' and lower(e.name) like '%false-grip%' then array[
      'Take the grip so the heel of your palm sits over the bar or wrist stays curled over the rings.',
      'Begin from a supported hang or foot-assisted position and keep shoulders gently engaged.',
      'Pull only through the range where the false grip remains secure; avoid twisting the wrist suddenly.',
      'Lower with control and release only after your feet are supported if the grip fatigues.'
    ]::text[]
    when p.category_id like '04-%' and lower(e.name) like '%weighted pull-up%' then array[
      'Secure a small load so it cannot swing and take a grip you can maintain.',
      'Start from a controlled hang, brace your trunk, and draw shoulders down.',
      'Pull smoothly toward the bar without kicking or letting the load swing.',
      'Lower slowly and use a lighter load or bodyweight if the repetition stops being strict.'
    ]::text[]
    when p.category_id like '04-%' and lower(e.name) like '%l-sit pull-up%' then array[
      'Take a secure bar grip and raise legs into a tuck or L position before pulling.',
      'Brace your trunk and keep legs in front without swinging.',
      'Pull your chest toward the bar while maintaining the leg position as much as possible.',
      'Lower slowly, relax the legs only after reaching the hang, and use a tuck if needed.'
    ]::text[]
    when p.category_id like '04-%' then array[
      'Take the grip named by the variation and begin from a controlled hang.',
      'Draw shoulders down, brace your trunk, and keep legs still; use a band or foot support for assisted versions.',
      'Pull toward the bar with elbows moving down and back; aim for the height named by the variation.',
      'Lower slowly to the starting hang without dropping or swinging.',
      'For one-arm versions, use the listed assistance and stop before the shoulder rotates out of control.'
    ]::text[]
    when p.category_id like '05-%' and lower(e.name) like '%row%' then array[
      'Anchor rings securely and lean back with a straight body; bend knees to reduce difficulty.',
      'Start with arms long, palms facing as the variation requires, and shoulders controlled.',
      'Pull chest toward the rings; keep elbows and wrists following the chosen row path.',
      'Lower slowly without letting the rings twist or your hips sag.'
    ]::text[]
    when p.category_id like '05-%' and lower(e.name) like '%hang%' then array[
      'Check the rings and straps, then take the false grip or neutral grip named by the movement.',
      'Keep wrists curled over the rings and shoulders gently engaged; use foot support to unload.',
      'Hold or pull only while the grip stays secure and shoulders remain comfortable.',
      'Step down before releasing the grip; do not drop from a fatigued hang.'
    ]::text[]
    when p.category_id like '05-%' and lower(e.name) like '%curl%' then array[
      'Anchor rings securely and lean back with elbows extended and palms facing as the curl variation requires.',
      'Keep your body straight and elbows lifted in front of your shoulders.',
      'Bend elbows to bring hands toward temples or shoulders without letting hips sag.',
      'Straighten arms slowly; step closer to the anchor to reduce difficulty.'
    ]::text[]
    when p.category_id like '05-%' and lower(e.name) like '%face pull%' then array[
      'Set rings around face height and lean back with a braced, straight body.',
      'Start with arms long and palms facing each other; keep shoulders away from ears.',
      'Pull hands toward either side of your face while elbows travel outward.',
      'Return slowly without arching your lower back or shrugging.'
    ]::text[]
    when p.category_id like '05-%' then array[
      'Secure rings at the correct height and begin from a stable hang or support.',
      'Brace your trunk and keep the rings from twisting before you pull.',
      'Pull your chest toward the rings with the grip and elbow path named by the variation.',
      'Lower to the start slowly; shorten the range or use foot assistance if the rings become unstable.'
    ]::text[]
    when p.category_id like '06-%' then array[
      'Secure the bar or rings and use the grip and assistance specified by this muscle-up variation.',
      'Brace your trunk and pull powerfully toward the upper chest; keep the start controlled.',
      'As your chest reaches the bar or rings, move your shoulders over your hands and turn wrists through the transition.',
      'Press to a steady top support, then reverse the movement under control.',
      'For jumping, banded, or low transitions, reduce assistance gradually; do not kip unless the variation is explicitly kipping.'
    ]::text[]
    when p.category_id like '07-%' and lower(e.name) ~ '(push-up|push up|raise)' then array[
      'Set hands on the floor or parallettes and lean shoulders forward; spread fingers and keep elbows in the position required by the variation.',
      'Brace core and glutes, protract shoulder blades, and keep hips level.',
      'Bend elbows or move through the raise slowly, using only the range you can control.',
      'Press back or return to the lean without losing protraction.',
      'Shorten the lever or use bands/foot support before form collapses.'
    ]::text[]
    when p.category_id like '07-%' then array[
      'Place hands on a stable floor or parallettes and warm wrists and shoulders first.',
      'Lean shoulders forward and push the floor away; choose the tuck, one-leg, straddle, or full body shape named by the exercise.',
      'Brace your trunk, keep elbows straight, and hold only while shoulders stay protracted and hips remain controlled.',
      'Return feet to the floor or release the hold before fatigue causes a collapse.',
      'Use the shorter lever or band assistance if you cannot maintain the position.'
    ]::text[]
    when p.category_id like '08-%' and lower(e.name) ~ '(row|raise|pull|negative)' then array[
      'Grip a secure bar or rings and begin from the tuck or assisted shape named by the exercise.',
      'Brace hollow, depress shoulders, and keep elbows straight for raises/negatives or bend them only for row/pull variations.',
      'Move hips toward shoulder height without swinging or losing body tension.',
      'Reverse slowly to the start; shorten the lever or add band support if control fades.'
    ]::text[]
    when p.category_id like '08-%' then array[
      'Grip a secure bar or rings with straight elbows and start from a still hang.',
      'Brace into a hollow body and pull shoulders down away from your ears.',
      'Raise the tuck, one-leg, straddle, or full position named by the exercise; keep hips level with shoulders.',
      'Hold while body line stays controlled, then lower slowly to the hang.',
      'Shorten the lever or use assistance if your hips drop or you swing.'
    ]::text[]
    when p.category_id like '09-%' and lower(e.name) like '%skin the cat%' then array[
      'Grip rings or a bar securely and begin from a controlled hang with space below you.',
      'Tuck knees and rotate slowly through the shoulders; keep elbows straight and use a range that feels comfortable.',
      'Pause in the German hang only if the shoulders remain pain-free.',
      'Reverse the rotation with control and return to a hang; do not drop through the bottom.'
    ]::text[]
    when p.category_id like '09-%' then array[
      'Use a secure bar or rings and warm shoulders before loading the position.',
      'Begin in the tuck or assisted shape named by the exercise with elbows straight.',
      'Rotate shoulders into the back-lever line slowly; keep the trunk braced and avoid forcing shoulder extension.',
      'Hold only in a comfortable range, then reverse or lower under control.',
      'Shorten the lever or return to German-hang preparation if the position strains your shoulders or biceps.'
    ]::text[]
    when p.category_id like '10-%' and lower(e.name) like '%push-up%' then array[
      'Set hands shoulder width apart beside a wall or use the support named by the variation; clear the landing area.',
      'Stack shoulders over wrists and brace your trunk before lowering.',
      'Bend elbows and lower your head between your hands under control.',
      'Press evenly through both hands to return to the handstand line.',
      'Use pike push-ups or a reduced range if you cannot control the descent.'
    ]::text[]
    when p.category_id like '10-%' and lower(e.name) ~ '(kick-up|walking|turn|bail|weight shift|heel pull|toe pull|tap)' then array[
      'Warm wrists and shoulders, clear the space, and choose a safe wall or open area for this drill.',
      'Enter the position slowly using the kick-up, wall contact, or starting stance named by the exercise.',
      'Keep arms straight, shoulders pushed tall, and ribs drawn in; shift weight only as far as you can control.',
      'For walking or turns, move one hand/shoulder at a time and pause between steps.',
      'Exit with a practiced step-down or cartwheel bail before fatigue affects control.'
    ]::text[]
    when p.category_id like '10-%' then array[
      'Warm wrists and shoulders, then use a clear wall area and a safe entry for the handstand variation.',
      'Place hands shoulder width apart, lock arms comfortably, and push shoulders tall.',
      'Stack shoulders over hands and keep ribs in, glutes lightly tight, and legs together or in the named shape.',
      'Use small fingertip pressure changes to balance; keep wall support if this is a wall variation.',
      'Exit with a practiced step-down or cartwheel bail before fatigue.'
    ]::text[]
    when p.category_id like '11-%' then array[
      'Use a fixed pole or vertical bars and confirm the grip points are secure before loading them.',
      'Grip high with the pulling hand and low with the pushing hand; brace your side body.',
      'Begin with a vertical or tucked shape, pushing and pulling against the pole without twisting.',
      'Extend only to the tuck, one-leg, straddle, or full position named by the exercise.',
      'Lower under control. Return to side-plank or vertical-grip practice if the hold is unstable.'
    ]::text[]
    when p.category_id like '12-%' then array[
      'Set up on the floor, bars, or parallettes named by the exercise; check that the support is stable.',
      'Press shoulders down and brace your trunk before lifting your legs.',
      'Raise into the tuck, one-leg, L-sit, V-sit, or compression shape named by the exercise.',
      'Keep knees and toes in the intended position; breathe without leaning back or shrugging.',
      'Lower slowly and use a shorter lever or foot support if you lose shoulder depression.'
    ]::text[]
    when p.category_id like '13-%' and lower(e.name) like '%dragon flag%' then array[
      'Lie on a secure bench or floor and grip a stable anchor behind your head.',
      'Brace your trunk, lift hips, and set the tuck, negative, or straight-body shape named by the variation.',
      'Lower your body as one controlled unit; stop before your lower back arches.',
      'Return to the top without kicking, or reset from the floor between negatives.',
      'Shorten the lever if you cannot keep a rigid body line.'
    ]::text[]
    when p.category_id like '13-%' and lower(e.name) ~ '(hanging|toes-to-bar|windshield)' then array[
      'Take a secure bar grip and begin from a still hang with shoulders controlled.',
      'Brace your trunk and raise knees or legs using the range named by the exercise; avoid swinging.',
      'For rotational variations, turn through a small controlled range while keeping grip secure.',
      'Lower slowly to the hang and reset before the next repetition.',
      'Use bent knees or a smaller range if momentum takes over.'
    ]::text[]
    when p.category_id like '13-%' and lower(e.name) like '%plank%' then array[
      'Set forearms or hands under shoulders; place feet or knees as the variation allows.',
      'Make a straight line from head through hips to heels and brace abdomen and glutes.',
      'For side/reverse planks, stack or align shoulders and hips without twisting.',
      'Breathe steadily and end the hold when hips sag, rise, or rotate.',
      'Shorten the hold or use knees if you cannot keep alignment.'
    ]::text[]
    when p.category_id like '13-%' and lower(e.name) like '%hollow%' then array[
      'Lie on your back and gently press your lower back toward the floor.',
      'Lift shoulders and legs only as high as you can keep the lower back down.',
      'Hold the hollow shape or rock in a small range without letting ribs flare.',
      'Breathe steadily; bend knees or raise legs to make the position easier.'
    ]::text[]
    when p.category_id like '13-%' and lower(e.name) like '%elbow lever%' then array[
      'Practice over a mat and place hands on the floor with fingers spread.',
      'Bend elbows and place them gently against the lower abdomen or hips as the balance point.',
      'Lean forward gradually, lift one foot and then the other, and keep gaze slightly ahead.',
      'Hold only while wrists and shoulders feel comfortable; set feet down before balance fails.'
    ]::text[]
    when p.category_id like '13-%' and lower(e.name) like '%dead bug%' then array[
      'Lie on your back with arms above shoulders and hips and knees bent to about 90 degrees.',
      'Gently brace and keep your lower back comfortably connected to the floor.',
      'Slowly extend the opposite arm and leg without letting the back arch.',
      'Return to the start and alternate sides, shortening the reach if your back lifts.'
    ]::text[]
    when p.category_id like '13-%' then array[
      'Lie or brace in the starting position named by the exercise and keep your neck relaxed.',
      'Tighten your trunk before moving your arms or legs; keep the pelvis steady.',
      'Lift, curl, rotate, or step through the exercise range slowly without pulling on your neck.',
      'Return to the start with control and breathe out through the effort.',
      'Reduce range or use a simpler variation if your lower back arches or momentum takes over.'
    ]::text[]
    when p.category_id like '14-%' and lower(e.name) ~ '(pistol|shrimp)' then array[
      'Stand near a support or box and balance on the working foot; extend the free leg as the variation requires.',
      'Brace your trunk and sit hips back while the working knee tracks in line with the foot.',
      'Lower only to the depth you can control without the heel lifting or knee collapsing inward.',
      'Press through the whole foot to stand; use a box or hand support for assisted versions.',
      'Use a higher target before attempting a full single-leg squat.'
    ]::text[]
    when p.category_id like '14-%' and lower(e.name) ~ '(nordic)' then array[
      'Kneel on padding and secure your ankles under a fixed support or with a partner.',
      'Brace hips and trunk in a straight line from knees to shoulders.',
      'Lean forward slowly, resisting the fall with your hamstrings; use your hands to catch or assist as needed.',
      'Push lightly from the floor to return if the exercise is a negative version.',
      'Shorten the lowering range before you lose control.'
    ]::text[]
    when p.category_id like '14-%' and lower(e.name) ~ '(lunge|step-up|cossack)' then array[
      'Stand tall with feet stable and enough clear space to step in the direction named by the exercise.',
      'Brace your trunk and step or shift weight while keeping the front foot planted.',
      'Lower under control until both legs reach a comfortable depth; keep the front knee tracking over the foot.',
      'Push through the front foot to return and reset before changing sides.',
      'Use a shorter step or hand support if balance or knee control is lost.'
    ]::text[]
    when p.category_id like '14-%' and lower(e.name) ~ '(bridge|hip thrust)' then array[
      'Lie on your back or rest your upper back on a stable bench as the variation requires; plant feet hip width.',
      'Brace your abdomen and keep ribs down before lifting your hips.',
      'Drive through your feet and squeeze glutes until hips extend without arching your lower back.',
      'Pause briefly, then lower slowly to the start.',
      'Use a two-leg version before adding a single-leg variation or load.'
    ]::text[]
    when p.category_id like '14-%' and lower(e.name) ~ '(jump|high knees)' then array[
      'Stand with feet stable and clear the landing area; bend knees slightly to prepare.',
      'Jump or drive knees with a quick, controlled effort while keeping torso upright.',
      'Land softly through the whole foot with knees slightly bent, or alternate steps with light contacts.',
      'Reset your balance before the next repetition and stop if landings become noisy or unstable.'
    ]::text[]
    when p.category_id like '14-%' and lower(e.name) like '%calf raise%' then array[
      'Stand on level ground or a step and hold a support lightly for balance.',
      'Keep knees straight but soft and press through the ball of the foot to rise onto your toes.',
      'Pause briefly at the top without rolling ankles outward.',
      'Lower slowly below or back to level; use both legs if single-leg balance fails.'
    ]::text[]
    when p.category_id like '14-%' and lower(e.name) like '%wall sit%' then array[
      'Stand with your back against a clear wall and feet about hip width, a step in front of you.',
      'Slide down until knees are comfortably bent and roughly over your ankles.',
      'Press your back lightly into the wall and hold while breathing steadily.',
      'Slide back up before your knees or legs become painful; use a shallower bend to scale.'
    ]::text[]
    when p.category_id like '14-%' and lower(e.name) ~ '(good morning|deadlift|hamstring walkout)' then array[
      'Stand with feet hip width and knees softly bent; brace your trunk.',
      'Push hips back while keeping spine long and weight balanced through the feet.',
      'Lower only until hamstrings feel tension without rounding your back.',
      'Drive hips forward to stand; shorten the range if your back position changes.'
    ]::text[]
    when p.category_id like '14-%' and lower(e.name) ~ '(reverse nordic)' then array[
      'Kneel on padding with knees hip width and hips extended so your body forms a straight line.',
      'Brace abdomen and glutes, then lean backward slowly from the knees.',
      'Use hands or a shorter range to control the descent and return upright.',
      'Do not force the knee range; increase the lean only while it remains comfortable.'
    ]::text[]
    when p.category_id like '14-%' then array[
      'Stand with feet about hip or shoulder width and set your balance before the repetition.',
      'Brace your trunk and lower hips by bending knees and hips while keeping heels grounded.',
      'Keep knees tracking with toes and use the comfortable depth named by the variation.',
      'Press through the feet to return to standing; land softly if the variation is a jump.',
      'Use a box, hand support, or reduced range when needed.'
    ]::text[]
    when p.category_id like '15-%' and lower(e.name) like '%transition%' then array[
      'Check the bar or rings and practice from a low, assisted start before full height.',
      'Move into the transition slowly, keeping grip secure and shoulders close to the apparatus.',
      'Shift chest and shoulders over the hands without dropping suddenly through the turnover.',
      'Finish in a supported position, then reverse or dismount under control.',
      'Do not add speed until each part of the transition is repeatable.'
    ]::text[]
    when p.category_id like '15-%' and lower(e.name) like '%swing%' then array[
      'Grip the apparatus securely and begin with a small, quiet hang or support swing.',
      'Alternate hollow and arch body shapes to create a controlled rhythm; keep shoulders active.',
      'Increase swing amplitude only while grip and timing remain steady.',
      'Reduce the swing and dismount to a clear landing area before releasing.'
    ]::text[]
    when p.category_id like '15-%' and lower(e.name) like '%dismount%' then array[
      'Choose a low, stable starting position and clear the landing area.',
      'Rehearse the exit path slowly and keep hands on the apparatus until ready to release.',
      'Release only when your body is traveling toward the clear landing space.',
      'Land softly with knees bent, regain balance, and lower the difficulty if the landing is uncertain.'
    ]::text[]
    when p.category_id like '15-%' then array[
      'Use a clear space and secure apparatus; warm up wrists, shoulders, and hips first.',
      'Rehearse the entry and each linked movement at low speed before combining them.',
      'Keep grip, body tension, and transition points controlled; do not force a skill you have not practiced separately.',
      'Finish with the planned pose or dismount and hold the landing before moving again.',
      'Reduce the combination to its individual parts if timing or control breaks down.'
    ]::text[]
    when p.category_id like '16-%' and lower(e.name) ~ '(skipping|jump rope|double under)' then array[
      'Set rope length so handles reach around chest or armpit height and stand on a clear, level surface.',
      'Keep elbows near your sides and turn the rope mainly from the wrists.',
      'Use low, relaxed jumps and land softly on the balls of your feet; for double unders, increase wrist speed only when rhythm is steady.',
      'Pause and reset after missed turns; build rounds or time gradually.'
    ]::text[]
    when p.category_id like '16-%' and lower(e.name) like '%running%' or p.category_id like '16-%' and lower(e.name) like '%run%' or p.category_id like '16-%' and lower(e.name) like '%sprinting%' then array[
      'Choose a clear route or track and begin with an easy walk or jog to warm up.',
      'Run with relaxed shoulders, a steady trunk, and short quiet steps at the planned pace.',
      'For intervals or sprints, use the planned work/rest time and walk until breathing is controlled between efforts.',
      'Cool down with an easy walk; add distance or speed gradually rather than increasing both at once.'
    ]::text[]
    when p.category_id like '16-%' then array[
      'Choose a safe route and start with an easy warm-up pace.',
      'Keep effort conversational for recovery and distance work, or follow the set interval for harder sessions.',
      'Maintain relaxed posture and steady steps; stop if you feel unwell or get sharp pain.',
      'Finish with an easy walk and build duration gradually.'
    ]::text[]
    when p.category_id like '17-%' and lower(e.name) like '%wrist%' then array[
      'Rest the forearm on a stable surface or hold the arm comfortably in front of you.',
      'Move the wrist slowly through the circles, flexion, extension, or pulses named by the drill.',
      'Keep fingers relaxed and use a range that feels like gentle motion, not a forced stretch.',
      'Repeat smoothly on both sides and stop for pinching, numbness, or sharp pain.'
    ]::text[]
    when p.category_id like '17-%' and lower(e.name) ~ '(shoulder|arm|scapular|hang)' then array[
      'Stand or hang in a stable position and keep your ribs from flaring.',
      'Move shoulders or shoulder blades through the named circle, reach, shrug, or hang pattern slowly.',
      'Keep elbows straight for scapular drills and use assistance for hanging if needed.',
      'Repeat both sides where applicable and stay within a comfortable shoulder range.'
    ]::text[]
    when p.category_id like '17-%' and lower(e.name) like '%foam rolling%' then array[
      'Place the roller under the muscle area you intend to loosen, avoiding joints and the lower back.',
      'Support body weight with your hands or feet so pressure stays comfortable.',
      'Roll slowly over a short area, pausing gently on tight spots without forcing pain.',
      'Spend a brief, even amount of time on each side and stop if you feel numbness or sharp pain.'
    ]::text[]
    when p.category_id like '17-%' then array[
      'Settle into a stable stance or floor position and breathe normally.',
      'Move the named joint or muscle slowly into a gentle stretch or mobility range.',
      'Pause where you feel mild tension, keeping the stretch pain-free and without bouncing.',
      'Ease back to the start and repeat on the other side when applicable.'
    ]::text[]
    when p.category_id like '18-%' and lower(e.name) like '%walking%' then array[
      'Choose a safe, level route and begin at a relaxed pace.',
      'Let your arms move naturally and keep breathing easy.',
      'Walk until your breathing settles without turning recovery into a hard workout.',
      'Slow down and stop if symptoms or discomfort increase.'
    ]::text[]
    when p.category_id like '18-%' and lower(e.name) like '%breathing%' then array[
      'Sit or lie in a comfortable, supported position.',
      'Relax shoulders and jaw, then breathe in gently through the nose if comfortable.',
      'Let each exhale be slow and easy; never force or hold your breath.',
      'Stop and breathe normally if you feel dizzy or uncomfortable.'
    ]::text[]
    when p.category_id like '18-%' then array[
      'Choose a comfortable position and support the body so it can relax.',
      'Move gently through a pain-free range or rest completely for the planned recovery period.',
      'Breathe normally and avoid forcing a stretch or pressing hard on sore areas.',
      'Finish feeling the same or better; stop if discomfort increases.'
    ]::text[]
    when p.category_id like '19-%' and lower(e.name) like '%planche%' then array[
      'Warm wrists and shoulders, then place hands on a stable floor or parallettes.',
      'Lean shoulders forward and push the floor away while keeping elbows straight.',
      'Brace your trunk and hold the tuck or progression you can maintain with level hips.',
      'Return feet to the floor before your shoulders or wrists lose control.'
    ]::text[]
    when p.category_id like '19-%' and lower(e.name) like '%lever%' then array[
      'Grip a secure bar or rings and begin from a controlled hang.',
      'Brace your trunk, set shoulders, and enter the tuck or assisted lever position.',
      'Keep the body line level for a short hold, then lower slowly.',
      'Use a shorter lever or band assistance if hips drop or shoulders lose position.'
    ]::text[]
    when p.category_id like '19-%' and lower(e.name) like '%handstand%' then array[
      'Warm wrists and shoulders and clear a safe practice area.',
      'Use a wall-supported entry and stack shoulders over hands with arms straight.',
      'Brace ribs and glutes, push tall through shoulders, and hold only while balanced.',
      'Exit with a practiced step-down or cartwheel bail before fatigue.'
    ]::text[]
    when p.category_id like '19-%' and lower(e.name) like '%muscle-up%' then array[
      'Use a secure bar or rings and choose a band-assisted or low transition if needed.',
      'Pull toward chest height and keep the body braced.',
      'Turn shoulders and wrists through the transition, then press to top support.',
      'Lower or dismount with control; build high pulls and support strength first.'
    ]::text[]
    when p.category_id like '19-%' and lower(e.name) like '%flag%' then array[
      'Use a fixed vertical pole or bars and confirm your grip points.',
      'Set top-hand pull and bottom-hand push, then brace your side body.',
      'Start tucked or vertical and extend only as far as you can control.',
      'Lower slowly and return to a side-plank or tuck variation if unstable.'
    ]::text[]
    when p.category_id like '19-%' and lower(e.name) like '%l-sit%' then array[
      'Set up on stable bars, parallettes, or the floor and grip or plant hands beside your hips.',
      'Press shoulders down and brace before lifting your feet.',
      'Tuck or extend legs into the hold only as far as you can keep elbows straight and torso upright.',
      'Lower feet slowly; use a tuck variation to build the full L-sit.'
    ]::text[]
    when p.category_id like '19-%' then array[
      'Set up in a clear area and warm the joints used by this skill.',
      'Practice the easiest stable entry or progression for the skill.',
      'Keep the body position controlled for a short hold or single repetition.',
      'Exit safely and advance only after the current position is repeatable.'
    ]::text[]
    else array[
      'Set up: Arrange your body and equipment for this exercise; use a stable support or assistance if needed.',
      'Brace: Tighten the muscles that keep your trunk and joints steady before starting.',
      'Perform: Move through a comfortable range at a speed you can control.',
      'Finish safely: Return to the start under control and stop if form breaks or pain occurs.'
    ]::text[]
  end,
  common_mistakes=case
    when lower(e.name) like '%ring support hold%' or lower(e.name) like '%ring dip%' then array[
      'Letting rings drift away from the body or wobble without control.',
      'Shrugging shoulders, swinging, or bending elbows during a straight-arm support hold.',
      'Attempting ring dips before a stable ring support hold is repeatable.',
      'Forcing depth or continuing through sharp shoulder or elbow pain.'
    ]::text[]
    when p.category_id like '01-%' or p.category_id like '02-%' or p.category_id like '03-%' then array[
      'Letting hips sag or pike instead of keeping the trunk braced.',
      'Flaring elbows straight sideways or shrugging shoulders toward the ears.',
      'Dropping quickly, bouncing, or cutting range short without using a planned easier variation.',
      'Holding your breath through the whole set.'
    ]::text[]
    when p.category_id like '04-%' or p.category_id like '05-%' or p.category_id like '06-%' or p.category_id like '08-%' then array[
      'Kipping or swinging when the variation is meant to be controlled.',
      'Shrugging shoulders or losing grip and shoulder control at the start.',
      'Dropping through the lowering phase instead of controlling it.',
      'Using a lever or transition that is too difficult to repeat safely.'
    ]::text[]
    when p.category_id like '07-%' or p.category_id like '09-%' or p.category_id like '10-%' or p.category_id like '11-%' or p.category_id like '12-%' then array[
      'Attempting a longer lever or freestanding position before the easier shape is steady.',
      'Losing shoulder position, trunk tension, or a controlled exit as fatigue builds.',
      'Forcing wrist, shoulder, or back range to reach the final shape.',
      'Holding your breath instead of using short, controlled practice sets.'
    ]::text[]
    when p.category_id like '13-%' then array[
      'Letting the lower back arch or hips rotate as the arms or legs move.',
      'Pulling on the neck or using momentum to finish repetitions.',
      'Holding the breath until the set ends.',
      'Continuing after trunk position is no longer controlled.'
    ]::text[]
    when p.category_id like '14-%' then array[
      'Letting the foot collapse or knee twist inward while lowering.',
      'Dropping into depth or shifting balance onto the toes without control.',
      'Using a single-leg range you cannot stand up from smoothly.',
      'Landing stiffly on jump variations.'
    ]::text[]
    when p.category_id like '15-%' then array[
      'Combining transitions before each part is practiced on its own.',
      'Releasing grip or attempting a dismount without a clear landing area.',
      'Adding speed or amplitude before timing is consistent.',
      'Continuing when grip, landing, or shoulder control is uncertain.'
    ]::text[]
    when p.category_id like '16-%' then array[
      'Starting too fast and losing relaxed, repeatable form.',
      'Increasing speed, distance, or rope volume too quickly.',
      'Skipping recovery between hard intervals.',
      'Ignoring pain, dizziness, or unusual shortness of breath.'
    ]::text[]
    when p.category_id like '17-%' or p.category_id like '18-%' then array[
      'Forcing a stretch or bouncing into an end position.',
      'Holding your breath or tensing the rest of your body.',
      'Treating sharp pain or tingling as normal stretching sensation.'
    ]::text[]
    else array[
      'Moving faster or through more range than you can control.',
      'Holding your breath and losing trunk position.',
      'Choosing a progression that is too difficult to repeat cleanly.',
      'Ignoring sharp pain, numbness, or unusual discomfort.'
    ]::text[]
  end
from primary_rows p where lower(trim(e.name))=lower(trim(p.name));

insert into public.exercise_catalog_categories(exercise_id,category_id,sort_index)
select e.id,s.category_id,s.sort_index from exercise_library_source s
join public.exercise_catalog e on lower(trim(e.name))=lower(trim(s.name))
on conflict(exercise_id,category_id) do update set sort_index=excluded.sort_index;

-- Structured links to the existing skill catalog; no duplicate skill system.
insert into public.exercise_catalog_skills(exercise_id,skill_id,relationship_type)
select distinct e.id,m.skill_id,m.relationship_type from public.exercise_catalog e
join exercise_library_source s on lower(trim(s.name))=lower(trim(e.name))
cross join lateral (
  select 'planche'::text skill_id,'related_skill'::text relationship_type where s.category_id='07-planche-progressions' or lower(e.name) like '%planche%' or lower(e.name) like '%maltese%' or lower(e.name) like '%victorian%'
  union all select 'frontlever','related_skill' where s.category_id='08-front-lever-progressions' or lower(e.name) like '%front lever%' or (s.category_id in ('04-pull-exercises','05-ring-pull-exercises') and lower(e.name) ~ '(scapular|row|active hang|pull-up)')
  union all select 'backlever','related_skill' where s.category_id='09-back-lever-progressions' or lower(e.name) like '%back lever%' or lower(e.name) in ('skin the cat','german hang preparation','german hang') or lower(e.name) like '%hefesto%'
  union all select 'handstand','related_skill' where s.category_id='10-handstand-progressions' or lower(e.name) like '%handstand%'
  union all select 'hspu','supporting' where lower(e.name) like '%handstand push-up%' or lower(e.name) like '%hspu%' or lower(e.name) like '%pike push-up%'
  union all select 'muscleup','related_skill' where (s.category_id='06-muscle-up-exercises' and lower(e.name) not like '%ring%') or (s.category_id in ('04-pull-exercises','05-ring-pull-exercises') and lower(e.name) ~ '(explosive|chest-to-bar|high pull|false-grip)')
  union all select 'ringmuscleup','related_skill' where (s.category_id='06-muscle-up-exercises' and lower(e.name) like '%ring%') or (s.category_id='05-ring-pull-exercises' and lower(e.name) like '%false-grip%')
  union all select 'humanflag','related_skill' where s.category_id='11-human-flag-progressions' or lower(e.name) like '%human flag%' or lower(e.name) in ('side plank','side hang')
  union all select 'lsit','related_skill' where s.category_id='12-l-sit-v-sit-and-compression' or lower(e.name) like '%l-sit%' or lower(e.name) like '%v-sit%' or lower(e.name) like '%compression%'
  union all select 'onearm','related_skill' where lower(e.name) like '%one-arm pull-up%' or lower(e.name) like '%archer pull-up%' or lower(e.name) like '%typewriter pull-up%'
  union all select 'dragonflag','related_skill' where lower(e.name) like '%dragon flag%' or lower(e.name) like '%hollow body%'
  union all select 'pistol','related_skill' where lower(e.name) like '%pistol squat%' or lower(e.name) like '%shrimp squat%'
) m where exists(select 1 from public.skill_catalog sk where sk.id=m.skill_id)
on conflict(exercise_id,skill_id,relationship_type) do nothing;

-- Category-wide support links connect the full exercise catalog to the skills
-- those movements can build. These links feed usage/history; they never certify
-- a progression rung by themselves.
with category_skill_links(category_id, skill_id) as (
  values
    ('01-push-exercises','planche'),('01-push-exercises','pseudoplanche'),('01-push-exercises','ninety'),('01-push-exercises','hspu'),
    ('02-ring-push-exercises','planche'),('02-ring-push-exercises','pseudoplanche'),('02-ring-push-exercises','ninety'),('02-ring-push-exercises','ringdips'),('02-ring-push-exercises','ringmuscleup'),('02-ring-push-exercises','hspu'),
    ('03-dip-and-bar-push-exercises','ringdips'),('03-dip-and-bar-push-exercises','muscleup'),
    ('04-pull-exercises','frontlever'),('04-pull-exercises','backlever'),('04-pull-exercises','muscleup'),('04-pull-exercises','onearm'),
    ('05-ring-pull-exercises','frontlever'),('05-ring-pull-exercises','backlever'),('05-ring-pull-exercises','muscleup'),('05-ring-pull-exercises','ringmuscleup'),('05-ring-pull-exercises','onearm'),
    ('07-planche-progressions','planche'),('07-planche-progressions','pseudoplanche'),('07-planche-progressions','ninety'),
    ('08-front-lever-progressions','frontlever'),('08-front-lever-progressions','dragonflag'),('08-front-lever-progressions','lsit'),('08-front-lever-progressions','humanflag'),
    ('09-back-lever-progressions','backlever'),('09-back-lever-progressions','frontlever'),('09-back-lever-progressions','dragonflag'),('09-back-lever-progressions','humanflag'),('09-back-lever-progressions','ringmuscleup'),
    ('10-handstand-progressions','handstand'),('10-handstand-progressions','hspu'),('10-handstand-progressions','planche'),('10-handstand-progressions','ninety'),
    ('11-human-flag-progressions','humanflag'),('11-human-flag-progressions','frontlever'),('11-human-flag-progressions','backlever'),('11-human-flag-progressions','onearm'),
    ('12-l-sit-v-sit-and-compression','lsit'),('12-l-sit-v-sit-and-compression','dragonflag'),('12-l-sit-v-sit-and-compression','frontlever'),('12-l-sit-v-sit-and-compression','humanflag'),
    ('13-core-exercises','dragonflag'),('13-core-exercises','lsit'),('13-core-exercises','frontlever'),('13-core-exercises','backlever'),('13-core-exercises','humanflag'),
    ('14-leg-exercises','pistol')
), special_links(exercise_id, skill_id) as (
  select c.exercise_id, case when lower(e.name) like '%ring%' then 'ringmuscleup' else 'muscleup' end
  from public.exercise_catalog_categories c join public.exercise_catalog e on e.id = c.exercise_id
  where c.category_id = '06-muscle-up-exercises'
  union all
  select c.exercise_id, skill.id
  from public.exercise_catalog_categories c
  join public.exercise_catalog e on e.id = c.exercise_id
  cross join lateral (values
    ('planche'),('pseudoplanche'),('ninety'),('hspu'),('ringdips'),('ringmuscleup'),
    ('frontlever'),('backlever'),('onearm'),('humanflag'),('lsit'),('dragonflag'),('pistol')
  ) skill(id)
  where c.category_id = '15-freestyle-and-dynamic-movements'
    and (
      (skill.id in ('planche','pseudoplanche','ninety') and lower(e.name) like '%planche%')
      or (skill.id = 'hspu' and lower(e.name) ~ '(handstand push|hspu|pike)')
      or (skill.id in ('ringdips','ringmuscleup') and lower(e.name) ~ '(ring.*dip|ring.*support|ring.*muscle-up)')
      or (skill.id in ('frontlever','backlever') and lower(e.name) like '%lever%')
      or (skill.id = 'onearm' and lower(e.name) ~ '(one-arm|archer pull)')
      or (skill.id = 'humanflag' and lower(e.name) like '%flag%')
      or (skill.id = 'lsit' and lower(e.name) ~ '(l-sit|v-sit|compression)')
      or (skill.id = 'dragonflag' and lower(e.name) like '%dragon flag%')
      or (skill.id = 'pistol' and lower(e.name) ~ '(pistol|shrimp squat)')
    )
  union all
  select c.exercise_id, skill.id
  from public.exercise_catalog_categories c
  join public.exercise_catalog e on e.id = c.exercise_id
  cross join lateral (values ('handstand'),('hspu'),('planche'),('backlever'),('ringdips')) skill(id)
  where c.category_id in ('17-warm-up-and-mobility','18-recovery')
    and (
      (skill.id in ('handstand','hspu','planche') and lower(e.name) ~ '(wrist|shoulder|overhead)')
      or (skill.id in ('backlever','ringdips') and lower(e.name) ~ '(shoulder|ring|scapular)')
    )
)
insert into public.exercise_catalog_skills(exercise_id, skill_id, relationship_type)
select distinct link.exercise_id, link.skill_id, 'supporting'
from (
  select c.exercise_id, mapped.skill_id
  from public.exercise_catalog_categories c
  join category_skill_links mapped on mapped.category_id = c.category_id
  union all
  select exercise_id, skill_id from special_links
) link
where exists (select 1 from public.skill_catalog skill where skill.id = link.skill_id)
on conflict(exercise_id, skill_id, relationship_type) do nothing;

update public.exercise_catalog e set
  skill_tags=coalesce((select array_agg(distinct link.skill_id order by link.skill_id)
    from public.exercise_catalog_skills link where link.exercise_id=e.id),'{}'::text[]),
  skill_tag=coalesce(e.skill_tag,(select link.skill_id from public.exercise_catalog_skills link
    where link.exercise_id=e.id order by link.skill_id limit 1))
where exists(select 1 from public.exercise_catalog_skills link where link.exercise_id=e.id);

with pairs(source_name,target_name,relationship_type,notes) as (values
('Incline Push-up','Standard Push-up','progression','Increase the challenge as incline repetitions become controlled.'),
('Standard Push-up','Decline Push-up','progression','Use a stable decline and controlled shoulder position.'),
('Decline Push-up','Diamond Push-up','progression','Narrow the hands after standard pressing is strong.'),
('Diamond Push-up','Archer Push-up','progression','Shift more load toward one side.'),
('Archer Push-up','One-Arm Push-up','progression','Advanced unilateral pressing target.'),
('Standard Push-up','Wide-Grip Push-up','alternative','Different hand width and pressing emphasis.'),
('Standard Push-up','Close-Grip Push-up','alternative','Different hand width and triceps emphasis.'),
('Knee Push-up','Standard Push-up','progression','Move to full body alignment when controlled.'),
('Negative Push-up','Standard Push-up','prerequisite','Controlled lowering develops pressing control.'),
('Ring Support Hold','Ring Turn-Out Support Hold','progression','Add external rotation after stable support.'),
('Ring Support Hold','Parallel Bar Support Hold','easier_variation','Stable parallel bars reduce the balance demand of rings.'),
('Ring Push-up','Deep Ring Push-up','progression','Increase range while keeping the rings controlled.'),
('Ring Push-up','Standard Push-up','equipment_variation','Stable floor variation of ring pressing.'),
('Ring Push-up','Wide Ring Push-up','alternative','Different ring width and chest emphasis.'),
('Ring Support Hold','Ring Dip','prerequisite','Stable support is a foundation for ring dips.'),
('Ring Dip','Parallel Bar Dip','easier_variation','Parallel bars reduce ring instability while preserving the dip pattern.'),
('Ring Dip','Assisted Dip','regression','Use assistance to reduce load while building dip strength.'),
('Ring Dip','Ring RTO Dip','progression','Turn the rings out after stable ring dips.'),
('Ring Turn-Out Support Hold','Ring RTO Dip','progression','Build a controlled turned-out support before turned-out dips.'),
('Ring RTO Dip','Weighted Dip','progression','Add external load only after controlled turned-out ring dips.'),
('Assisted Dip','Negative Dip','progression','Reduce support and control the lowering phase.'),
('Negative Dip','Parallel Bar Dip','progression','Add full repetitions when lowering is controlled.'),
('Parallel Bar Dip','Forward-Lean Dip','harder_variation','Forward lean increases chest demand.'),
('Parallel Bar Dip','Straight Bar Dip','equipment_variation','Bar position changes the dip variation.'),
('Band-Assisted Pull-up','Negative Pull-up','progression','Reduce assistance while building lowering control.'),
('Negative Pull-up','Strict Pull-up','progression','Add full concentric repetitions when ready.'),
('Strict Pull-up','Explosive Pull-up','progression','Add speed after strict pulling is consistent.'),
('Strict Pull-up','Chest-to-Bar Pull-up','progression','Increase pulling height while staying strict.'),
('Chest-to-Bar Pull-up','High Pull-up','progression','Build greater pulling height for transitions.'),
('High Pull-up','Archer Pull-up','progression','Progress toward unilateral pulling strength.'),
('Archer Pull-up','One-Arm Pull-up','progression','Advanced unilateral pulling goal.'),
('High Pull-up','Low-Bar Muscle-up Transition','prerequisite','High pulling supports the turnover.'),
('Australian Pull-up','Strict Pull-up','progression','Increase vertical pulling demand gradually.'),
('Chin-up','Strict Pull-up','alternative','Related vertical pull with a different grip.'),
('Neutral-Grip Pull-up','Strict Pull-up','alternative','Grip variation for vertical pulling.'),
('Ring Scapular Row','Ring Row','prerequisite','Learn shoulder-blade control before full rows.'),
('Ring Row','Feet-Elevated Ring Row','progression','Increase leverage demand.'),
('Ring Row','Inverted Row','equipment_variation','Similar horizontal pulling with a different setup.'),
('Ring Row','Archer Ring Row','progression','Shift more load toward one arm.'),
('Ring False-Grip Hang','Ring False-Grip Pull-up','progression','Build pulling strength while maintaining false grip.'),
('Explosive Pull-up','Chest-to-Bar Pull-up','related_movement_pattern','Both train high pulling power.'),
('Chest-to-Bar Pull-up','Low-Bar Muscle-up Transition','prerequisite','High pulling strength supports transition practice.'),
('Low-Bar Muscle-up Transition','Assisted Muscle-up Transition','progression','Increase range and reduce support gradually.'),
('Assisted Muscle-up Transition','Negative Muscle-up','progression','Control the transition on the way down.'),
('Negative Muscle-up','Bar Muscle-up','progression','Build a controlled full transition.'),
('Bar Muscle-up','Strict Bar Muscle-up','harder_variation','Remove kip and keep the transition strict.'),
('Ring Support Hold','Low-Ring Muscle-up','prerequisite','Stable ring support underpins ring transitions.'),
('Ring False-Grip Hang','Low-Ring Muscle-up','supporting','Develop the grip used in ring transitions.'),
('Low-Ring Muscle-up','Ring Muscle-up','progression','Increase transition height and reduce support.'),
('Ring Muscle-up','Strict Ring Muscle-up','harder_variation','Perform the transition without momentum.'),
('Planche Lean','Frog Stand','progression','Introduce balance while building forward shoulder loading.'),
('Frog Stand','Tuck Planche','progression','Move the knees away from the arms gradually.'),
('Tuck Planche','Advanced Tuck Planche','progression','Open the hip angle while maintaining protraction.'),
('Advanced Tuck Planche','Half-Lay Planche','progression','Lengthen the body lever gradually.'),
('Half-Lay Planche','One-Leg Planche','progression','Extend one leg while controlling the pelvis.'),
('One-Leg Planche','Straddle Planche','progression','Extend both legs into a straddle.'),
('Straddle Planche','Full Planche','progression','Close the legs after a stable straddle.'),
('Planche Lean','Pseudo-Planche Push-up','supporting','Build lean and protraction strength.'),
('Tuck Planche','Tuck Planche Push-up','supporting','Dynamic pressing variation of the tuck hold.'),
('Tuck Planche Push-up','Advanced Tuck Planche Push-up','progression','Increase the lever only with stable shoulders.'),
('German Hang Preparation','German Hang','progression','Enter the position gradually before loading it.'),
('Skin the Cat','German Hang','prerequisite','Controlled rotation builds familiarity with the hang.'),
('German Hang','Tuck Back Lever','progression','Progress only with comfortable shoulder extension.'),
('Tuck Back Lever','Advanced Tuck Back Lever','progression','Open the tuck while maintaining body position.'),
('Advanced Tuck Back Lever','Half-Lay Back Lever','progression','Lengthen the body lever gradually.'),
('Half-Lay Back Lever','One-Leg Back Lever','progression','Extend one leg under control.'),
('One-Leg Back Lever','Straddle Back Lever','progression','Extend both legs into a straddle.'),
('Straddle Back Lever','Full Back Lever','progression','Close the legs after building a stable straddle.'),
('Tuck Front Lever','Advanced Tuck Front Lever','progression','Open the tuck while maintaining a hollow body.'),
('Advanced Tuck Front Lever','Half-Lay Front Lever','progression','Lengthen the lever gradually.'),
('Half-Lay Front Lever','One-Leg Front Lever','progression','Extend one leg while keeping hips level.'),
('One-Leg Front Lever','Straddle Front Lever','progression','Extend both legs into a straddle.'),
('Straddle Front Lever','Full Front Lever','progression','Close the legs after a stable straddle.'),
('One-Arm Tuck Front Lever','One-Arm Advanced Tuck Front Lever','progression','Increase the lever while maintaining one-arm control.'),
('One-Arm Advanced Tuck Front Lever','One-Arm Straddle Front Lever','progression','Extend into a straddle.'),
('One-Arm Straddle Front Lever','One-Arm Full Front Lever','progression','Close the legs with control.'),
('Tuck Front Lever','Tuck Front Lever Row','supporting','Dynamic rowing supports the isometric lever.'),
('Tuck Front Lever Row','Advanced Tuck Front Lever Row','progression','Increase body extension gradually.'),
('Wall Handstand','Chest-to-Wall Handstand','progression','Build a stacked line facing the wall.'),
('Back-to-Wall Handstand','Handstand Kick-ups','progression','Practice entering the balance position.'),
('Chest-to-Wall Handstand','Handstand Weight Shifts','progression','Learn controlled pressure shifts through the hands.'),
('Handstand Weight Shifts','Handstand Heel Pulls','progression','Begin shifting away from wall support.'),
('Handstand Heel Pulls','Freestanding Handstand','progression','Build brief unsupported balance.'),
('Freestanding Handstand','Freestanding Balance','progression','Extend balance time with small finger corrections.'),
('Freestanding Balance','Handstand Walking','progression','Add controlled steps after balance is consistent.'),
('Wall Handstand','Wall-Assisted Handstand Push-up','supporting','Wall position supports vertical pressing practice.'),
('Wall-Assisted Handstand Push-up','Chest-to-Wall Handstand Push-up','progression','Increase control and pressing range.'),
('Chest-to-Wall Handstand Push-up','Freestanding Handstand Push-up','progression','Progress to unsupported pressing when ready.'),
('Side Plank','Tuck Human Flag','supporting','Build lateral trunk strength for flag progressions.'),
('Side Hang','Tuck Human Flag','progression','Add a compact flag position after the side hang.'),
('Tuck Human Flag','One-Leg Human Flag','progression','Extend one leg while maintaining the flag line.'),
('One-Leg Human Flag','Straddle Human Flag','progression','Extend both legs into a straddle.'),
('Straddle Human Flag','Full Human Flag','progression','Close the legs after a stable straddle.'),
('Vertical Pole Grip','Vertical Flag','progression','Build a vertical flag position from the pole grip.'),
('Tuck L-Sit','One-Leg L-Sit','progression','Extend one leg while keeping shoulders depressed.'),
('One-Leg L-Sit','Full L-Sit','progression','Extend both legs when compression allows.'),
('Full L-Sit','Advanced L-Sit','harder_variation','Increase compression demand while holding the L position.'),
('Full L-Sit','V-Sit','progression','Increase hip compression and leg height.'),
('Seated Leg Lift','Compression Pike Lift','progression','Increase active compression range.'),
('Compression Pike Lift','Straddle Compression','progression','Transfer compression strength to a straddle.'),
('Hollow Body Hold','Hollow Body Rock','progression','Add controlled movement without losing the hollow shape.'),
('Negative Dragon Flag','Tuck Dragon Flag','progression','Build the tucked dragon-flag movement after controlling the descent.'),
('Negative Dragon Flag','Full Dragon Flag','progression','Attempt full repetitions after controlled negatives.'),
('Assisted Squat','Bodyweight Squat','progression','Reduce assistance while keeping balance and depth.'),
('Bodyweight Squat','Deep Squat','progression','Build comfortable depth with control.'),
('Assisted Pistol Squat','Box Pistol Squat','progression','Reduce support and control the target depth.'),
('Box Pistol Squat','Pistol Squat','progression','Reduce the box height as control improves.'),
('Assisted Shrimp Squat','Full Shrimp Squat','progression','Reduce assistance while keeping the knee comfortable.'),
('Negative Nordic Curl','Nordic Curl','progression','Build the concentric phase after controlled negatives.'),
('Warm-up Jog','Easy Running','prerequisite','Gradual warm-up before steady running.'),
('Easy Running','Distance Running','progression','Build distance at a manageable pace.'),
('Basic Skipping','High-Knee Skipping','progression','Add a coordination challenge after steady rhythm.'),
('High-Knee Skipping','Double Under Skipping','progression','Build timing and rope speed progressively.'),
('Basic Skipping','Jump Rope Endurance','progression','Increase continuous time as technique improves.'),
('Wrist Circles','Wrist Warm-up','supporting','Gentle preparation before wrist-loaded practice.'),
('Scapular Pull-up','Strict Pull-up','supporting','Develop shoulder-blade control for pulling.'),
('Active Hang','Strict Pull-up','prerequisite','Build active shoulder control before full pulls.'),
('Shoulder Dislocates','Handstand','supporting','Shoulder mobility supports overhead positioning.'),
('Ring Row','Ring Biceps Curl','related_movement_pattern','Shared ring pulling setup with a different emphasis.'),
('Ring Pull-up','Ring Chin-up','alternative','Grip variation for ring-based vertical pulling.'),
('Planche Lean','Wide Planche Lean','alternative','Hand width changes the lean variation.'),
('One-Arm Push-up','Archer Push-up','easier_variation','Use an archer variation to reduce unilateral demand.'),
('Strict Pull-up','Negative Pull-up','easier_variation','Use controlled lowering to reduce concentric demand.'),
('Full Front Lever','Tuck Front Lever','easier_variation','Tuck the legs to reduce the lever.'),
('Full Back Lever','Tuck Back Lever','easier_variation','Tuck the legs to reduce the lever.'),
('Outdoor Running','Track Running','alternative','Same locomotion pattern in a different setting.'),
('Jump Rope Skipping','Basic Skipping','alternative','Basic rope rhythm variation.'),
('Handstand','Wall Handstand','regression','Use wall support to learn the inverted position.'),
('Muscle-up','Jumping Muscle-up','regression','Use assistance to learn the transition.'),
('Human Flag','Tuck Human Flag','regression','Tuck the legs to reduce the lever.'),
('L-Sit','Tuck L-Sit','regression','Tuck the legs to reduce compression demand.'),
('One-Arm Pull-up','Assisted One-Arm Pull-up','regression','Use assistance to reduce unilateral load.')
)
insert into public.exercise_relationships(id,source_exercise_id,target_exercise_id,relationship_type,notes)
select 'rel-'||substr(md5(p.relationship_type||'|'||lower(p.source_name)||'|'||lower(p.target_name)),1,12),src.id,dst.id,p.relationship_type,p.notes
from pairs p join public.exercise_catalog src on lower(trim(src.name))=lower(trim(p.source_name))
join public.exercise_catalog dst on lower(trim(dst.name))=lower(trim(p.target_name)) where src.id<>dst.id
on conflict(source_exercise_id,target_exercise_id,relationship_type) do update set notes=excluded.notes;

do $$ declare source_rows int; unique_names int; imported_rows int; missing_names int; incomplete_guides int; begin
  select count(*),count(distinct lower(trim(name))) into source_rows,unique_names from exercise_library_source;
  select count(*) into imported_rows from exercise_library_source s join public.exercise_catalog_categories ec on ec.category_id=s.category_id
    join public.exercise_catalog e on e.id=ec.exercise_id and lower(trim(e.name))=lower(trim(s.name));
  select count(*) into missing_names from (select distinct lower(trim(s.name)) from exercise_library_source s
    where not exists(select 1 from public.exercise_catalog e where lower(trim(e.name))=lower(trim(s.name)))) missing;
  select count(distinct e.id) into incomplete_guides from exercise_library_source s
    join public.exercise_catalog e on lower(trim(e.name))=lower(trim(s.name))
    where cardinality(e.instruction_steps)<3 or cardinality(e.common_mistakes)<3;
  if source_rows<>378 or unique_names<>369 or imported_rows<>source_rows or missing_names<>0 or incomplete_guides<>0 then
    raise exception 'Exercise import verification failed: source %, unique %, linked %, missing %, incomplete guides %',source_rows,unique_names,imported_rows,missing_names,incomplete_guides;
  end if;
end $$;

select c.name category,count(s.name) source_count,count(e.id) imported_count,count(s.name)-count(e.id) missing
from public.exercise_category_catalog c left join exercise_library_source s on s.category_id=c.id
left join public.exercise_catalog_categories ec on ec.category_id=c.id
left join public.exercise_catalog e on e.id=ec.exercise_id and lower(trim(e.name))=lower(trim(s.name))
where c.sort between 1 and 19 group by c.id,c.name,c.sort order by c.sort;


-- ============================================================================

-- ============================================================================
-- ============================================================================
-- ============================================================================
-- ============================================================================
-- ============================================================================
-- ============================================================================
-- ============================================================================
-- ============================================================================
-- ============================================================================
-- ============================================================================
-- ============================================================================
-- ============================================================================
-- ============================================================================
-- 26_intelligent_skill_sync.sql
-- Link every catalog exercise to its skill relationships across every workout
-- source. A mapped rung is completed only by meeting its set/reps/hold target;
-- easier rungs can also complete through directed graph links or ranked
-- skill-specific progression levels.
-- ============================================================================

alter table public.user_skill_steps
  add column if not exists exercise_id text,
  add column if not exists completed boolean not null default false,
  add column if not exists completed_at timestamptz;

alter table public.skill_history
  add column if not exists source_session_id text,
  add column if not exists source_exercise_id text;

-- Track historical sessions that still need reconciliation. The backfill is
-- processed in small app requests instead of one long migration.
alter table public.workout_logs
  add column if not exists skill_synced_at timestamptz;

create table if not exists public.exercise_skill_profiles (
  exercise_id text not null references public.exercise_catalog(id) on delete cascade,
  skill_id text not null references public.skill_catalog(id) on delete cascade,
  role text not null check (role in ('progression','supporting','prerequisite','alternative')),
  confidence numeric(4,3) not null check (confidence >= 0 and confidence <= 1),
  progression_level numeric(5,2),
  rationale text not null,
  primary key (exercise_id, skill_id)
);
alter table public.exercise_skill_profiles
  add column if not exists progression_level numeric(5,2);
alter table public.exercise_skill_profiles enable row level security;
drop policy if exists "exercise skill profiles read" on public.exercise_skill_profiles;
create policy "exercise skill profiles read" on public.exercise_skill_profiles
  for select to authenticated using (true);
grant select on public.exercise_skill_profiles to authenticated;

do $$ begin
  if not exists (select 1 from pg_constraint where conname = 'user_skill_steps_exercise_fk') then
    alter table public.user_skill_steps
      add constraint user_skill_steps_exercise_fk
      foreign key (exercise_id) references public.exercise_catalog(id) on delete set null;
  end if;
  if not exists (select 1 from pg_constraint where conname = 'skill_history_source_session_fk') then
    alter table public.skill_history
      add constraint skill_history_source_session_fk
      foreign key (user_id, source_session_id)
      references public.workout_logs(user_id, id) on delete cascade;
  end if;
  if not exists (select 1 from pg_constraint where conname = 'skill_history_source_exercise_fk') then
    alter table public.skill_history
      add constraint skill_history_source_exercise_fk
      foreign key (user_id, source_exercise_id)
      references public.logged_exercises(user_id, id) on delete cascade;
  end if;
end $$;

update public.user_skill_steps step
set completed = true
from public.user_skills skill
where skill.user_id = step.user_id and skill.skill_id = step.skill_id
  and step.step_index < skill.cur_step and not step.completed;

create unique index if not exists skill_history_session_exercise_uq
  on public.skill_history(user_id, skill_id, source_session_id, source_exercise_id)
  where source_session_id is not null and source_exercise_id is not null;
create index if not exists workout_logs_skill_sync_pending_idx
  on public.workout_logs(user_id, date, started_at, id)
  where skill_synced_at is null;

create table if not exists public.skill_step_exercise_aliases (
  skill_id text not null,
  step_index integer not null,
  exercise_name text not null,
  primary key (skill_id, step_index, exercise_name)
);
alter table public.skill_step_exercise_aliases enable row level security;

insert into public.skill_step_exercise_aliases(skill_id, step_index, exercise_name) values
  ('ringdips', 0, 'Parallel Bar Dip'),
  ('ringdips', 1, 'Ring Support Hold'),
  ('ringdips', 2, 'Ring Turn-Out Support Hold'),
  ('ringdips', 3, 'Negative Dip'),
  ('ringdips', 4, 'Ring Dip'),
  ('ringdips', 5, 'Ring RTO Dip'),
  ('ringdips', 6, 'Weighted Dip'),
  ('frontlever', 0, 'Tuck Front Lever Hold'),
  ('backlever', 2, 'Tuck Back Lever'),
  ('backlever', 2, 'Skin the Cat / Tuck Back Lever'),
  ('dragonflag', 1, 'Negative Dragon Flag'),
  ('dragonflag', 1, 'Dragon Flag Negatives')
on conflict do nothing;

-- Category-wide support links connect the full exercise catalog to the skills
-- those movements can build. These links feed usage/history; they never certify
-- a progression rung by themselves.
with category_skill_links(category_id, skill_id) as (
  values
    ('01-push-exercises','planche'),('01-push-exercises','pseudoplanche'),('01-push-exercises','ninety'),('01-push-exercises','hspu'),
    ('02-ring-push-exercises','planche'),('02-ring-push-exercises','pseudoplanche'),('02-ring-push-exercises','ninety'),('02-ring-push-exercises','ringdips'),('02-ring-push-exercises','ringmuscleup'),('02-ring-push-exercises','hspu'),
    ('03-dip-and-bar-push-exercises','ringdips'),('03-dip-and-bar-push-exercises','muscleup'),
    ('04-pull-exercises','frontlever'),('04-pull-exercises','backlever'),('04-pull-exercises','muscleup'),('04-pull-exercises','onearm'),
    ('05-ring-pull-exercises','frontlever'),('05-ring-pull-exercises','backlever'),('05-ring-pull-exercises','muscleup'),('05-ring-pull-exercises','ringmuscleup'),('05-ring-pull-exercises','onearm'),
    ('07-planche-progressions','planche'),('07-planche-progressions','pseudoplanche'),('07-planche-progressions','ninety'),
    ('08-front-lever-progressions','frontlever'),('08-front-lever-progressions','dragonflag'),('08-front-lever-progressions','lsit'),('08-front-lever-progressions','humanflag'),
    ('09-back-lever-progressions','backlever'),('09-back-lever-progressions','frontlever'),('09-back-lever-progressions','dragonflag'),('09-back-lever-progressions','humanflag'),('09-back-lever-progressions','ringmuscleup'),
    ('10-handstand-progressions','handstand'),('10-handstand-progressions','hspu'),('10-handstand-progressions','planche'),('10-handstand-progressions','ninety'),
    ('11-human-flag-progressions','humanflag'),('11-human-flag-progressions','frontlever'),('11-human-flag-progressions','backlever'),('11-human-flag-progressions','onearm'),
    ('12-l-sit-v-sit-and-compression','lsit'),('12-l-sit-v-sit-and-compression','dragonflag'),('12-l-sit-v-sit-and-compression','frontlever'),('12-l-sit-v-sit-and-compression','humanflag'),
    ('13-core-exercises','dragonflag'),('13-core-exercises','lsit'),('13-core-exercises','frontlever'),('13-core-exercises','backlever'),('13-core-exercises','humanflag'),
    ('14-leg-exercises','pistol')
), special_links(exercise_id, skill_id) as (
  select c.exercise_id, case when lower(e.name) like '%ring%' then 'ringmuscleup' else 'muscleup' end
  from public.exercise_catalog_categories c join public.exercise_catalog e on e.id = c.exercise_id
  where c.category_id = '06-muscle-up-exercises'
  union all
  select c.exercise_id, skill.id
  from public.exercise_catalog_categories c
  join public.exercise_catalog e on e.id = c.exercise_id
  cross join lateral (values
    ('planche'),('pseudoplanche'),('ninety'),('hspu'),('ringdips'),('ringmuscleup'),
    ('frontlever'),('backlever'),('onearm'),('humanflag'),('lsit'),('dragonflag'),('pistol')
  ) skill(id)
  where c.category_id = '15-freestyle-and-dynamic-movements'
    and (
      (skill.id in ('planche','pseudoplanche','ninety') and lower(e.name) like '%planche%')
      or (skill.id = 'hspu' and lower(e.name) ~ '(handstand push|hspu|pike)')
      or (skill.id in ('ringdips','ringmuscleup') and lower(e.name) ~ '(ring.*dip|ring.*support|ring.*muscle-up)')
      or (skill.id in ('frontlever','backlever') and lower(e.name) like '%lever%')
      or (skill.id = 'onearm' and lower(e.name) ~ '(one-arm|archer pull)')
      or (skill.id = 'humanflag' and lower(e.name) like '%flag%')
      or (skill.id = 'lsit' and lower(e.name) ~ '(l-sit|v-sit|compression)')
      or (skill.id = 'dragonflag' and lower(e.name) like '%dragon flag%')
      or (skill.id = 'pistol' and lower(e.name) ~ '(pistol|shrimp squat)')
    )
  union all
  select c.exercise_id, skill.id
  from public.exercise_catalog_categories c
  join public.exercise_catalog e on e.id = c.exercise_id
  cross join lateral (values ('handstand'),('hspu'),('planche'),('backlever'),('ringdips')) skill(id)
  where c.category_id in ('17-warm-up-and-mobility','18-recovery')
    and (
      (skill.id in ('handstand','hspu','planche') and lower(e.name) ~ '(wrist|shoulder|overhead)')
      or (skill.id in ('backlever','ringdips') and lower(e.name) ~ '(shoulder|ring|scapular)')
    )
)
insert into public.exercise_catalog_skills(exercise_id, skill_id, relationship_type)
select distinct link.exercise_id, link.skill_id, 'supporting'
from (
  select c.exercise_id, mapped.skill_id
  from public.exercise_catalog_categories c
  join category_skill_links mapped on mapped.category_id = c.category_id
  union all
  select exercise_id, skill_id from special_links
) link
where exists (select 1 from public.skill_catalog skill where skill.id = link.skill_id)
on conflict(exercise_id, skill_id, relationship_type) do nothing;

create or replace function public.exercise_name_key(value text)
returns text language sql immutable parallel safe
set search_path = public
as $$
  select regexp_replace(
    regexp_replace(lower(coalesce(value, '')), '[^a-z0-9]', '', 'g'),
    's$', ''
  );
$$;

create or replace function public.exercise_name_tokens(value text)
returns text[] language sql immutable parallel safe
set search_path = public
as $$
  select coalesce(array_agg(distinct regexp_replace(token, 's$', '') order by regexp_replace(token, 's$', '')), '{}'::text[])
  from regexp_split_to_table(lower(coalesce(value, '')), '[^a-z0-9]+') as parts(token)
  where token <> '';
$$;

create or replace function public.resolve_skill_step_exercise(
  target_skill text, target_step integer, target_label text
)
returns text language sql stable security definer
set search_path = public
as $$
  select e.id
  from public.exercise_catalog e
  where public.exercise_name_key(e.name) = public.exercise_name_key(target_label)
     or public.exercise_name_tokens(e.name) = public.exercise_name_tokens(target_label)
     or (
       public.exercise_name_tokens(target_label) @> public.exercise_name_tokens(e.name)
       and (
         e.skill_tag = target_skill or target_skill = any(coalesce(e.skill_tags, '{}'::text[]))
         or exists (select 1 from public.exercise_catalog_skills link where link.exercise_id = e.id and link.skill_id = target_skill)
       )
     )
     or exists (
       select 1 from public.skill_step_exercise_aliases a
       where a.skill_id = target_skill and a.step_index = target_step
         and (public.exercise_name_key(a.exercise_name) = public.exercise_name_key(e.name)
           or public.exercise_name_tokens(a.exercise_name) @> public.exercise_name_tokens(e.name))
     )
  order by case when public.exercise_name_key(e.name) = public.exercise_name_key(target_label) then 0 else 1 end,
  case when public.exercise_name_tokens(e.name) = public.exercise_name_tokens(target_label) then 0 else 1 end,
  case when exists (
    select 1 from public.skill_step_exercise_aliases a
    where a.skill_id = target_skill and a.step_index = target_step
      and public.exercise_name_key(a.exercise_name) = public.exercise_name_key(e.name)
  ) then 0 else 1 end,
  cardinality(public.exercise_name_tokens(e.name)) desc, e.sort, e.id
  limit 1;
$$;

create or replace function public.attach_skill_step_exercise()
returns trigger language plpgsql security definer
set search_path = public
as $$
begin
  if new.exercise_id is null then
    new.exercise_id := public.resolve_skill_step_exercise(new.skill_id, new.step_index, new.label);
  end if;
  return new;
end;
$$;

drop trigger if exists user_skill_step_exercise_link on public.user_skill_steps;
create trigger user_skill_step_exercise_link
  before insert or update of label, exercise_id on public.user_skill_steps
  for each row execute function public.attach_skill_step_exercise();

create or replace function public.link_new_exercise_to_skill_steps()
returns trigger language plpgsql security definer
set search_path = public
as $$
begin
  update public.user_skill_steps step
  set exercise_id = new.id
  where step.exercise_id is null
    and (
      public.exercise_name_key(step.label) = public.exercise_name_key(new.name)
      or public.exercise_name_tokens(step.label) = public.exercise_name_tokens(new.name)
      or (
        public.exercise_name_tokens(step.label) @> public.exercise_name_tokens(new.name)
        and (
          new.skill_tag = step.skill_id
          or step.skill_id = any(coalesce(new.skill_tags, '{}'::text[]))
          or exists (
            select 1 from public.exercise_catalog_skills link
            where link.exercise_id = new.id and link.skill_id = step.skill_id
          )
        )
      )
      or exists (
        select 1 from public.skill_step_exercise_aliases alias
        where alias.skill_id = step.skill_id and alias.step_index = step.step_index
          and (
            public.exercise_name_key(alias.exercise_name) = public.exercise_name_key(new.name)
            or public.exercise_name_tokens(alias.exercise_name) @> public.exercise_name_tokens(new.name)
          )
      )
    );
  return new;
end;
$$;

drop trigger if exists catalog_exercise_link_skill_steps on public.exercise_catalog;
create trigger catalog_exercise_link_skill_steps
  after insert or update of name on public.exercise_catalog
  for each row execute function public.link_new_exercise_to_skill_steps();

update public.user_skill_steps step
set exercise_id = public.resolve_skill_step_exercise(step.skill_id, step.step_index, step.label)
where step.exercise_id is null;

-- The turn-out support position is an explicit prerequisite for the harder
-- turned-out ring dip rung, so success at the latter can certify the former.
insert into public.exercise_relationships(id, source_exercise_id, target_exercise_id, relationship_type, notes)
select 'rel-ring-rto-support-to-rto-dip', easier.id, harder.id, 'progression',
       'A controlled turned-out support hold precedes turned-out ring dips.'
from public.exercise_catalog easier, public.exercise_catalog harder
where public.exercise_name_key(easier.name) = public.exercise_name_key('Ring Turn-Out Support Hold')
  and public.exercise_name_key(harder.name) = public.exercise_name_key('Ring RTO Dip')
on conflict(source_exercise_id, target_exercise_id, relationship_type) do nothing;

insert into public.exercise_relationships(id, source_exercise_id, target_exercise_id, relationship_type, notes)
select 'rel-ring-rto-dip-to-weighted-dip', easier.id, harder.id, 'progression',
       'Add external load only after controlled turned-out ring dips.'
from public.exercise_catalog easier, public.exercise_catalog harder
where public.exercise_name_key(easier.name) = public.exercise_name_key('Ring RTO Dip')
  and public.exercise_name_key(harder.name) = public.exercise_name_key('Weighted Dip')
on conflict(source_exercise_id, target_exercise_id, relationship_type) do nothing;

create or replace function public.sync_workout_skill_progress(target_user uuid, target_log text)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  result jsonb;
begin
  if auth.uid() is not null and auth.uid() <> target_user then
    raise exception 'not authorized to sync another user''s workout';
  end if;
  if not exists (
    select 1 from public.workout_logs wl where wl.user_id = target_user and wl.id = target_log
  ) then
    raise exception 'workout session not found';
  end if;

  -- Replace only the derived rows for this session so changed exercise links
  -- cannot leave stale skill history behind during a reconciliation pass.
  delete from public.skill_history
  where user_id = target_user and source_session_id = target_log;

  with recursive
  session_exercises as (
    select le.id, le.user_id, le.log_id, le.name, le.metric, le.skipped,
      le.exercise_id,
      coalesce(catalog.id, null) as catalog_id,
      coalesce(plan.skill_tag, catalog.skill_tag) as skill_tag,
      coalesce(catalog.skill_tags, '{}'::text[]) as skill_tags,
      greatest(1, coalesce(le.target_sets, plan.sets, catalog.default_sets, 1)) as required_sets,
      coalesce(le.target_reps, plan.reps, catalog.default_reps) as target_reps,
      coalesce(le.target_hold, plan.hold_seconds, catalog.default_hold) as target_hold,
      coalesce(nullif(substring(coalesce(le.target_reps, plan.reps, catalog.default_reps) from '([0-9]+)'), '')::integer, 0) as required_reps,
      coalesce(nullif(substring(coalesce(le.target_hold, plan.hold_seconds, catalog.default_hold) from '([0-9]+)'), '')::integer, 0) as required_hold
    from public.logged_exercises le
    left join lateral (
      select pe.skill_tag, pe.sets, pe.reps, pe.hold_seconds
      from public.user_plan_exercises pe
      where pe.user_id = le.user_id
        and (pe.id = le.exercise_id or public.exercise_name_key(pe.name) = public.exercise_name_key(le.name))
      order by case when pe.id = le.exercise_id then 0 else 1 end, pe.sort
      limit 1
    ) plan on true
    left join lateral (
      select ec.id, ec.skill_tag, ec.skill_tags, ec.default_sets, ec.default_reps, ec.default_hold
      from public.exercise_catalog ec
      where ec.id = le.exercise_id
        or public.exercise_name_key(ec.name) = public.exercise_name_key(le.name)
        or public.exercise_name_tokens(le.name) @> public.exercise_name_tokens(ec.name)
      order by case when ec.id = le.exercise_id then 0 else 1 end,
        case when public.exercise_name_key(ec.name) = public.exercise_name_key(le.name) then 0 else 1 end,
        cardinality(public.exercise_name_tokens(ec.name)) desc, ec.sort
      limit 1
    ) catalog on true
    where le.user_id = target_user and le.log_id = target_log
  ),
  direct_skill_links as (
    select se.id as logged_exercise_id, se.skill_tag as skill_id, se.catalog_id as exercise_id
    from session_exercises se where se.skill_tag is not null
    union
    select se.id, tag.skill_id, se.catalog_id
    from session_exercises se
    cross join lateral unnest(se.skill_tags) as tag(skill_id)
    where tag.skill_id is not null
    union
    select se.id, ecs.skill_id, se.catalog_id
    from session_exercises se
    join public.exercise_catalog_skills ecs on ecs.exercise_id = se.catalog_id
    union
    select se.id, step.skill_id, se.catalog_id
    from session_exercises se
    join public.user_skill_steps step
      on step.user_id = target_user and (step.exercise_id = se.catalog_id
      or public.exercise_name_key(step.label) = public.exercise_name_key(se.name)
      or exists (
        select 1 from public.skill_step_exercise_aliases alias
        where alias.skill_id = step.skill_id and alias.step_index = step.step_index
          and public.exercise_name_tokens(alias.exercise_name) = public.exercise_name_tokens(se.name)
      ))
  ),
  related_skill_links(logged_exercise_id, skill_id, exercise_id, can_expand) as (
    select distinct logged_exercise_id, skill_id, exercise_id, true
    from direct_skill_links
    union
    select linked.logged_exercise_id, linked.skill_id,
      case when rel.source_exercise_id = linked.exercise_id then rel.target_exercise_id else rel.source_exercise_id end,
      rel.relationship_type <> 'related_movement_pattern'
    from related_skill_links linked
    join public.exercise_relationships rel
      on rel.source_exercise_id = linked.exercise_id or rel.target_exercise_id = linked.exercise_id
    where linked.can_expand and linked.exercise_id is not null
      and rel.relationship_type <> 'related_movement_pattern'
  ),
  set_stats as (
    select se.id as logged_exercise_id,
      count(ls.id) as logged_set_count,
      count(ls.id) filter (where ls.done) as done_set_count,
      count(ls.id) filter (where ls.done and se.metric = 'reps' and se.required_reps > 0 and coalesce(ls.reps, 0) >= se.required_reps) as reps_target_sets,
      count(ls.id) filter (where ls.done and se.metric in ('hold','duration') and se.required_hold > 0 and coalesce(ls.hold_seconds, 0) >= se.required_hold) as hold_target_sets,
      string_agg(
        case when se.metric in ('hold','duration') then coalesce(ls.hold_seconds::text, '0') || 's'
             else coalesce(ls.reps::text, '0') || ' reps' end
        || case when ls.weight_kg is not null then ' @ ' || ls.weight_kg::text || ' kg' else '' end
        || case when ls.rpe is not null then ' (RPE ' || ls.rpe::text || ')' else '' end,
        ', ' order by ls.set_index
      ) filter (where ls.done) as actuals
    from session_exercises se
    left join public.logged_sets ls
      on ls.user_id = se.user_id and ls.logged_exercise_id = se.id
    group by se.id, se.metric, se.required_reps, se.required_hold
  ),
  qualified_exercises as (
    select se.id as logged_exercise_id, se.catalog_id, se.name, se.metric, se.required_sets,
      stats.done_set_count, stats.actuals, se.user_id, se.log_id
    from session_exercises se
    join set_stats stats on stats.logged_exercise_id = se.id
    where not se.skipped
      and (
        (se.metric = 'reps' and se.required_reps > 0 and stats.reps_target_sets >= se.required_sets)
        or (se.metric in ('hold','duration') and se.required_hold > 0 and stats.hold_target_sets >= se.required_sets)
      )
  ),
  activity as (
    select distinct se.id as logged_exercise_id, se.user_id, se.log_id, se.name, se.metric,
      link.skill_id, stats.logged_set_count, stats.done_set_count, stats.actuals,
      (qualified.logged_exercise_id is not null) as target_met,
      se.catalog_id, se.required_sets, se.required_reps, se.required_hold
    from session_exercises se
    join related_skill_links link on link.logged_exercise_id = se.id
    join public.user_skills skill on skill.user_id = target_user and skill.skill_id = link.skill_id
    join set_stats stats on stats.logged_exercise_id = se.id
    left join qualified_exercises qualified on qualified.logged_exercise_id = se.id
    where not se.skipped and stats.logged_set_count > 0
  ),
  step_exercises as (
    select step.user_id, step.skill_id, step.step_index, step.label,
      resolved.exercise_id,
      coalesce(step_profile.progression_level,
        case when step.skill_id in ('planche','pseudoplanche','ninety','hspu','ringdips','muscleup','ringmuscleup',
          'frontlever','backlever','onearm','handstand','humanflag','lsit','dragonflag','pistol')
          then step.step_index::numeric end) as progression_level,
      public.exercise_name_key(step.label) as label_key
    from public.user_skill_steps step
    left join lateral (
      select coalesce(step.exercise_id, public.resolve_skill_step_exercise(step.skill_id, step.step_index, step.label)) as exercise_id
    ) resolved on true
    left join public.exercise_skill_profiles step_profile
      on step_profile.exercise_id = resolved.exercise_id and step_profile.skill_id = step.skill_id
    where step.user_id = target_user
  ),
  harder_edges(easier_id, harder_id) as (
    select rel.source_exercise_id, rel.target_exercise_id
    from public.exercise_relationships rel
    where rel.relationship_type in ('progression','harder_variation','prerequisite')
    union
    select rel.target_exercise_id, rel.source_exercise_id
    from public.exercise_relationships rel
    where rel.relationship_type in ('easier_variation','regression')
  ),
  step_reach(skill_id, step_index, exercise_id, progression_level, label_key) as (
    select skill_id, step_index, exercise_id, progression_level, label_key
    from step_exercises
    union
    select reach.skill_id, reach.step_index, edge.harder_id, reach.progression_level, reach.label_key
    from step_reach reach
    join harder_edges edge on edge.easier_id = reach.exercise_id
  ),
  step_matches as (
    select distinct a.logged_exercise_id, a.skill_id, reach.step_index, step.label
    from activity a
    join session_exercises se on se.id = a.logged_exercise_id
    join step_reach reach on reach.skill_id = a.skill_id
      and (
        reach.exercise_id = se.catalog_id
        or reach.label_key = public.exercise_name_key(se.name)
        or exists (
          select 1 from public.skill_step_exercise_aliases alias
          where alias.skill_id = reach.skill_id and alias.step_index = reach.step_index
            and public.exercise_name_tokens(alias.exercise_name) = public.exercise_name_tokens(se.name)
        )
        or exists (
          select 1 from public.exercise_skill_profiles performed_profile
          where performed_profile.exercise_id = se.catalog_id
            and performed_profile.skill_id = reach.skill_id
            and performed_profile.role = 'progression'
            and performed_profile.progression_level is not null
            and reach.progression_level is not null
            and performed_profile.progression_level >= reach.progression_level
        )
      )
    join step_exercises step on step.skill_id = reach.skill_id and step.step_index = reach.step_index
  ),
  step_hits as (
    select distinct step_match.logged_exercise_id, step_match.skill_id, step_match.step_index, step_match.label
    from step_matches step_match
    join qualified_exercises q on q.logged_exercise_id = step_match.logged_exercise_id
  ),
  step_sources as (
    -- A completed higher rung proves the lower rungs in the same ordered
    -- ladder. Expand each qualifying hit to every preceding step, even if an
    -- old or custom rung mapping failed to produce an individual rank match.
    select distinct on (cumulative.skill_id, cumulative.step_index)
      cumulative.skill_id, cumulative.step_index, cumulative.logged_exercise_id
    from (
      select distinct hit.skill_id, easier_step.step_index, hit.logged_exercise_id
      from step_hits hit
      join step_exercises easier_step on easier_step.skill_id = hit.skill_id
        and easier_step.step_index <= hit.step_index
    ) cumulative
    order by cumulative.skill_id, cumulative.step_index, cumulative.logged_exercise_id
  ),
  step_state as (
    select step.user_id, step.skill_id, step.step_index, step.label,
      (step.completed or coalesce(bool_or(source.logged_exercise_id is not null), false)) as completed
    from public.user_skill_steps step
    left join step_sources source on source.skill_id = step.skill_id and source.step_index = step.step_index
    where step.user_id = target_user
    group by step.user_id, step.skill_id, step.step_index, step.label, step.completed
  ),
  updated_steps as (
    update public.user_skill_steps step
    set completed = true,
        completed_at = coalesce(step.completed_at, now())
    from step_sources source
    where step.user_id = target_user and step.skill_id = source.skill_id
      and step.step_index = source.step_index and not step.completed
    returning step.skill_id, step.step_index, step.label
  ),
  skill_candidates as (
    select us.user_id, us.skill_id, us.name,
      count(state.step_index)::integer as total,
      count(*) filter (where state.completed)::integer as completed_count,
      coalesce(min(state.step_index) filter (where not state.completed), count(*)::integer) as next_cur,
      string_agg(distinct q.name || ': ' || coalesce(q.actuals, ''), '; ' order by q.name || ': ' || coalesce(q.actuals, '')) as result
    from public.user_skills us
    join (select distinct skill_id from step_sources) affected on affected.skill_id = us.skill_id
    join step_state state on state.user_id = us.user_id and state.skill_id = us.skill_id
    left join step_sources source on source.skill_id = us.skill_id and source.step_index = state.step_index
    left join qualified_exercises q on q.logged_exercise_id = source.logged_exercise_id
    where us.user_id = target_user
    group by us.user_id, us.skill_id, us.name, us.cur_step
  ),
  updated_skills as (
    update public.user_skills us
    set cur_step = candidate.next_cur,
        pct = case when candidate.total = 0 then 0 else round(candidate.completed_count * 100.0 / candidate.total)::integer end,
        pr = coalesce(nullif(candidate.result, ''), us.pr)
    from skill_candidates candidate
    where us.user_id = candidate.user_id and us.skill_id = candidate.skill_id
      and (candidate.next_cur <> us.cur_step
        or (candidate.total > 0 and round(candidate.completed_count * 100.0 / candidate.total)::integer <> us.pct)
        or coalesce(nullif(candidate.result, ''), us.pr) is distinct from us.pr)
    returning us.skill_id, us.name, us.cur_step as new_cur
  ),
  history_written as (
    insert into public.skill_history as current_history(user_id, skill_id, date, text, source_session_id, source_exercise_id)
    select target_user, activity.skill_id, wl.date,
      activity.name || ': ' || coalesce(activity.actuals, 'sets logged') ||
      case when hits.step_index is not null then ' â€” progression rung completed: ' || coalesce(hits.labels, 'step ' || (hits.step_index + 1)::text)
           when ladder.labels is not null then ' â€” ladder step exercise (' || ladder.labels || '); target not met ('
             || activity.done_set_count::text || '/' || activity.required_sets::text || ' sets'
             || case when activity.metric in ('hold','duration') and activity.required_hold > 0
                  then ', at least ' || activity.required_hold::text || ' sec per set'
                  when activity.metric = 'reps' and activity.required_reps > 0
                  then ', at least ' || activity.required_reps::text || ' reps per set'
                  else '' end || ')'
           when activity.target_met then ' â€” target met; supporting exercise logged, ladder unchanged'
           else ' â€” supporting skill practice logged, ladder unchanged' end,
      target_log, activity.logged_exercise_id
    from activity
    join public.workout_logs wl on wl.user_id = target_user and wl.id = target_log
    left join lateral (
      select max(hit.step_index) as step_index,
        string_agg(distinct hit.label, ', ' order by hit.label) as labels
      from step_hits hit
      where hit.logged_exercise_id = activity.logged_exercise_id and hit.skill_id = activity.skill_id
    ) hits on true
    left join lateral (
      select string_agg(distinct step_match.label, ', ' order by step_match.label) as labels
      from step_matches step_match
      where step_match.logged_exercise_id = activity.logged_exercise_id and step_match.skill_id = activity.skill_id
    ) ladder on true
    on conflict (user_id, skill_id, source_session_id, source_exercise_id)
      where source_session_id is not null and source_exercise_id is not null
    do update set date = excluded.date, text = excluded.text
      where current_history.text is distinct from excluded.text
    returning skill_id
  ),
  advance_messages as (
    select changed.skill_id, skill.name,
      string_agg(changed.label, ', ' order by changed.step_index) as completed_steps
    from updated_steps changed
    join public.user_skills skill on skill.user_id = target_user and skill.skill_id = changed.skill_id
    group by changed.skill_id, skill.name
  )
  select jsonb_build_object(
    'advances', coalesce((
      select jsonb_agg(message.name || ': ' || message.completed_steps order by message.name)
      from advance_messages message
    ), '[]'::jsonb),
    'skillsUpdated', (select count(*) from updated_skills),
    'exerciseSkillEntries', (select count(*) from history_written)
  ) into result;

  update public.workout_logs
  set skill_synced_at = now()
  where user_id = target_user and id = target_log;

  return coalesce(result, '{"advances":[],"skillsUpdated":0,"exerciseSkillEntries":0}'::jsonb);
end;
$$;

create or replace function public.sync_pending_workout_skill_progress(
  target_user uuid, batch_size integer default 10
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  session_row record;
  processed integer := 0;
  has_more boolean;
begin
  if auth.uid() is not null and auth.uid() <> target_user then
    raise exception 'not authorized to sync another user''s workouts';
  end if;

  for session_row in
    select id
    from public.workout_logs
    where user_id = target_user and skill_synced_at is null
    order by date, started_at, id
    limit greatest(1, least(coalesce(batch_size, 10), 10))
  loop
    perform public.sync_workout_skill_progress(target_user, session_row.id);
    processed := processed + 1;
  end loop;

  select exists (
    select 1 from public.workout_logs
    where user_id = target_user and skill_synced_at is null
  ) into has_more;

  return jsonb_build_object('processed', processed, 'hasMore', has_more);
end;
$$;

revoke all on function public.resolve_skill_step_exercise(text, integer, text) from public, anon;
grant execute on function public.resolve_skill_step_exercise(text, integer, text) to authenticated;
revoke all on function public.sync_workout_skill_progress(uuid, text) from public, anon;
grant execute on function public.sync_workout_skill_progress(uuid, text) to authenticated;
revoke all on function public.sync_pending_workout_skill_progress(uuid, integer) from public, anon;
grant execute on function public.sync_pending_workout_skill_progress(uuid, integer) to authenticated;


-- Phase 12/12: skill-aware exercise relationships. Apply after part 11.
-- Build a structured relevance profile for the complete exercise catalog.
-- Progression links certify ladder rungs; supporting links feed skill usage
-- and history without pretending to be a harder progression.

create table if not exists public.exercise_skill_profiles (
  exercise_id text not null references public.exercise_catalog(id) on delete cascade,
  skill_id text not null references public.skill_catalog(id) on delete cascade,
  role text not null check (role in ('progression','supporting','prerequisite','alternative')),
  confidence numeric(4,3) not null check (confidence >= 0 and confidence <= 1),
  progression_level numeric(5,2),
  rationale text not null,
  primary key (exercise_id, skill_id)
);
alter table public.exercise_skill_profiles
  add column if not exists progression_level numeric(5,2);
alter table public.exercise_skill_profiles enable row level security;
drop policy if exists "exercise skill profiles read" on public.exercise_skill_profiles;
create policy "exercise skill profiles read" on public.exercise_skill_profiles
  for select to authenticated using (true);
grant select on public.exercise_skill_profiles to authenticated;

-- These are exercise-to-skill roles, not name-equality rung matches. The
-- catalog category, movement pattern, explicit skill tags, and movement family
-- determine which skills receive supporting statistics.
delete from public.exercise_skill_profiles;
with exercise_features as (
  select e.id, e.name, lower(e.name) as name_lc, e.category, e.movement_pattern,
    e.skill_tag, e.skill_tags,
    coalesce(array_agg(distinct c.category_id) filter (where c.category_id is not null), '{}'::text[]) as category_ids
  from public.exercise_catalog e
  left join public.exercise_catalog_categories c on c.exercise_id = e.id
  group by e.id, e.name, e.category, e.movement_pattern, e.skill_tag, e.skill_tags
), candidate_profiles as (
  select f.id exercise_id, 'planche'::text skill_id, 'supporting'::text role,
    case when f.name_lc ~ '(planche|maltese|victorian)' then 0.990 else 0.850 end confidence,
    case when f.name_lc ~ '(planche|maltese|victorian)' then 'Movement family identifies straight-arm planche or maltese work.' else 'Catalogued in planche progressions.' end rationale
  from exercise_features f where f.name_lc ~ '(planche|maltese|victorian)' or '07-planche-progressions' = any(f.category_ids)

  union all
  select f.id, 'pseudoplanche', 'supporting',
    case when f.name_lc ~ '(pseudo.?planche|planche.?lean)' then 0.980 else 0.650 end,
    case when f.name_lc ~ '(pseudo.?planche|planche.?lean)' then 'Movement directly trains forward-lean pressing.' else 'Pressing strength supports pseudo-planche work.' end
  from exercise_features f where f.name_lc ~ '(pseudo.?planche|planche.?lean)'
    or (f.movement_pattern = 'push' and f.category_ids && array['01-push-exercises','02-ring-push-exercises','03-dip-and-bar-push-exercises']::text[])

  union all
  select f.id, 'ninety', 'supporting',
    case when f.name_lc ~ '(90.?degree|ninety.?degree)' then 0.990 else 0.800 end,
    case when f.name_lc ~ '(90.?degree|ninety.?degree)' then 'Exercise is part of the 90-degree push-up family.' else 'Planche-lean pressing is a direct strength prerequisite.' end
  from exercise_features f where f.name_lc ~ '(90.?degree|ninety.?degree)'
    or f.name_lc ~ '(pseudo.?planche push.?up|planche.?lean push.?up)'

  union all
  select f.id, 'hspu', 'supporting',
    case when f.name_lc ~ '(handstand push.?up|hspu)' then 0.990 else 0.850 end,
    case when f.name_lc ~ '(handstand push.?up|hspu)' then 'Exercise is a handstand-press variation.' else 'Pike pressing builds the same vertical-press strength.' end
  from exercise_features f where f.name_lc ~ '(handstand push.?up|hspu|pike push.?up)'

  union all
  select f.id, 'ringdips', 'supporting',
    case when f.name_lc ~ '(ring.*dip|dip.*ring|ring support)' then 0.980 else 0.760 end,
    case when f.name_lc ~ '(ring.*dip|dip.*ring|ring support)' then 'Ring dip or support variation.' else 'Dip-pattern strength supports ring dips.' end
  from exercise_features f where f.name_lc ~ '(ring.*dip|dip.*ring|ring support)'
    or ('03-dip-and-bar-push-exercises' = any(f.category_ids) and f.name_lc ~ '(dip|support)')
    or ('02-ring-push-exercises' = any(f.category_ids) and f.name_lc ~ '(dip|support)')

  union all
  select f.id, 'muscleup', 'supporting',
    case when f.name_lc like '%muscle-up%' and f.name_lc not like '%ring%' then 0.990 else 0.780 end,
    case when f.name_lc like '%muscle-up%' and f.name_lc not like '%ring%' then 'Bar muscle-up or transition movement.' else 'High pulling or transition strength supports the bar muscle-up.' end
  from exercise_features f where (f.name_lc like '%muscle-up%' and f.name_lc not like '%ring%')
    or ('06-muscle-up-exercises' = any(f.category_ids) and f.name_lc not like '%ring%')
    or (f.category_ids && array['04-pull-exercises','05-ring-pull-exercises']::text[] and f.name_lc ~ '(explosive|chest.?to.?bar|high pull|false.?grip|transition)')

  union all
  select f.id, 'ringmuscleup', 'supporting',
    case when f.name_lc ~ '(ring.*muscle-up|ring.*transition|false.?grip.*ring)' then 0.990 else 0.820 end,
    case when f.name_lc ~ '(ring.*muscle-up|ring.*transition|false.?grip.*ring)' then 'Ring-specific transition or false-grip movement.' else 'Ring pulling or support contributes to ring muscle-up preparation.' end
  from exercise_features f where f.name_lc ~ '(ring.*muscle-up|ring.*transition|false.?grip.*ring)'
    or ('06-muscle-up-exercises' = any(f.category_ids) and f.name_lc like '%ring%')
    or (f.category_ids && array['02-ring-push-exercises','05-ring-pull-exercises']::text[] and f.name_lc ~ '(ring.*(dip|support|pull|row)|false.?grip)')

  union all
  select f.id, 'frontlever', 'supporting',
    case when f.name_lc like '%front lever%' then 0.990 else 0.720 end,
    case when f.name_lc like '%front lever%' then 'Exercise is a front-lever progression or variation.' else 'Horizontal pulling or active-hang strength supports front-lever control.' end
  from exercise_features f where f.name_lc like '%front lever%'
    or '08-front-lever-progressions' = any(f.category_ids)
    or (f.category_ids && array['04-pull-exercises','05-ring-pull-exercises']::text[] and f.name_lc ~ '(row|pull-up|pull-up|active hang|scapular)')

  union all
  select f.id, 'backlever', 'supporting',
    case when f.name_lc ~ '(back lever|skin the cat|german hang|hefesto)' then 0.990 else 0.800 end,
    case when f.name_lc ~ '(back lever|skin the cat|german hang|hefesto)' then 'Exercise belongs to the back-lever shoulder-extension family.' else 'Catalogued in back-lever progressions.' end
  from exercise_features f where f.name_lc ~ '(back lever|skin the cat|german hang|hefesto)'
    or '09-back-lever-progressions' = any(f.category_ids)

  union all
  select f.id, 'onearm', 'supporting',
    case when f.name_lc ~ '(one.?arm pull.?up|archer pull.?up|typewriter pull.?up|assisted one.?arm|weighted pull.?up)' then 0.950 else 0.700 end,
    case when f.name_lc ~ '(one.?arm pull.?up|archer pull.?up|typewriter pull.?up|assisted one.?arm|weighted pull.?up)'
      then 'Unilateral or loaded pulling variation directly supports one-arm pull-up capacity.'
      else 'Vertical or horizontal pulling volume contributes supporting strength for one-arm pulling.' end
  from exercise_features f
  where f.name_lc ~ '(one.?arm pull.?up|archer pull.?up|typewriter pull.?up|assisted one.?arm|weighted pull.?up)'
    or ((f.category_ids && array['04-pull-exercises','05-ring-pull-exercises']::text[]) and f.movement_pattern = 'pull')

  union all
  select f.id, 'handstand', 'supporting',
    case when f.name_lc like '%handstand%' then 0.990 else 0.700 end,
    case when f.name_lc like '%handstand%' then 'Exercise is a handstand balance or position variation.' else 'Wrist or overhead preparation supports handstand practice.' end
  from exercise_features f where f.name_lc like '%handstand%'
    or ('17-warm-up-and-mobility' = any(f.category_ids) and f.name_lc ~ '(wrist|shoulder|overhead)')

  union all
  select f.id, 'humanflag', 'supporting',
    case when f.name_lc like '%human flag%' then 0.990 else 0.800 end,
    case when f.name_lc like '%human flag%' then 'Exercise is a human-flag position or variation.' else 'Lateral trunk, pole-grip, or side-hang work supports human-flag control.' end
  from exercise_features f where f.name_lc like '%human flag%'
    or '11-human-flag-progressions' = any(f.category_ids)
    or f.name_lc ~ '(side plank|side hang|vertical pole grip|vertical flag)'

  union all
  select f.id, 'lsit', 'supporting',
    case when f.name_lc ~ '(l.?sit|v.?sit|compression)' then 0.990 else 0.720 end,
    case when f.name_lc ~ '(l.?sit|v.?sit|compression)' then 'Exercise is an L-sit, V-sit, or active-compression variation.' else 'Core or hip-flexion work supports L-sit compression.' end
  from exercise_features f where f.name_lc ~ '(l.?sit|v.?sit|compression)'
    or '12-l-sit-v-sit-and-compression' = any(f.category_ids)
    or f.name_lc ~ '(hanging (knee|leg) raise|lying leg raise|v-up)'

  union all
  select f.id, 'dragonflag', 'supporting',
    case when f.name_lc ~ '(dragon flag|hollow body)' then 0.990 else 0.700 end,
    case when f.name_lc ~ '(dragon flag|hollow body)' then 'Exercise is a dragon-flag or hollow-body progression.' else 'Anterior-core strength supports dragon-flag control.' end
  from exercise_features f where f.name_lc ~ '(dragon flag|hollow body|candlestick)'
    or '13-core-exercises' = any(f.category_ids)

  union all
  select f.id, 'pistol', 'supporting',
    case when f.name_lc ~ '(pistol|shrimp squat)' then 0.990 else 0.700 end,
    case when f.name_lc ~ '(pistol|shrimp squat)' then 'Exercise is a pistol or shrimp-squat variation.' else 'Squat, lunge, or single-leg strength supports pistol-squat capacity.' end
  from exercise_features f where '14-leg-exercises' = any(f.category_ids)
    or f.name_lc ~ '(pistol squat|shrimp squat)'

  union all
  select f.id, f.skill_tag, 'supporting', 0.900,
    'Explicit skill tag on the exercise catalog entry.'
  from exercise_features f join public.skill_catalog s on s.id = f.skill_tag
  where f.skill_tag is not null

  union all
  select f.id, tag.skill_id, 'supporting', 0.920,
    'Explicit skill relationship already assigned to this exercise in the library.'
  from exercise_features f
  cross join lateral unnest(coalesce(f.skill_tags, '{}'::text[])) as tag(skill_id)
  join public.skill_catalog s on s.id = tag.skill_id
), deduped_profiles as (
  select distinct on (exercise_id, skill_id) exercise_id, skill_id, role, confidence, rationale
  from candidate_profiles
  order by exercise_id, skill_id, confidence desc
)
insert into public.exercise_skill_profiles(exercise_id, skill_id, role, confidence, rationale)
select exercise_id, skill_id, role, confidence, rationale from deduped_profiles
on conflict (exercise_id, skill_id) do update set
  role = excluded.role, confidence = excluded.confidence, progression_level = null, rationale = excluded.rationale;

-- A mapped rung has the strongest relationship. This list is intentionally
-- driven by each user's actual ladder mapping, not by a movement-name guess.
insert into public.exercise_skill_profiles(exercise_id, skill_id, role, confidence, rationale)
select distinct step.exercise_id, step.skill_id, 'progression', 1.000,
  'Explicitly mapped to this user skill progression rung.'
from public.user_skill_steps step
where step.exercise_id is not null
on conflict (exercise_id, skill_id) do update set
  role = excluded.role, confidence = excluded.confidence, rationale = excluded.rationale;

-- Add the missing entry-level L-sit position so the first rung has a real
-- exercise identity and can be certified by a harder L-sit variation.
insert into public.exercise_catalog(
  id, name, metric, default_sets, default_reps, default_hold, rest_seconds, notes,
  skill_tag, sort, category, difficulty, equipment, primary_muscles, secondary_muscles,
  movement_pattern, exercise_type, skill_tags, instructions, instruction_steps,
  technique_cues, common_mistakes, safety_notes
)
select 'exc-' || substr(md5(lower('Foot-Supported L-Sit')), 1, 12), 'Foot-Supported L-Sit',
  'hold', 3, null, '10-20', 90, 'Use light foot support while building straight-arm support and compression.',
  'lsit', 1200, 'L-Sit, V-Sit and Compression', 'Beginner', array['Parallel bars or parallettes']::text[],
  array['Shoulders','Core','Hip flexors']::text[], array['Triceps']::text[], 'core', 'isometric', array['lsit']::text[],
  'Hold a tucked or partially extended L-sit with the feet lightly supported.',
  array[
    'Set your hands on stable bars or parallettes at hip width and press your shoulders down.',
    'Lift into a compact tuck while keeping your arms straight and chest tall.',
    'Rest your heels lightly on a box or the floor; use only enough support to keep your hips lifted.',
    'Brace your trunk, breathe steadily, and gradually reduce the foot pressure as the hold improves.'
  ]::text[],
  array['Keep shoulders away from ears.','Press evenly through both hands.','Reduce foot help gradually.']::text[],
  array['Shrugging or bending the elbows.','Pushing heavily through the feet instead of holding the body up.','Letting the hips drop or forcing a painful wrist position.']::text[],
  'Use stable equipment and stop if wrist or shoulder pain occurs.'
where not exists (select 1 from public.exercise_catalog e where lower(trim(e.name)) = lower('Foot-Supported L-Sit'))
on conflict (id) do nothing;

insert into public.exercise_catalog_categories(exercise_id, category_id, sort_index)
select e.id, '12-l-sit-v-sit-and-compression', 1200
from public.exercise_catalog e where lower(trim(e.name)) = lower('Foot-Supported L-Sit')
on conflict (exercise_id, category_id) do update set sort_index = excluded.sort_index;

-- The programme uses this named tuck-to-full drill; normalize its catalog
-- metadata and guide even when it was first created from the plan template.
insert into public.exercise_catalog(
  id, name, metric, default_sets, default_reps, default_hold, rest_seconds, notes,
  skill_tag, sort, category, difficulty, equipment, primary_muscles, secondary_muscles,
  movement_pattern, exercise_type, skill_tags, instructions, instruction_steps,
  technique_cues, common_mistakes, safety_notes
)
select 'exc-' || substr(md5(lower('L-sit (tuck to full)')), 1, 12), 'L-sit (tuck to full)',
  'hold', 3, null, '10-20', 90, 'Progress from a controlled tuck toward the extended L position.',
  'lsit', 1201, 'L-Sit, V-Sit and Compression', 'Intermediate', array['Parallel bars or parallettes']::text[],
  array['Shoulders','Core','Hip flexors']::text[], array['Triceps']::text[], 'core', 'isometric', array['lsit']::text[],
  'Use only the tuck-to-extension range that you can hold without losing shoulder or trunk position.',
  array[
    'Set your hands firmly on stable bars or parallettes and press the shoulders down.',
    'Lift into a compact tuck with elbows straight and ribs controlled.',
    'Extend the knees gradually toward the L-sit position while keeping the hips lifted.',
    'Return to the tuck with control; stop the set when the shoulders shrug or hips drop.'
  ]::text[],
  array['Keep elbows straight.','Push tall through the shoulders.','Extend only as far as you can control.']::text[],
  array['Dropping the hips while extending the legs.','Bending the elbows to hold the body up.','Swinging into the tuck or extension.']::text[],
  'Use stable equipment and stop if wrist or shoulder pain occurs.'
where not exists (select 1 from public.exercise_catalog e where lower(trim(e.name)) = lower('L-sit (tuck to full)'))
on conflict (id) do nothing;

update public.exercise_catalog set
  metric = 'hold', default_sets = 3, default_reps = null, default_hold = '10-20', rest_seconds = 90,
  category = 'L-Sit, V-Sit and Compression', difficulty = 'Intermediate', skill_tag = 'lsit',
  skill_tags = array['lsit']::text[], movement_pattern = 'core', exercise_type = 'isometric',
  instructions = 'Use only the tuck-to-extension range that you can hold without losing shoulder or trunk position.',
  instruction_steps = array[
    'Set your hands firmly on stable bars or parallettes and press the shoulders down.',
    'Lift into a compact tuck with elbows straight and ribs controlled.',
    'Extend the knees gradually toward the L-sit position while keeping the hips lifted.',
    'Return to the tuck with control; stop the set when the shoulders shrug or hips drop.'
  ]::text[],
  technique_cues = array['Keep elbows straight.','Push tall through the shoulders.','Extend only as far as you can control.']::text[],
  common_mistakes = array['Dropping the hips while extending the legs.','Bending the elbows to hold the body up.','Swinging into the tuck or extension.']::text[],
  safety_notes = 'Use stable equipment and stop if wrist or shoulder pain occurs.'
where lower(trim(name)) = lower('L-sit (tuck to full)');

insert into public.exercise_catalog_categories(exercise_id, category_id, sort_index)
select e.id, '12-l-sit-v-sit-and-compression', 1201
from public.exercise_catalog e where lower(trim(e.name)) = lower('L-sit (tuck to full)')
on conflict (exercise_id, category_id) do update set sort_index = excluded.sort_index;

-- Repair the dragon-flag family and fill its missing progression identities.
insert into public.exercise_catalog(
  id, name, metric, default_sets, default_reps, default_hold, rest_seconds, notes,
  skill_tag, sort, category, difficulty, equipment, primary_muscles, secondary_muscles,
  movement_pattern, exercise_type, skill_tags, instructions, instruction_steps,
  technique_cues, common_mistakes, safety_notes
)
select 'exc-' || substr(md5(lower(v.name)), 1, 12), v.name, 'hold', 3, null, '5-10', 120,
  'Use a controlled lever length that keeps the trunk rigid.', 'dragonflag', v.sort,
  'Core Exercises', v.difficulty, array['Bench or stable anchor']::text[],
  array['Core','Lats','Shoulders']::text[], array['Glutes']::text[], 'core', 'isometric', array['dragonflag']::text[],
  v.instructions, v.instruction_steps, v.technique_cues, v.common_mistakes,
  'Anchor securely, use a range you can control, and stop if the lower back or shoulders hurt.'
from (values
  ('Straddle Dragon Flag', 1281, 'Advanced', 'Hold the straddle lever with the pelvis tucked and trunk rigid.',
    array['Brace on a secure bench or anchor and establish a stable shoulder position.','Lift into a straddle lever with both legs extended apart.','Keep ribs down and hips aligned; shorten the lever if the low back arches.','Breathe behind the brace and exit with control.']::text[],
    array['Keep the hips level.','Use a controlled straddle width.','Shorten the lever before form breaks.']::text[],
    array['Arching the lower back.','Using momentum to enter or exit.','Opening the straddle wider than trunk control allows.']::text[]),
  ('Single-Leg Dragon Flag', 1282, 'Advanced', 'Extend one leg while keeping the other tucked to reduce the full-lever demand.',
    array['Secure the upper-body anchor and brace before lifting.','Keep one knee tucked while extending the other leg.','Maintain a straight trunk line and switch sides only if both sides stay controlled.','Lower or hold only through the range you can own.']::text[],
    array['Keep the tucked knee close.','Keep hips level as the leg extends.','Use the same range on both sides.']::text[],
    array['Letting the extended leg pull the hips into an arch.','Twisting to one side.','Forcing the straight leg lower than control allows.']::text[])
) as v(name, sort, difficulty, instructions, instruction_steps, technique_cues, common_mistakes)
where not exists (select 1 from public.exercise_catalog e where lower(trim(e.name)) = lower(v.name))
on conflict (id) do nothing;

insert into public.exercise_catalog_categories(exercise_id, category_id, sort_index)
select e.id, '13-core-exercises', e.sort - 1200
from public.exercise_catalog e
where lower(trim(e.name)) in ('straddle dragon flag','single-leg dragon flag')
on conflict (exercise_id, category_id) do update set sort_index = excluded.sort_index;

-- These aliases bind ladder labels to canonical exercise IDs once. Workout
-- matching after that uses the directed progression graph, not fuzzy name
-- similarity. The transition drill sits above tuck L-sit and below one-leg.
insert into public.skill_step_exercise_aliases(skill_id, step_index, exercise_name) values
  ('lsit', 0, 'Foot-Supported L-Sit'),
  ('lsit', 1, 'L-sit (tuck to full)'),
  ('dragonflag', 0, 'Hollow Body Hold'),
  ('dragonflag', 1, 'Tuck Dragon Flag Negative'),
  ('dragonflag', 1, 'Negative Dragon Flag'),
  ('dragonflag', 1, 'Dragon Flag Negatives'),
  ('dragonflag', 2, 'Tuck Dragon Flag'),
  ('dragonflag', 3, 'Straddle Dragon Flag'),
  ('dragonflag', 4, 'Single-Leg Dragon Flag'),
  ('dragonflag', 5, 'Full Dragon Flag')
on conflict do nothing;

update public.user_skill_steps step set exercise_id = public.resolve_skill_step_exercise(step.skill_id, step.step_index, step.label)
where step.exercise_id is null;
update public.user_skill_steps step set exercise_id = exercise.id
from public.exercise_catalog exercise
where step.skill_id = 'lsit' and step.step_index = 0
  and lower(trim(step.label)) in ('foot-supported l-sit','foot supported l-sit')
  and lower(trim(exercise.name)) = 'foot-supported l-sit';
update public.user_skill_steps step set exercise_id = exercise.id
from public.exercise_catalog exercise
where step.skill_id = 'lsit' and step.step_index = 1
  and lower(trim(step.label)) = 'tuck l-sit'
  and lower(trim(exercise.name)) = 'tuck l-sit';

-- Include new catalog nodes and any newly resolved user ladder nodes in the
-- profile index before rebuilding the API-facing relationship tables.
insert into public.exercise_skill_profiles(exercise_id, skill_id, role, confidence, rationale)
select e.id, 'lsit', 'supporting', 1.000, 'L-sit family movement; progression level is established by directed links.'
from public.exercise_catalog e where lower(trim(e.name)) in ('foot-supported l-sit','l-sit (tuck to full)')
on conflict (exercise_id, skill_id) do update set role = excluded.role, confidence = excluded.confidence, rationale = excluded.rationale;
insert into public.exercise_skill_profiles(exercise_id, skill_id, role, confidence, rationale)
select e.id, 'dragonflag', 'supporting', 1.000, 'Dragon-flag progression family movement.'
from public.exercise_catalog e where lower(trim(e.name)) in ('straddle dragon flag','single-leg dragon flag')
on conflict (exercise_id, skill_id) do update set role = excluded.role, confidence = excluded.confidence, rationale = excluded.rationale;
insert into public.exercise_skill_profiles(exercise_id, skill_id, role, confidence, rationale)
select distinct step.exercise_id, step.skill_id, 'progression', 1.000,
  'Explicitly mapped to this user skill progression rung.'
from public.user_skill_steps step where step.exercise_id is not null
on conflict (exercise_id, skill_id) do update set role = excluded.role, confidence = excluded.confidence, rationale = excluded.rationale;

-- The library API and workout synchronizer consume these normalized links.
delete from public.exercise_catalog_skills;
insert into public.exercise_catalog_skills(exercise_id, skill_id, relationship_type)
select exercise_id, skill_id,
  case when role = 'prerequisite' then 'prerequisite' else 'supporting' end
from public.exercise_skill_profiles
on conflict (exercise_id, skill_id, relationship_type) do nothing;

update public.exercise_catalog e set
  skill_tags = coalesce((select array_agg(profile.skill_id order by profile.confidence desc, profile.skill_id)
    from public.exercise_skill_profiles profile where profile.exercise_id = e.id), '{}'::text[]),
  skill_tag = (select profile.skill_id from public.exercise_skill_profiles profile
    where profile.exercise_id = e.id order by (profile.role = 'progression') desc, profile.confidence desc, profile.skill_id limit 1);

-- Remove the reversed dragon-flag edge from the earlier seed, then persist the
-- easier-to-harder chain used to credit all lower rungs from a harder hold.
delete from public.exercise_relationships easier_wrong
using public.exercise_catalog source, public.exercise_catalog target
where easier_wrong.source_exercise_id = source.id and easier_wrong.target_exercise_id = target.id
  and easier_wrong.relationship_type = 'progression'
  and lower(trim(source.name)) = 'tuck dragon flag'
  and lower(trim(target.name)) = 'negative dragon flag';

with progression(source_name, target_name, note) as (values
  ('Foot-Supported L-Sit','Tuck L-Sit','Reduce foot support, then hold the tuck with straight arms.'),
  ('Tuck L-Sit','L-sit (tuck to full)','Progress from a compact tuck toward the extended L position.'),
  ('Tuck L-Sit','One-Leg L-Sit','Extend one leg while keeping the shoulders depressed.'),
  ('One-Leg L-Sit','Full L-Sit','Extend both legs while maintaining compression.'),
  ('Full L-Sit','L-Sit to V-Sit Raise','Increase active compression and leg height.'),
  ('L-Sit to V-Sit Raise','V-Sit','Raise the legs above hip height with control.'),
  ('Hollow Body Hold','Negative Dragon Flag','Transfer hollow-body control to a short controlled eccentric.'),
  ('Negative Dragon Flag','Tuck Dragon Flag','Build the tucked dragon-flag movement after controlling the descent.'),
  ('Tuck Dragon Flag','Straddle Dragon Flag','Lengthen the lever while the legs stay separated.'),
  ('Straddle Dragon Flag','Single-Leg Dragon Flag','Increase unilateral lever demand while keeping the trunk rigid.'),
  ('Single-Leg Dragon Flag','Full Dragon Flag','Close the legs only after the longer lever is controlled.')
)
insert into public.exercise_relationships(id, source_exercise_id, target_exercise_id, relationship_type, notes)
select 'rel-' || substr(md5('progression|' || lower(p.source_name) || '|' || lower(p.target_name)), 1, 12),
  source.id, target.id, 'progression', p.note
from progression p
join public.exercise_catalog source on lower(trim(source.name)) = lower(trim(p.source_name))
join public.exercise_catalog target on lower(trim(target.name)) = lower(trim(p.target_name))
where source.id <> target.id
on conflict (source_exercise_id, target_exercise_id, relationship_type) do update set notes = excluded.notes;

-- Rebuild the progression roles after adding the corrected L-sit and
-- dragon-flag edges in this migration.
with recursive harder_edges(easier_id, harder_id) as (
  select relation.source_exercise_id, relation.target_exercise_id
  from public.exercise_relationships relation
  where relation.relationship_type in ('progression','harder_variation','prerequisite')
  union
  select relation.target_exercise_id, relation.source_exercise_id
  from public.exercise_relationships relation
  where relation.relationship_type in ('easier_variation','regression')
), rung_reach(skill_id, exercise_id) as (
  select step.skill_id, step.exercise_id
  from public.user_skill_steps step where step.exercise_id is not null
  union
  select reach.skill_id, edge.harder_id
  from rung_reach reach join harder_edges edge on edge.easier_id = reach.exercise_id
)
insert into public.exercise_skill_profiles as current_profile(exercise_id, skill_id, role, confidence, rationale)
select distinct reach.exercise_id, reach.skill_id, 'progression', 0.980,
  'Directed harder-variation path from a mapped rung; meeting its target can satisfy easier rungs.'
from rung_reach reach
join public.exercise_skill_profiles profile on profile.exercise_id = reach.exercise_id and profile.skill_id = reach.skill_id
on conflict (exercise_id, skill_id) do update set
  role = excluded.role, confidence = greatest(current_profile.confidence, excluded.confidence), rationale = excluded.rationale;

-- Give catalog variations a skill-specific progression rank. The rank is
-- deliberately separate for each skill: a push-up can support several skills
-- without becoming a ladder rung for any of them. Only named, biomechanically
-- direct variations receive a rank; broad accessories stay supporting-only.
with ranked_patterns(skill_id, progression_level, priority, name_pattern, rationale) as (values
  ('planche',0.00,1,'(planche lean|wide planche lean)','Straight-arm forward lean is the entry planche loading rung.'),
  ('planche',1.00,2,'(frog stand|crow stand|straight-arm frog)','Balanced frog or crow support precedes the tuck planche.'),
  ('planche',1.50,3,'band-assisted planche','Assistance reduces the full planche lever.'),
  ('planche',2.00,4,'^tuck planche$','Compact tuck planche position.'),
  ('planche',3.00,5,'advanced tuck planche','Longer lever than the compact tuck.'),
  ('planche',3.50,6,'(half-lay planche|one-leg planche)','Partially extended planche lever.'),
  ('planche',4.00,7,'straddle planche','Extended straddle planche lever.'),
  ('planche',5.00,8,'full planche( hold)?$','Straight body planche hold.'),
  ('planche',2.50,9,'^tuck planche push.?up$','Dynamic pressing with a compact planche lever.'),
  ('planche',3.50,10,'advanced tuck planche push.?up','Dynamic pressing with the advanced tuck lever.'),
  ('planche',4.50,11,'straddle planche push.?up','Dynamic pressing with a straddle lever.'),
  ('planche',6.00,12,'full planche push.?up','Full-lever planche pressing.'),
  ('planche',3.00,13,'planche raise','Dynamic planche strength through a controlled range.'),
  ('planche',5.50,14,'(maltese|victorian)','Straight-arm skills with demands beyond a full planche.'),
  ('planche',6.00,15,'planche 360|planche to maltese lean|tuck maltese|maltese progression','Advanced planche or maltese variation.'),
  ('planche',6.50,16,'full maltese|full victorian','Straight-arm lever beyond full planche.'),

  ('pseudoplanche',0.00,1,'(protracted plank|planche lean)','Entry straight-arm protraction and forward-lean control.'),
  ('pseudoplanche',1.00,2,'pseudo.?planche hold','Static pseudo-planche lean hold.'),
  ('pseudoplanche',2.00,3,'^pseudo.?planche push.?up$','Partial-lean pseudo-planche push-up.'),
  ('pseudoplanche',3.00,4,'deep pseudo.?planche push.?up','Increased pseudo-planche push-up range.'),
  ('pseudoplanche',4.00,5,'feet.?elevated pseudo.?planche','Elevated feet increase forward-lean load.'),
  ('pseudoplanche',5.00,6,'full.?lean pseudo.?planche','Full-lean pseudo-planche push-up.'),

  ('ninety',0.00,1,'^pseudo.?planche push.?up$','Base bent-arm planche-lean strength.'),
  ('ninety',1.00,2,'deep pseudo.?planche push.?up','Greater depth in the bent-arm lean.'),
  ('ninety',2.00,3,'planche.?lean push.?up','Greater forward lean through the push-up.'),
  ('ninety',3.00,4,'tuck 90.?degree','Compact 90-degree bent-arm position.'),
  ('ninety',4.00,5,'straddle 90.?degree','Straddle lever in the 90-degree push-up.'),
  ('ninety',5.00,6,'full 90.?degree','Full 90-degree push-up variation.'),

  ('hspu',0.00,1,'^pike push.?up$','Pike push-up is the entry vertical pressing variation.'),
  ('hspu',1.00,2,'feet.?elevated pike push.?up','Elevated pike increases shoulder loading.'),
  ('hspu',2.00,3,'(wall hspu negative|handstand push.?up negative)','Controlled eccentric toward a wall handstand push-up.'),
  ('hspu',3.00,4,'(wall hspu|wall.?assisted handstand push.?up|chest.?to.?wall handstand push.?up|back.?to.?wall handstand push.?up)','Full-range wall-assisted vertical press.'),
  ('hspu',4.00,5,'deficit.*(hspu|handstand push.?up)','Increased range deficit wall press.'),
  ('hspu',5.00,6,'freestanding handstand push.?up','Unsupported handstand push-up.'),

  ('ringdips',0.00,1,'parallel.?bar dip|parallel bar dips','Stable dip foundation.'),
  ('ringdips',1.00,2,'ring support hold','Static support on unstable rings.'),
  ('ringdips',2.00,3,'(ring.*turn.?out support|rto support)','Externally rotated ring support.'),
  ('ringdips',3.00,4,'(ring dip negative|negative ring dip)','Controlled eccentric ring dip.'),
  ('ringdips',4.00,5,'^ring dips?$|^ring dip$','Full repetition on rings.'),
  ('ringdips',5.00,6,'(ring rto dip|ring dips turned out|turned.?out ring dip)','Ring dip with external rotation.'),
  ('ringdips',6.00,7,'weighted ring dip','Ring dip with added external load.'),

  ('muscleup',0.00,1,'explosive pull.?up','Explosive vertical pull foundation.'),
  ('muscleup',1.00,2,'chest.?to.?bar pull.?up','High strict pull before the turnover.'),
  ('muscleup',2.00,3,'(false.?grip hang.*pull|false.?grip pull.?up)','False-grip pull strength.'),
  ('muscleup',3.00,4,'(transition negative|negative muscle.?up)','Controlled transition eccentric.'),
  ('muscleup',4.00,5,'(low.?bar.*muscle.?up|jumping muscle.?up|assisted muscle.?up transition)','Assisted turnover practice.'),
  ('muscleup',5.00,6,'^bar muscle.?up$','Full bar muscle-up.'),
  ('muscleup',6.00,7,'strict bar muscle.?up','Strict bar muscle-up without momentum.'),

  ('ringmuscleup',0.00,1,'(ring support hold|ring turn.?out support)','Stable top support on rings.'),
  ('ringmuscleup',1.00,2,'false.?grip ring row','Horizontal false-grip pulling.'),
  ('ringmuscleup',2.00,3,'false.?grip ring pull.?up','Vertical false-grip pulling.'),
  ('ringmuscleup',3.00,4,'^ring dips?$|^ring dip$','Ring dip strength for the turnover finish.'),
  ('ringmuscleup',4.00,5,'(ring transition negative|negative ring muscle.?up)','Controlled ring-transition eccentric.'),
  ('ringmuscleup',5.00,6,'(banded|jumping|assisted).*ring muscle.?up|low.?ring muscle.?up|^ring muscle.?up$','Assisted or controlled ring transition.'),
  ('ringmuscleup',6.00,7,'^strict ring muscle.?up$','Full strict ring muscle-up.'),

  ('frontlever',0.00,1,'tuck front lever','Compact front-lever hold.'),
  ('frontlever',1.00,2,'advanced tuck front lever','Longer front-lever tuck.'),
  ('frontlever',2.00,3,'one.?leg front lever','Single extended leg.'),
  ('frontlever',3.00,4,'straddle front lever','Straddle front-lever position.'),
  ('frontlever',4.00,5,'half.?lay front lever','Nearly straight front-lever body line.'),
  ('frontlever',5.00,6,'full front lever','Full front-lever position.'),
  ('frontlever',6.00,7,'one.?arm.*front lever','Unilateral front-lever variation.'),

  ('backlever',0.00,1,'(skin the cat|german hang preparation)','Shoulder-extension entry and controlled inversion.'),
  ('backlever',1.00,2,'german hang','Supported German-hang position.'),
  ('backlever',2.00,3,'tuck back lever','Compact back-lever position.'),
  ('backlever',3.00,4,'advanced tuck back lever','Longer back-lever tuck.'),
  ('backlever',4.00,5,'(half.?lay|one.?leg) back lever','Partially extended back-lever position.'),
  ('backlever',5.00,6,'straddle back lever','Straddle back-lever position.'),
  ('backlever',6.00,7,'full back lever','Full back-lever position.'),
  ('backlever',7.00,8,'one.?arm.*back lever','Unilateral back-lever variation.'),

  ('onearm',0.00,1,'weighted pull.?up','Weighted strict pulling base.'),
  ('onearm',1.00,2,'archer pull.?up','Asymmetric assisted pulling.'),
  ('onearm',2.00,3,'typewriter pull.?up','Side-to-side unilateral pull.'),
  ('onearm',3.00,4,'(assisted one.?arm pull.?up|one.?arm pull.?up.*(band|assisted))','Assisted one-arm pulling.'),
  ('onearm',4.00,5,'one.?arm pull.?up negative','Unilateral eccentric pull.'),
  ('onearm',5.00,6,'^one.?arm pull.?up$','Full one-arm pull-up.'),

  ('handstand',0.00,1,'(wrist prep.*wall plank|wall plank|wrist warm.?up)','Wrist and shoulder preparation with a wall support base.'),
  ('handstand',1.00,2,'(wall handstand|chest.?to.?wall handstand|back.?to.?wall handstand)','Wall-supported inverted line.'),
  ('handstand',2.00,3,'(handstand kick.?up|kick.?up to wall)','Controlled entry to the wall.'),
  ('handstand',3.00,4,'(heel.?pull|toe.?pull|wall shoulder tap)','Brief balance away from wall support.'),
  ('handstand',4.00,5,'(freestanding handstand|freestanding balance)','Unsupported handstand balance.'),
  ('handstand',5.00,6,'(handstand walking|handstand walk|handstand turns)','Dynamic freestanding handstand control.'),

  ('humanflag',0.00,1,'(support press hold|side hang|vertical pole grip)','Grip and support foundation for the flag.'),
  ('humanflag',1.00,2,'vertical flag','Vertical body-line flag position.'),
  ('humanflag',2.00,3,'chamber hold','Compact chambered flag position.'),
  ('humanflag',3.00,4,'tuck human flag','Tucked horizontal flag.'),
  ('humanflag',3.50,5,'one.?leg human flag','Partially extended human flag.'),
  ('humanflag',4.00,6,'straddle human flag','Straddle human flag.'),
  ('humanflag',5.00,7,'full human flag','Full human flag position.'),
  ('humanflag',5.50,8,'(human flag negative|human flag pull)','Dynamic flag strength beyond static support.'),

  ('lsit',0.00,1,'(foot.?supported l.?sit|parallel bar support hold)','Supported straight-arm compression base.'),
  ('lsit',1.00,2,'tuck l.?sit','Tucked L-sit.'),
  ('lsit',1.50,3,'l.?sit \(tuck to full\)','Transition from tuck toward the extended L position.'),
  ('lsit',2.00,4,'one.?leg l.?sit','One-leg extension.'),
  ('lsit',3.00,5,'(full l.?sit|floor l.?sit|parallel bar l.?sit|l.?sit on parallettes|ring l.?sit)( hold)?$','Full L-sit position.'),
  ('lsit',3.50,6,'advanced l.?sit','Advanced compression beyond the full L-sit.'),
  ('lsit',4.00,7,'(l.?sit to v.?sit raise|l.?sit pull.?up)','Dynamic compression and pulling from L-sit.'),
  ('lsit',5.00,8,'v.?sit','V-sit position.'),
  ('lsit',5.50,9,'manna progression','Advanced straight-arm compression balance.'),

  ('dragonflag',0.00,1,'(hollow body hold|hollow body rock)','Hollow-body trunk control.'),
  ('dragonflag',1.00,2,'(negative dragon flag|tuck dragon flag negative)','Controlled dragon-flag eccentric.'),
  ('dragonflag',2.00,3,'^tuck dragon flag$','Tucked dragon-flag hold or repetition.'),
  ('dragonflag',3.00,4,'straddle dragon flag','Straddle lever variation.'),
  ('dragonflag',4.00,5,'single.?leg dragon flag','One-leg extended lever.'),
  ('dragonflag',5.00,6,'^(full )?dragon flag$|^full dragon flag$','Full dragon-flag variation.'),

  ('pistol',0.00,1,'(^box pistol squat$|^assisted pistol squat$|box squat.*assisted)','Assisted single-leg squat entry.'),
  ('pistol',1.00,2,'deep squat hold','Deep squat mobility and strength foundation.'),
  ('pistol',2.00,3,'elevated pistol','Assisted pistol range.'),
  ('pistol',3.00,4,'rolling pistol','Controlled floor transition toward a pistol.'),
  ('pistol',4.00,5,'(band|trx).*(assisted )?pistol|assisted pistol.*(band|trx)','Band or suspension-assisted pistol.'),
  ('pistol',4.50,6,'negative pistol squat','Controlled single-leg eccentric toward a full pistol.'),
  ('pistol',5.00,7,'^pistol squat$','Full pistol squat.')
), matched_ranks as (
  select distinct on (exercise.id, ranked.skill_id)
    exercise.id as exercise_id, ranked.skill_id, ranked.progression_level, ranked.rationale
  from public.exercise_catalog exercise
  join ranked_patterns ranked on lower(exercise.name) ~ ranked.name_pattern
  order by exercise.id, ranked.skill_id, ranked.priority
)
insert into public.exercise_skill_profiles as current_profile
  (exercise_id, skill_id, role, confidence, progression_level, rationale)
select exercise_id, skill_id, 'progression', 0.990, progression_level, rationale
from matched_ranks
on conflict (exercise_id, skill_id) do update set
  role = excluded.role,
  confidence = greatest(current_profile.confidence, excluded.confidence),
  progression_level = excluded.progression_level,
  rationale = excluded.rationale;

-- Publish newly propagated progression reasons to exercise detail pages.
insert into public.exercise_catalog_skills(exercise_id, skill_id, relationship_type)
select profile.exercise_id, profile.skill_id, 'supporting'
from public.exercise_skill_profiles profile
on conflict (exercise_id, skill_id, relationship_type) do nothing;

update public.exercise_catalog exercise set
  skill_tags = coalesce((
    select array_agg(profile.skill_id order by (profile.role = 'progression') desc, profile.confidence desc, profile.skill_id)
    from public.exercise_skill_profiles profile where profile.exercise_id = exercise.id
  ), '{}'::text[]),
  skill_tag = (
    select profile.skill_id from public.exercise_skill_profiles profile
    where profile.exercise_id = exercise.id
    order by (profile.role = 'progression') desc, profile.confidence desc, profile.skill_id
    limit 1
  );

-- Rebuild previously synced workout history in small application batches.
-- Normalize any gaps from earlier versions where a later completed rung did
-- not also mark the easier preceding rungs complete.
with completion_frontier as (
  select user_id, skill_id, max(step_index) filter (where completed) as highest_completed
  from public.user_skill_steps
  group by user_id, skill_id
)
update public.user_skill_steps step
set completed = true, completed_at = coalesce(step.completed_at, now())
from completion_frontier frontier
where step.user_id = frontier.user_id and step.skill_id = frontier.skill_id
  and frontier.highest_completed is not null and step.step_index <= frontier.highest_completed
  and not step.completed;

with skill_progress as (
  select user_id, skill_id, count(*)::integer as total,
    count(*) filter (where completed)::integer as completed_count,
    coalesce(min(step_index) filter (where not completed), count(*)::integer) as next_step
  from public.user_skill_steps
  group by user_id, skill_id
)
update public.user_skills skill set
  cur_step = progress.next_step,
  pct = case when progress.total = 0 then 0 else round(progress.completed_count * 100.0 / progress.total)::integer end
from skill_progress progress
where skill.user_id = progress.user_id and skill.skill_id = progress.skill_id;

update public.workout_logs set skill_synced_at = null where skill_synced_at is not null;

do $$
declare catalog_count integer; profiled_count integer; pair_count integer; ranked_count integer;
begin
  select count(*) into catalog_count from public.exercise_catalog;
  select count(distinct exercise_id) into profiled_count from public.exercise_skill_profiles;
  select count(*) into pair_count from public.exercise_skill_profiles;
  select count(*) into ranked_count from public.exercise_skill_profiles where progression_level is not null;
  raise notice 'Skill relationships applied to % of % catalog exercises, with % ranked progression variations across % exercise-skill pairs.', profiled_count, catalog_count, ranked_count, pair_count;
end $$;

-- 27_exercise_visual_media.sql
alter table public.exercise_catalog
  add column if not exists gif_url text,
  add column if not exists video_poster_url text,
  add column if not exists media_source_url text,
  add column if not exists media_license text;

alter table public.user_plan_exercises
  add column if not exists gif_url text,
  add column if not exists video_url text,
  add column if not exists video_poster_url text;

grant select, update on public.exercise_catalog to service_role;


-- 28_user_exercise_media.sql
-- Personal exercise-media overrides. Uploaded demonstrations are reused by
-- this user anywhere the shared exercise catalog is rendered.
create table if not exists public.user_exercise_media (
  user_id uuid not null references auth.users(id) on delete cascade,
  exercise_id text not null references public.exercise_catalog(id) on delete cascade,
  image_url text,
  image_path text,
  gif_url text,
  gif_path text,
  video_url text,
  video_path text,
  updated_at timestamptz not null default now(),
  primary key (user_id, exercise_id),
  constraint user_exercise_media_has_media check (
    image_url is not null or gif_url is not null or video_url is not null
  )
);

alter table public.user_exercise_media enable row level security;
drop policy if exists "users manage own exercise media" on public.user_exercise_media;
create policy "users manage own exercise media" on public.user_exercise_media
  for all to authenticated
  using (user_id = auth.uid())
  with check (user_id = auth.uid());
grant select, insert, update, delete on public.user_exercise_media to authenticated;

create index if not exists user_exercise_media_exercise_idx
  on public.user_exercise_media (exercise_id);

-- Reuse the existing public exercise-images bucket for user-owned media.
-- The existing bucket policies scope writes to the user's first path segment.
update storage.buckets
set file_size_limit = 41943040,
    allowed_mime_types = array['image/jpeg','image/png','image/webp','image/gif','video/mp4','video/webm']
where id = 'exercise-images';

-- 29_exercise_media_gallery.sql
-- Multiple personal visual references per exercise for the detail gallery.
alter table public.user_exercise_media
  add column if not exists media_items jsonb not null default '[]'::jsonb;

-- Preserve uploads made before the gallery was introduced.
update public.user_exercise_media as stored
set media_items = coalesce((
  select jsonb_agg(jsonb_build_object(
    'id', gen_random_uuid()::text,
    'kind', item.kind,
    'url', item.url,
    'path', item.path,
    'created_at', stored.updated_at
  ) order by item.kind)
  from (values
    ('image', stored.image_url, stored.image_path),
    ('gif', stored.gif_url, stored.gif_path),
    ('video', stored.video_url, stored.video_path)
  ) as item(kind, url, path)
  where item.url is not null
), '[]'::jsonb)
where stored.media_items = '[]'::jsonb
  and (stored.image_url is not null or stored.gif_url is not null or stored.video_url is not null);
