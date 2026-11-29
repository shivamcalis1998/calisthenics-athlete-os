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
