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


