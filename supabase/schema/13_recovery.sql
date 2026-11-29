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
