-- Structured exercise library metadata, category membership and relationships.
-- Safe to run after the existing exercise and skill catalog schemas.

alter table public.exercise_catalog
  add column if not exists category text not null default 'General',
  add column if not exists difficulty text not null default 'Intermediate'
    check (difficulty in ('Beginner','Intermediate','Advanced','Elite')),
  add column if not exists equipment text[] not null default '{}',
  add column if not exists primary_muscles text[] not null default '{}',
  add column if not exists secondary_muscles text[] not null default '{}',
  add column if not exists movement_pattern text not null default 'general',
  add column if not exists exercise_type text not null default 'repetition',
  add column if not exists skill_tags text[] not null default '{}',
  add column if not exists instructions text,
  add column if not exists instruction_steps text[] not null default '{}',
  add column if not exists technique_cues text[] not null default '{}',
  add column if not exists common_mistakes text[] not null default '{}',
  add column if not exists safety_notes text,
  add column if not exists image_url text,
  add column if not exists gif_url text,
  add column if not exists video_poster_url text,
  add column if not exists video_url text;

-- Keep a selected catalog demonstration intact when an exercise is added to a plan.
alter table public.user_plan_exercises
  add column if not exists gif_url text,
  add column if not exists video_url text,
  add column if not exists video_poster_url text;

create table if not exists public.exercise_category_catalog (
  id text primary key,
  name text not null,
  sort int not null default 0
);
alter table public.exercise_category_catalog enable row level security;
drop policy if exists "exercise categories read" on public.exercise_category_catalog;
create policy "exercise categories read" on public.exercise_category_catalog
  for select to authenticated using (true);

create table if not exists public.exercise_catalog_categories (
  exercise_id text not null references public.exercise_catalog(id) on delete cascade,
  category_id text not null references public.exercise_category_catalog(id) on delete cascade,
  sort_index int not null default 0,
  primary key (exercise_id, category_id)
);
create index if not exists exercise_catalog_categories_category_idx
  on public.exercise_catalog_categories(category_id, sort_index);
alter table public.exercise_catalog_categories enable row level security;
drop policy if exists "exercise category links read" on public.exercise_catalog_categories;
create policy "exercise category links read" on public.exercise_catalog_categories
  for select to authenticated using (true);

create table if not exists public.exercise_catalog_skills (
  exercise_id text not null references public.exercise_catalog(id) on delete cascade,
  skill_id text not null references public.skill_catalog(id) on delete cascade,
  relationship_type text not null default 'related_skill'
    check (relationship_type in ('related_skill','supporting','prerequisite')),
  primary key (exercise_id, skill_id, relationship_type)
);
create index if not exists exercise_catalog_skills_skill_idx
  on public.exercise_catalog_skills(skill_id, relationship_type);
alter table public.exercise_catalog_skills enable row level security;
drop policy if exists "exercise skill links read" on public.exercise_catalog_skills;
create policy "exercise skill links read" on public.exercise_catalog_skills
  for select to authenticated using (true);

create table if not exists public.exercise_relationships (
  id text primary key,
  source_exercise_id text not null references public.exercise_catalog(id) on delete cascade,
  target_exercise_id text not null references public.exercise_catalog(id) on delete cascade,
  relationship_type text not null check (relationship_type in (
    'progression','regression','easier_variation','harder_variation',
    'alternative','supporting','prerequisite','equipment_variation',
    'related_movement_pattern'
  )),
  notes text,
  check (source_exercise_id <> target_exercise_id),
  unique (source_exercise_id, target_exercise_id, relationship_type)
);
create index if not exists exercise_relationships_source_idx
  on public.exercise_relationships(source_exercise_id, relationship_type);
create index if not exists exercise_relationships_target_idx
  on public.exercise_relationships(target_exercise_id, relationship_type);
alter table public.exercise_relationships enable row level security;
drop policy if exists "exercise relationships read" on public.exercise_relationships;
create policy "exercise relationships read" on public.exercise_relationships
  for select to authenticated using (true);

-- Progression edges point from the easier rung to the harder rung. Reject an
-- edge that would make a cycle, while allowing alternative/supporting links.
create or replace function public.prevent_exercise_progression_cycle()
returns trigger language plpgsql as $$
begin
  if new.relationship_type = 'progression' then
    if exists (
      with recursive reachable(id) as (
        select new.target_exercise_id
        union
        select r.target_exercise_id
        from public.exercise_relationships r
        join reachable on reachable.id = r.source_exercise_id
        where r.relationship_type = 'progression'
      )
      select 1 from reachable where id = new.source_exercise_id
    ) then
      raise exception 'Exercise progression would create a cycle';
    end if;
  end if;
  return new;
end;
$$;
drop trigger if exists exercise_progression_cycle_guard on public.exercise_relationships;
create trigger exercise_progression_cycle_guard
  before insert or update of source_exercise_id, target_exercise_id, relationship_type
  on public.exercise_relationships
  for each row execute function public.prevent_exercise_progression_cycle();
