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
