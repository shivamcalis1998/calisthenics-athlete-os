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
