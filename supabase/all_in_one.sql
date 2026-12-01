-- ==========================================================================
-- all_in_one.sql  —  AUTO-GENERATED (schema/00-22 + seed/01-07, in order).
-- Paste this whole file into the Supabase dashboard SQL editor and Run.
-- Re-running is safe (idempotent). Do NOT edit here; edit sources & regenerate.
-- ==========================================================================


-- ===== schema/00_extensions.sql =====

-- ============================================================================
-- 00_extensions.sql — extensions + shared helper functions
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
-- 01_auth_profiles.sql — login / identity / settings / athlete profile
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
-- 02_catalog_exercises.sql — GLOBAL catalogs (shared, read-only to users)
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
-- 03_catalog_skills.sql — GLOBAL skill catalog + progression ladders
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
  target_reps   text,
  target_hold   text,
  notes         text,
  skipped       boolean not null default false,
  primary key (user_id, id),
  foreign key (user_id, log_id)
    references public.workout_logs (user_id, id) on delete cascade
);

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


-- ===== schema/10_metrics.sql =====

-- ============================================================================
-- 10_metrics.sql — PER-USER progress tracker entries (+ custom metric defs)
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
-- 11_nutrition.sql — PER-USER diet: targets, custom foods, meals, water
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


-- ===== schema/13_recovery.sql =====

-- ============================================================================
-- 13_recovery.sql — PER-USER recovery log (one entry per day, with history)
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
-- 14_programme.sql — PER-USER 12-week programme progress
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
-- 15_roadmap.sql — PER-USER long-term roadmap milestone state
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


-- ===== schema/17_provisioning.sql =====

-- ============================================================================
-- 17_provisioning.sql — seed a brand-new user's own data from the catalogs
-- Call once at onboarding:  select public.seed_user_defaults(auth.uid());
-- (exposed to the backend via RPC). Idempotent — safe to call again.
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

  -- NOTE: baselines are intentionally EMPTY here — they are the user's own
  -- onboarding input, not canned defaults. Seeding fake values ('8-10 strict',
  -- '120' handstand, '10 km in 50-60 min', …) made the dashboard show made-up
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
-- 18_plan_sections.sql — day SECTIONS (Warm-up / Skill / Core…) + exercise images
-- Turns the flat plan into: day → sections[] → exercises[], fully editable,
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
-- own folder — files are stored under "<auth.uid()>/<filename>".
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


-- ===== schema/19_grants.sql =====

-- ============================================================================
-- 19_grants.sql — role privileges for the API (the `authenticated` role)
-- Tables created via the SQL editor are NOT auto-granted to Supabase's
-- anon/authenticated roles, which causes "permission denied for table …"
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


-- ===== schema/20_cycle_keys.sql =====

-- ============================================================================
-- 20_cycle_keys.sql — allow arbitrary plan-day keys (10-day rotating cycle)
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
-- 21_admin_usage.sql — cross-user USAGE dashboard aggregation
-- A SECURITY DEFINER function that bypasses RLS to return one summary row per
-- user (workouts, training days, push/pull/legs reps, cardio, skills, PRs,
-- recovery). The app currently has NO admin/user role split — every signed-in
-- user is effectively an admin — so this is callable by any authenticated user.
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
    select user_id,
           count(distinct date)  as days,
           array_agg(distinct date) as dates
    from day_completions group by user_id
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
-- admin_user_day_detail(target) — per-day / per-exercise completion for ONE
-- user. For every plan day (day-01…) it returns the day's exercises and, for
-- each, whether that user has ever completed it (via day_completions ticks),
-- how many times, and the last date — plus how many of the day's exercises are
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
  sess as (
    select day_key, count(*) as cnt, max(date) as last_date
    from workout_logs where user_id = target group by day_key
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
    'exercises', coalesce(pde.exercises, '[]'::jsonb)
  ) order by d.sort, d.key), '[]'::jsonb)
  into result
  from user_plan_days d
  left join per_day_ex pde on pde.day_key = d.key
  left join sess s         on s.day_key   = d.key
  where d.user_id = target;

  return result;
end;
$$;

revoke all on function public.admin_user_day_detail(uuid) from public, anon;
grant execute on function public.admin_user_day_detail(uuid) to authenticated;


-- ===== schema/22_delete_account.sql =====

-- ============================================================================
-- 22_delete_account.sql — self-service account deletion
-- Deleting a row from auth.users cascades to every per-user public table
-- (they all `references auth.users(id) on delete cascade`). The cookie/anon
-- client cannot touch auth.users, so this SECURITY DEFINER function lets a
-- signed-in user delete ONLY their own account (auth.uid()).
-- NOTE: uploaded exercise images are NOT removed here — Supabase blocks raw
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


-- ===== seed/01_equipment_objectives.sql =====

-- ============================================================================
-- seed/01_equipment_objectives.sql — onboarding option lists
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
-- seed/02_skills.sql — skill catalog + progression ladders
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
-- seed/03_foods.sql — baseline food database + quick-add foods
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
  ('qf-2','Idli × 3 with sambar','carb','3 idli',300,10,58,3,true,102),
  ('qf-3','Egg bhurji × 3 eggs','protein','3 eggs',280,20,3,21,true,103),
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
-- seed/04_metrics.sql — metric categories + metric definitions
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
-- seed/05_programme_and_milestones.sql — 12-week scaffold + roadmap milestones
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
-- seed/06_plan_template.sql — default 10-DAY ROTATING CYCLE (days + exercises)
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
  -- Day 1 — Pull Strength
  ('pt-d01-01','day-01',1,'Dead hang','hold',3,null,'15-30',60,'Warm-up - build grip',null),
  ('pt-d01-02','day-01',2,'Scapular pull-ups','reps',3,'8-10',null,45,'Shoulders down, no elbow bend',null),
  ('pt-d01-03','day-01',3,'Negative pull-ups','reps',4,'3-5',null,120,'Jump to the top, 2s hold, 3-5s lower',null),
  ('pt-d01-04','day-01',4,'Band-assisted pull-ups','reps',3,'5-8',null,120,'Only as many as stay strict',null),
  ('pt-d01-05','day-01',5,'Australian rows','reps',3,'8-12',null,90,'Lower the bar to make it harder',null),
  ('pt-d01-06','day-01',6,'Ring / inverted rows','reps',3,'8-12',null,90,null,null),
  ('pt-d01-07','day-01',7,'Hollow body hold','hold',3,null,'20-40',60,null,'dragonflag'),
  ('pt-d01-08','day-01',8,'Ring biceps curls','reps',2,'10-12',null,90,null,null),

  -- Day 2 — Push Strength
  ('pt-d02-01','day-02',1,'Wrist & shoulder prep','duration',1,null,'90',30,'Warm-up',null),
  ('pt-d02-02','day-02',2,'Push-ups (incline to full)','reps',4,'8-12',null,90,'Use an incline until you reach full depth',null),
  ('pt-d02-03','day-02',3,'Pseudo-planche push-ups','reps',3,'5-8',null,120,'Keep the scapula protracted','pseudoplanche'),
  ('pt-d02-04','day-02',4,'Planche lean','hold',3,null,'10-20',90,null,'planche'),
  ('pt-d02-05','day-02',5,'Dips (bench to parallel bar)','reps',3,'5-8',null,120,'Bench/support-assisted until strong',null),
  ('pt-d02-06','day-02',6,'Pike push-ups','reps',3,'6-10',null,90,null,'hspu'),
  ('pt-d02-07','day-02',7,'Diamond push-ups','reps',2,'8-12',null,60,null,null),
  ('pt-d02-08','day-02',8,'Hollow rocks','reps',3,'12-16',null,60,null,null),

  -- Day 3 — Legs + Core
  ('pt-d03-01','day-03',1,'Leg swings & hip openers','duration',1,null,'90',30,'Warm-up',null),
  ('pt-d03-02','day-03',2,'Bodyweight squats','reps',4,'15-20',null,90,null,null),
  ('pt-d03-03','day-03',3,'Bulgarian split squats','reps',3,'8-12 each leg',null,90,null,null),
  ('pt-d03-04','day-03',4,'Pistol squat progression','reps',3,'3-6 each leg',null,90,'Box/assisted until controlled','pistol'),
  ('pt-d03-05','day-03',5,'Nordic curl negatives','reps',3,'4-6',null,90,null,null),
  ('pt-d03-06','day-03',6,'Calf raises','reps',3,'15-20',null,60,null,null),
  ('pt-d03-07','day-03',7,'Hanging knee raises','reps',3,'8-12',null,90,null,'lsit'),
  ('pt-d03-08','day-03',8,'Plank','hold',3,null,'30-45',60,null,null),

  -- Day 4 — Active Recovery + Mobility
  ('pt-d04-01','day-04',1,'Full-body mobility flow','duration',1,null,'900',0,'Shoulders, hips, wrists, thoracic - slow',null),
  ('pt-d04-02','day-04',2,'Handstand wrist & shoulder prep','duration',1,null,'300',0,'Daily handstand prep - frequency over intensity','handstand'),
  ('pt-d04-03','day-04',3,'Easy zone-2 cardio','duration',1,null,'1200-1800',0,'20-30 min walk/cycle - stay lean',null),
  ('pt-d04-04','day-04',4,'Deep stretch & foam roll','duration',1,null,'600',0,'Hamstrings, hips, chest',null),

  -- Day 5 — Pull + Muscle-up Prep
  ('pt-d05-01','day-05',1,'Dead hang + scap pulls','hold',2,null,'30',60,'Warm-up',null),
  ('pt-d05-02','day-05',2,'Pull-ups or negatives','reps',4,'3-6',null,120,'Strict reps if you have them, else slow negatives',null),
  ('pt-d05-03','day-05',3,'False-grip hang','hold',3,null,'10-20',90,'Builds the muscle-up grip','muscleup'),
  ('pt-d05-04','day-05',4,'Explosive / chest-to-bar attempts','reps',4,'2-4',null,150,'Pull as high and as fast as you can','muscleup'),
  ('pt-d05-05','day-05',5,'Tuck front lever hold','hold',3,null,'8-15',120,null,'frontlever'),
  ('pt-d05-06','day-05',6,'Ring rows','reps',3,'8-12',null,90,null,null),
  ('pt-d05-07','day-05',7,'Hanging knee raises','reps',3,'8-12',null,90,null,'lsit'),

  -- Day 6 — Push + Handstand
  ('pt-d06-01','day-06',1,'Wrist & shoulder prep','duration',1,null,'120',30,'Warm-up',null),
  ('pt-d06-02','day-06',2,'Wall plank (hollow)','hold',2,null,'30-45',60,null,'handstand'),
  ('pt-d06-03','day-06',3,'Chest-to-wall handstand hold','hold',4,null,'20-45',90,'Ribs in, push tall, point the toes','handstand'),
  ('pt-d06-04','day-06',4,'Pike push-ups / wall HSPU negatives','reps',3,'5-8',null,120,null,'hspu'),
  ('pt-d06-05','day-06',5,'Dips','reps',3,'5-8',null,120,'Parallel bar; try rings when stable','ringdips'),
  ('pt-d06-06','day-06',6,'Push-ups','reps',3,'10-15',null,90,null,null),
  ('pt-d06-07','day-06',7,'Hollow body hold','hold',3,null,'20-40',60,null,'dragonflag'),

  -- Day 7 — Legs + Conditioning
  ('pt-d07-01','day-07',1,'Leg swings & ankle prep','duration',1,null,'90',30,'Warm-up',null),
  ('pt-d07-02','day-07',2,'Squats / jump squats','reps',4,'12-15',null,90,null,null),
  ('pt-d07-03','day-07',3,'Walking lunges','reps',3,'10 each leg',null,90,null,null),
  ('pt-d07-04','day-07',4,'Step-ups','reps',3,'10 each leg',null,60,null,null),
  ('pt-d07-05','day-07',5,'Skipping intervals','duration',1,null,'600',0,'30s on / 30s off x 10',null),
  ('pt-d07-06','day-07',6,'Easy-moderate run','duration',1,null,'1200-1500',0,'20-25 min',null),
  ('pt-d07-07','day-07',7,'Side plank','hold',3,null,'20-40 each side',60,null,null),

  -- Day 8 — Active Recovery + Mobility
  ('pt-d08-01','day-08',1,'Full-body mobility flow','duration',1,null,'900',0,'Slow, controlled',null),
  ('pt-d08-02','day-08',2,'Handstand wall holds (easy)','hold',3,null,'20-40',60,'Light practice - little and often','handstand'),
  ('pt-d08-03','day-08',3,'Easy zone-2 cardio','duration',1,null,'1200-1800',0,'20-30 min easy',null),
  ('pt-d08-04','day-08',4,'Stretch & breathe','duration',1,null,'600',0,null,null),

  -- Day 9 — Skill + Full Body
  ('pt-d09-01','day-09',1,'Handstand free practice','duration',1,null,'600',0,'Fresh - chase balance','handstand'),
  ('pt-d09-02','day-09',2,'Tuck front lever hold','hold',3,null,'8-15',120,null,'frontlever'),
  ('pt-d09-03','day-09',3,'Skin the cat / tuck back lever','reps',3,'3-5',null,90,'Ease slowly into the shoulders','backlever'),
  ('pt-d09-04','day-09',4,'Ring support + dips','reps',3,'5-8',null,120,null,'ringdips'),
  ('pt-d09-05','day-09',5,'Pull-ups or rows','reps',3,'5-10',null,120,null,null),
  ('pt-d09-06','day-09',6,'L-sit (tuck to full)','hold',3,null,'10-20',90,null,'lsit'),
  ('pt-d09-07','day-09',7,'Dragon flag negatives','reps',3,'3-5',null,90,null,'dragonflag');
  -- Day 10 — Rest (no exercises)

-- Derive a de-duplicated exercise library from the plan (stable hash ids).
insert into public.exercise_catalog
  (id, name, metric, default_sets, default_reps, default_hold, rest_seconds, notes, skill_tag, sort)
select distinct on (lower(name))
  'exc-' || substr(md5(lower(name)), 1, 12),
  name, metric, sets, reps, hold_seconds, rest_seconds, notes, skill_tag, sort
from public.plan_template_exercises
order by lower(name), sort
on conflict (id) do update set
  name = excluded.name, metric = excluded.metric, skill_tag = excluded.skill_tag;


-- ===== seed/07_plan_sections.sql =====

-- ============================================================================
-- seed/07_plan_sections.sql — template sections + exercise→section mapping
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

