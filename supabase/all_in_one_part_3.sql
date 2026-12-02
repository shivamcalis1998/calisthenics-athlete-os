-- Phase 3/12: schema 10-18. Apply after phase 2.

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


