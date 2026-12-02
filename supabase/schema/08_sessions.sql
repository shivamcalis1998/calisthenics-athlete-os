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
