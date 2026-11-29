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
