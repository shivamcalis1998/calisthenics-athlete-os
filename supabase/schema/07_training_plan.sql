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
