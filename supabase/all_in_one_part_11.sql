-- Phase 11/12: skill sync schema 26. Apply after phase 10.

-- ============================================================================
-- 26_intelligent_skill_sync.sql
-- Link every catalog exercise to its skill relationships across every workout
-- source. A mapped rung is completed only by meeting its set/reps/hold target;
-- easier rungs can also complete through directed graph links or ranked
-- skill-specific progression levels.
-- ============================================================================

alter table public.user_skill_steps
  add column if not exists exercise_id text,
  add column if not exists completed boolean not null default false,
  add column if not exists completed_at timestamptz;

alter table public.skill_history
  add column if not exists source_session_id text,
  add column if not exists source_exercise_id text;

-- Track historical sessions that still need reconciliation. The backfill is
-- processed in small app requests instead of one long migration.
alter table public.workout_logs
  add column if not exists skill_synced_at timestamptz;

create table if not exists public.exercise_skill_profiles (
  exercise_id text not null references public.exercise_catalog(id) on delete cascade,
  skill_id text not null references public.skill_catalog(id) on delete cascade,
  role text not null check (role in ('progression','supporting','prerequisite','alternative')),
  confidence numeric(4,3) not null check (confidence >= 0 and confidence <= 1),
  progression_level numeric(5,2),
  rationale text not null,
  primary key (exercise_id, skill_id)
);
alter table public.exercise_skill_profiles
  add column if not exists progression_level numeric(5,2);
alter table public.exercise_skill_profiles enable row level security;
drop policy if exists "exercise skill profiles read" on public.exercise_skill_profiles;
create policy "exercise skill profiles read" on public.exercise_skill_profiles
  for select to authenticated using (true);
grant select on public.exercise_skill_profiles to authenticated;

do $$ begin
  if not exists (select 1 from pg_constraint where conname = 'user_skill_steps_exercise_fk') then
    alter table public.user_skill_steps
      add constraint user_skill_steps_exercise_fk
      foreign key (exercise_id) references public.exercise_catalog(id) on delete set null;
  end if;
  if not exists (select 1 from pg_constraint where conname = 'skill_history_source_session_fk') then
    alter table public.skill_history
      add constraint skill_history_source_session_fk
      foreign key (user_id, source_session_id)
      references public.workout_logs(user_id, id) on delete cascade;
  end if;
  if not exists (select 1 from pg_constraint where conname = 'skill_history_source_exercise_fk') then
    alter table public.skill_history
      add constraint skill_history_source_exercise_fk
      foreign key (user_id, source_exercise_id)
      references public.logged_exercises(user_id, id) on delete cascade;
  end if;
end $$;

update public.user_skill_steps step
set completed = true
from public.user_skills skill
where skill.user_id = step.user_id and skill.skill_id = step.skill_id
  and step.step_index < skill.cur_step and not step.completed;

create unique index if not exists skill_history_session_exercise_uq
  on public.skill_history(user_id, skill_id, source_session_id, source_exercise_id)
  where source_session_id is not null and source_exercise_id is not null;
create index if not exists workout_logs_skill_sync_pending_idx
  on public.workout_logs(user_id, date, started_at, id)
  where skill_synced_at is null;

create table if not exists public.skill_step_exercise_aliases (
  skill_id text not null,
  step_index integer not null,
  exercise_name text not null,
  primary key (skill_id, step_index, exercise_name)
);
alter table public.skill_step_exercise_aliases enable row level security;

insert into public.skill_step_exercise_aliases(skill_id, step_index, exercise_name) values
  ('ringdips', 0, 'Parallel Bar Dip'),
  ('ringdips', 1, 'Ring Support Hold'),
  ('ringdips', 2, 'Ring Turn-Out Support Hold'),
  ('ringdips', 3, 'Negative Dip'),
  ('ringdips', 4, 'Ring Dip'),
  ('ringdips', 5, 'Ring RTO Dip'),
  ('ringdips', 6, 'Weighted Dip'),
  ('frontlever', 0, 'Tuck Front Lever Hold'),
  ('backlever', 2, 'Tuck Back Lever'),
  ('backlever', 2, 'Skin the Cat / Tuck Back Lever'),
  ('dragonflag', 1, 'Negative Dragon Flag'),
  ('dragonflag', 1, 'Dragon Flag Negatives')
on conflict do nothing;

-- Category-wide support links connect the full exercise catalog to the skills
-- those movements can build. These links feed usage/history; they never certify
-- a progression rung by themselves.
with category_skill_links(category_id, skill_id) as (
  values
    ('01-push-exercises','planche'),('01-push-exercises','pseudoplanche'),('01-push-exercises','ninety'),('01-push-exercises','hspu'),
    ('02-ring-push-exercises','planche'),('02-ring-push-exercises','pseudoplanche'),('02-ring-push-exercises','ninety'),('02-ring-push-exercises','ringdips'),('02-ring-push-exercises','ringmuscleup'),('02-ring-push-exercises','hspu'),
    ('03-dip-and-bar-push-exercises','ringdips'),('03-dip-and-bar-push-exercises','muscleup'),
    ('04-pull-exercises','frontlever'),('04-pull-exercises','backlever'),('04-pull-exercises','muscleup'),('04-pull-exercises','onearm'),
    ('05-ring-pull-exercises','frontlever'),('05-ring-pull-exercises','backlever'),('05-ring-pull-exercises','muscleup'),('05-ring-pull-exercises','ringmuscleup'),('05-ring-pull-exercises','onearm'),
    ('07-planche-progressions','planche'),('07-planche-progressions','pseudoplanche'),('07-planche-progressions','ninety'),
    ('08-front-lever-progressions','frontlever'),('08-front-lever-progressions','dragonflag'),('08-front-lever-progressions','lsit'),('08-front-lever-progressions','humanflag'),
    ('09-back-lever-progressions','backlever'),('09-back-lever-progressions','frontlever'),('09-back-lever-progressions','dragonflag'),('09-back-lever-progressions','humanflag'),('09-back-lever-progressions','ringmuscleup'),
    ('10-handstand-progressions','handstand'),('10-handstand-progressions','hspu'),('10-handstand-progressions','planche'),('10-handstand-progressions','ninety'),
    ('11-human-flag-progressions','humanflag'),('11-human-flag-progressions','frontlever'),('11-human-flag-progressions','backlever'),('11-human-flag-progressions','onearm'),
    ('12-l-sit-v-sit-and-compression','lsit'),('12-l-sit-v-sit-and-compression','dragonflag'),('12-l-sit-v-sit-and-compression','frontlever'),('12-l-sit-v-sit-and-compression','humanflag'),
    ('13-core-exercises','dragonflag'),('13-core-exercises','lsit'),('13-core-exercises','frontlever'),('13-core-exercises','backlever'),('13-core-exercises','humanflag'),
    ('14-leg-exercises','pistol')
), special_links(exercise_id, skill_id) as (
  select c.exercise_id, case when lower(e.name) like '%ring%' then 'ringmuscleup' else 'muscleup' end
  from public.exercise_catalog_categories c join public.exercise_catalog e on e.id = c.exercise_id
  where c.category_id = '06-muscle-up-exercises'
  union all
  select c.exercise_id, skill.id
  from public.exercise_catalog_categories c
  join public.exercise_catalog e on e.id = c.exercise_id
  cross join lateral (values
    ('planche'),('pseudoplanche'),('ninety'),('hspu'),('ringdips'),('ringmuscleup'),
    ('frontlever'),('backlever'),('onearm'),('humanflag'),('lsit'),('dragonflag'),('pistol')
  ) skill(id)
  where c.category_id = '15-freestyle-and-dynamic-movements'
    and (
      (skill.id in ('planche','pseudoplanche','ninety') and lower(e.name) like '%planche%')
      or (skill.id = 'hspu' and lower(e.name) ~ '(handstand push|hspu|pike)')
      or (skill.id in ('ringdips','ringmuscleup') and lower(e.name) ~ '(ring.*dip|ring.*support|ring.*muscle-up)')
      or (skill.id in ('frontlever','backlever') and lower(e.name) like '%lever%')
      or (skill.id = 'onearm' and lower(e.name) ~ '(one-arm|archer pull)')
      or (skill.id = 'humanflag' and lower(e.name) like '%flag%')
      or (skill.id = 'lsit' and lower(e.name) ~ '(l-sit|v-sit|compression)')
      or (skill.id = 'dragonflag' and lower(e.name) like '%dragon flag%')
      or (skill.id = 'pistol' and lower(e.name) ~ '(pistol|shrimp squat)')
    )
  union all
  select c.exercise_id, skill.id
  from public.exercise_catalog_categories c
  join public.exercise_catalog e on e.id = c.exercise_id
  cross join lateral (values ('handstand'),('hspu'),('planche'),('backlever'),('ringdips')) skill(id)
  where c.category_id in ('17-warm-up-and-mobility','18-recovery')
    and (
      (skill.id in ('handstand','hspu','planche') and lower(e.name) ~ '(wrist|shoulder|overhead)')
      or (skill.id in ('backlever','ringdips') and lower(e.name) ~ '(shoulder|ring|scapular)')
    )
)
insert into public.exercise_catalog_skills(exercise_id, skill_id, relationship_type)
select distinct link.exercise_id, link.skill_id, 'supporting'
from (
  select c.exercise_id, mapped.skill_id
  from public.exercise_catalog_categories c
  join category_skill_links mapped on mapped.category_id = c.category_id
  union all
  select exercise_id, skill_id from special_links
) link
where exists (select 1 from public.skill_catalog skill where skill.id = link.skill_id)
on conflict(exercise_id, skill_id, relationship_type) do nothing;

create or replace function public.exercise_name_key(value text)
returns text language sql immutable parallel safe
set search_path = public
as $$
  select regexp_replace(
    regexp_replace(lower(coalesce(value, '')), '[^a-z0-9]', '', 'g'),
    's$', ''
  );
$$;

create or replace function public.exercise_name_tokens(value text)
returns text[] language sql immutable parallel safe
set search_path = public
as $$
  select coalesce(array_agg(distinct regexp_replace(token, 's$', '') order by regexp_replace(token, 's$', '')), '{}'::text[])
  from regexp_split_to_table(lower(coalesce(value, '')), '[^a-z0-9]+') as parts(token)
  where token <> '';
$$;

create or replace function public.resolve_skill_step_exercise(
  target_skill text, target_step integer, target_label text
)
returns text language sql stable security definer
set search_path = public
as $$
  select e.id
  from public.exercise_catalog e
  where public.exercise_name_key(e.name) = public.exercise_name_key(target_label)
     or public.exercise_name_tokens(e.name) = public.exercise_name_tokens(target_label)
     or (
       public.exercise_name_tokens(target_label) @> public.exercise_name_tokens(e.name)
       and (
         e.skill_tag = target_skill or target_skill = any(coalesce(e.skill_tags, '{}'::text[]))
         or exists (select 1 from public.exercise_catalog_skills link where link.exercise_id = e.id and link.skill_id = target_skill)
       )
     )
     or exists (
       select 1 from public.skill_step_exercise_aliases a
       where a.skill_id = target_skill and a.step_index = target_step
         and (public.exercise_name_key(a.exercise_name) = public.exercise_name_key(e.name)
           or public.exercise_name_tokens(a.exercise_name) @> public.exercise_name_tokens(e.name))
     )
  order by case when public.exercise_name_key(e.name) = public.exercise_name_key(target_label) then 0 else 1 end,
  case when public.exercise_name_tokens(e.name) = public.exercise_name_tokens(target_label) then 0 else 1 end,
  case when exists (
    select 1 from public.skill_step_exercise_aliases a
    where a.skill_id = target_skill and a.step_index = target_step
      and public.exercise_name_key(a.exercise_name) = public.exercise_name_key(e.name)
  ) then 0 else 1 end,
  cardinality(public.exercise_name_tokens(e.name)) desc, e.sort, e.id
  limit 1;
$$;

create or replace function public.attach_skill_step_exercise()
returns trigger language plpgsql security definer
set search_path = public
as $$
begin
  if new.exercise_id is null then
    new.exercise_id := public.resolve_skill_step_exercise(new.skill_id, new.step_index, new.label);
  end if;
  return new;
end;
$$;

drop trigger if exists user_skill_step_exercise_link on public.user_skill_steps;
create trigger user_skill_step_exercise_link
  before insert or update of label, exercise_id on public.user_skill_steps
  for each row execute function public.attach_skill_step_exercise();

create or replace function public.link_new_exercise_to_skill_steps()
returns trigger language plpgsql security definer
set search_path = public
as $$
begin
  update public.user_skill_steps step
  set exercise_id = new.id
  where step.exercise_id is null
    and (
      public.exercise_name_key(step.label) = public.exercise_name_key(new.name)
      or public.exercise_name_tokens(step.label) = public.exercise_name_tokens(new.name)
      or (
        public.exercise_name_tokens(step.label) @> public.exercise_name_tokens(new.name)
        and (
          new.skill_tag = step.skill_id
          or step.skill_id = any(coalesce(new.skill_tags, '{}'::text[]))
          or exists (
            select 1 from public.exercise_catalog_skills link
            where link.exercise_id = new.id and link.skill_id = step.skill_id
          )
        )
      )
      or exists (
        select 1 from public.skill_step_exercise_aliases alias
        where alias.skill_id = step.skill_id and alias.step_index = step.step_index
          and (
            public.exercise_name_key(alias.exercise_name) = public.exercise_name_key(new.name)
            or public.exercise_name_tokens(alias.exercise_name) @> public.exercise_name_tokens(new.name)
          )
      )
    );
  return new;
end;
$$;

drop trigger if exists catalog_exercise_link_skill_steps on public.exercise_catalog;
create trigger catalog_exercise_link_skill_steps
  after insert or update of name on public.exercise_catalog
  for each row execute function public.link_new_exercise_to_skill_steps();

update public.user_skill_steps step
set exercise_id = public.resolve_skill_step_exercise(step.skill_id, step.step_index, step.label)
where step.exercise_id is null;

-- The turn-out support position is an explicit prerequisite for the harder
-- turned-out ring dip rung, so success at the latter can certify the former.
insert into public.exercise_relationships(id, source_exercise_id, target_exercise_id, relationship_type, notes)
select 'rel-ring-rto-support-to-rto-dip', easier.id, harder.id, 'progression',
       'A controlled turned-out support hold precedes turned-out ring dips.'
from public.exercise_catalog easier, public.exercise_catalog harder
where public.exercise_name_key(easier.name) = public.exercise_name_key('Ring Turn-Out Support Hold')
  and public.exercise_name_key(harder.name) = public.exercise_name_key('Ring RTO Dip')
on conflict(source_exercise_id, target_exercise_id, relationship_type) do nothing;

insert into public.exercise_relationships(id, source_exercise_id, target_exercise_id, relationship_type, notes)
select 'rel-ring-rto-dip-to-weighted-dip', easier.id, harder.id, 'progression',
       'Add external load only after controlled turned-out ring dips.'
from public.exercise_catalog easier, public.exercise_catalog harder
where public.exercise_name_key(easier.name) = public.exercise_name_key('Ring RTO Dip')
  and public.exercise_name_key(harder.name) = public.exercise_name_key('Weighted Dip')
on conflict(source_exercise_id, target_exercise_id, relationship_type) do nothing;

create or replace function public.sync_workout_skill_progress(target_user uuid, target_log text)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  result jsonb;
begin
  if auth.uid() is not null and auth.uid() <> target_user then
    raise exception 'not authorized to sync another user''s workout';
  end if;
  if not exists (
    select 1 from public.workout_logs wl where wl.user_id = target_user and wl.id = target_log
  ) then
    raise exception 'workout session not found';
  end if;

  -- Replace only the derived rows for this session so changed exercise links
  -- cannot leave stale skill history behind during a reconciliation pass.
  delete from public.skill_history
  where user_id = target_user and source_session_id = target_log;

  with recursive
  session_exercises as (
    select le.id, le.user_id, le.log_id, le.name, le.metric, le.skipped,
      le.exercise_id,
      coalesce(catalog.id, null) as catalog_id,
      coalesce(plan.skill_tag, catalog.skill_tag) as skill_tag,
      coalesce(catalog.skill_tags, '{}'::text[]) as skill_tags,
      greatest(1, coalesce(le.target_sets, plan.sets, catalog.default_sets, 1)) as required_sets,
      coalesce(le.target_reps, plan.reps, catalog.default_reps) as target_reps,
      coalesce(le.target_hold, plan.hold_seconds, catalog.default_hold) as target_hold,
      coalesce(nullif(substring(coalesce(le.target_reps, plan.reps, catalog.default_reps) from '([0-9]+)'), '')::integer, 0) as required_reps,
      coalesce(nullif(substring(coalesce(le.target_hold, plan.hold_seconds, catalog.default_hold) from '([0-9]+)'), '')::integer, 0) as required_hold
    from public.logged_exercises le
    left join lateral (
      select pe.skill_tag, pe.sets, pe.reps, pe.hold_seconds
      from public.user_plan_exercises pe
      where pe.user_id = le.user_id
        and (pe.id = le.exercise_id or public.exercise_name_key(pe.name) = public.exercise_name_key(le.name))
      order by case when pe.id = le.exercise_id then 0 else 1 end, pe.sort
      limit 1
    ) plan on true
    left join lateral (
      select ec.id, ec.skill_tag, ec.skill_tags, ec.default_sets, ec.default_reps, ec.default_hold
      from public.exercise_catalog ec
      where ec.id = le.exercise_id
        or public.exercise_name_key(ec.name) = public.exercise_name_key(le.name)
        or public.exercise_name_tokens(le.name) @> public.exercise_name_tokens(ec.name)
      order by case when ec.id = le.exercise_id then 0 else 1 end,
        case when public.exercise_name_key(ec.name) = public.exercise_name_key(le.name) then 0 else 1 end,
        cardinality(public.exercise_name_tokens(ec.name)) desc, ec.sort
      limit 1
    ) catalog on true
    where le.user_id = target_user and le.log_id = target_log
  ),
  direct_skill_links as (
    select se.id as logged_exercise_id, se.skill_tag as skill_id, se.catalog_id as exercise_id
    from session_exercises se where se.skill_tag is not null
    union
    select se.id, tag.skill_id, se.catalog_id
    from session_exercises se
    cross join lateral unnest(se.skill_tags) as tag(skill_id)
    where tag.skill_id is not null
    union
    select se.id, ecs.skill_id, se.catalog_id
    from session_exercises se
    join public.exercise_catalog_skills ecs on ecs.exercise_id = se.catalog_id
    union
    select se.id, step.skill_id, se.catalog_id
    from session_exercises se
    join public.user_skill_steps step
      on step.user_id = target_user and (step.exercise_id = se.catalog_id
      or public.exercise_name_key(step.label) = public.exercise_name_key(se.name)
      or exists (
        select 1 from public.skill_step_exercise_aliases alias
        where alias.skill_id = step.skill_id and alias.step_index = step.step_index
          and public.exercise_name_tokens(alias.exercise_name) = public.exercise_name_tokens(se.name)
      ))
  ),
  related_skill_links(logged_exercise_id, skill_id, exercise_id, can_expand) as (
    select distinct logged_exercise_id, skill_id, exercise_id, true
    from direct_skill_links
    union
    select linked.logged_exercise_id, linked.skill_id,
      case when rel.source_exercise_id = linked.exercise_id then rel.target_exercise_id else rel.source_exercise_id end,
      rel.relationship_type <> 'related_movement_pattern'
    from related_skill_links linked
    join public.exercise_relationships rel
      on rel.source_exercise_id = linked.exercise_id or rel.target_exercise_id = linked.exercise_id
    where linked.can_expand and linked.exercise_id is not null
      and rel.relationship_type <> 'related_movement_pattern'
  ),
  set_stats as (
    select se.id as logged_exercise_id,
      count(ls.id) as logged_set_count,
      count(ls.id) filter (where ls.done) as done_set_count,
      count(ls.id) filter (where ls.done and se.metric = 'reps' and se.required_reps > 0 and coalesce(ls.reps, 0) >= se.required_reps) as reps_target_sets,
      count(ls.id) filter (where ls.done and se.metric in ('hold','duration') and se.required_hold > 0 and coalesce(ls.hold_seconds, 0) >= se.required_hold) as hold_target_sets,
      string_agg(
        case when se.metric in ('hold','duration') then coalesce(ls.hold_seconds::text, '0') || 's'
             else coalesce(ls.reps::text, '0') || ' reps' end
        || case when ls.weight_kg is not null then ' @ ' || ls.weight_kg::text || ' kg' else '' end
        || case when ls.rpe is not null then ' (RPE ' || ls.rpe::text || ')' else '' end,
        ', ' order by ls.set_index
      ) filter (where ls.done) as actuals
    from session_exercises se
    left join public.logged_sets ls
      on ls.user_id = se.user_id and ls.logged_exercise_id = se.id
    group by se.id, se.metric, se.required_reps, se.required_hold
  ),
  qualified_exercises as (
    select se.id as logged_exercise_id, se.catalog_id, se.name, se.metric, se.required_sets,
      stats.done_set_count, stats.actuals, se.user_id, se.log_id
    from session_exercises se
    join set_stats stats on stats.logged_exercise_id = se.id
    where not se.skipped
      and (
        (se.metric = 'reps' and se.required_reps > 0 and stats.reps_target_sets >= se.required_sets)
        or (se.metric in ('hold','duration') and se.required_hold > 0 and stats.hold_target_sets >= se.required_sets)
      )
  ),
  activity as (
    select distinct se.id as logged_exercise_id, se.user_id, se.log_id, se.name, se.metric,
      link.skill_id, stats.logged_set_count, stats.done_set_count, stats.actuals,
      (qualified.logged_exercise_id is not null) as target_met,
      se.catalog_id, se.required_sets, se.required_reps, se.required_hold
    from session_exercises se
    join related_skill_links link on link.logged_exercise_id = se.id
    join public.user_skills skill on skill.user_id = target_user and skill.skill_id = link.skill_id
    join set_stats stats on stats.logged_exercise_id = se.id
    left join qualified_exercises qualified on qualified.logged_exercise_id = se.id
    where not se.skipped and stats.logged_set_count > 0
  ),
  step_exercises as (
    select step.user_id, step.skill_id, step.step_index, step.label,
      resolved.exercise_id,
      coalesce(step_profile.progression_level,
        case when step.skill_id in ('planche','pseudoplanche','ninety','hspu','ringdips','muscleup','ringmuscleup',
          'frontlever','backlever','onearm','handstand','humanflag','lsit','dragonflag','pistol')
          then step.step_index::numeric end) as progression_level,
      public.exercise_name_key(step.label) as label_key
    from public.user_skill_steps step
    left join lateral (
      select coalesce(step.exercise_id, public.resolve_skill_step_exercise(step.skill_id, step.step_index, step.label)) as exercise_id
    ) resolved on true
    left join public.exercise_skill_profiles step_profile
      on step_profile.exercise_id = resolved.exercise_id and step_profile.skill_id = step.skill_id
    where step.user_id = target_user
  ),
  harder_edges(easier_id, harder_id) as (
    select rel.source_exercise_id, rel.target_exercise_id
    from public.exercise_relationships rel
    where rel.relationship_type in ('progression','harder_variation','prerequisite')
    union
    select rel.target_exercise_id, rel.source_exercise_id
    from public.exercise_relationships rel
    where rel.relationship_type in ('easier_variation','regression')
  ),
  step_reach(skill_id, step_index, exercise_id, progression_level, label_key) as (
    select skill_id, step_index, exercise_id, progression_level, label_key
    from step_exercises
    union
    select reach.skill_id, reach.step_index, edge.harder_id, reach.progression_level, reach.label_key
    from step_reach reach
    join harder_edges edge on edge.easier_id = reach.exercise_id
  ),
  step_matches as (
    select distinct a.logged_exercise_id, a.skill_id, reach.step_index, step.label
    from activity a
    join session_exercises se on se.id = a.logged_exercise_id
    join step_reach reach on reach.skill_id = a.skill_id
      and (
        reach.exercise_id = se.catalog_id
        or reach.label_key = public.exercise_name_key(se.name)
        or exists (
          select 1 from public.skill_step_exercise_aliases alias
          where alias.skill_id = reach.skill_id and alias.step_index = reach.step_index
            and public.exercise_name_tokens(alias.exercise_name) = public.exercise_name_tokens(se.name)
        )
        or exists (
          select 1 from public.exercise_skill_profiles performed_profile
          where performed_profile.exercise_id = se.catalog_id
            and performed_profile.skill_id = reach.skill_id
            and performed_profile.role = 'progression'
            and performed_profile.progression_level is not null
            and reach.progression_level is not null
            and performed_profile.progression_level >= reach.progression_level
        )
      )
    join step_exercises step on step.skill_id = reach.skill_id and step.step_index = reach.step_index
  ),
  step_hits as (
    select distinct step_match.logged_exercise_id, step_match.skill_id, step_match.step_index, step_match.label
    from step_matches step_match
    join qualified_exercises q on q.logged_exercise_id = step_match.logged_exercise_id
  ),
  step_sources as (
    -- A completed higher rung proves the lower rungs in the same ordered
    -- ladder. Expand each qualifying hit to every preceding step, even if an
    -- old or custom rung mapping failed to produce an individual rank match.
    select distinct on (cumulative.skill_id, cumulative.step_index)
      cumulative.skill_id, cumulative.step_index, cumulative.logged_exercise_id
    from (
      select distinct hit.skill_id, easier_step.step_index, hit.logged_exercise_id
      from step_hits hit
      join step_exercises easier_step on easier_step.skill_id = hit.skill_id
        and easier_step.step_index <= hit.step_index
    ) cumulative
    order by cumulative.skill_id, cumulative.step_index, cumulative.logged_exercise_id
  ),
  step_state as (
    select step.user_id, step.skill_id, step.step_index, step.label,
      (step.completed or coalesce(bool_or(source.logged_exercise_id is not null), false)) as completed
    from public.user_skill_steps step
    left join step_sources source on source.skill_id = step.skill_id and source.step_index = step.step_index
    where step.user_id = target_user
    group by step.user_id, step.skill_id, step.step_index, step.label, step.completed
  ),
  updated_steps as (
    update public.user_skill_steps step
    set completed = true,
        completed_at = coalesce(step.completed_at, now())
    from step_sources source
    where step.user_id = target_user and step.skill_id = source.skill_id
      and step.step_index = source.step_index and not step.completed
    returning step.skill_id, step.step_index, step.label
  ),
  skill_candidates as (
    select us.user_id, us.skill_id, us.name,
      count(state.step_index)::integer as total,
      count(*) filter (where state.completed)::integer as completed_count,
      coalesce(min(state.step_index) filter (where not state.completed), count(*)::integer) as next_cur,
      string_agg(distinct q.name || ': ' || coalesce(q.actuals, ''), '; ' order by q.name || ': ' || coalesce(q.actuals, '')) as result
    from public.user_skills us
    join (select distinct skill_id from step_sources) affected on affected.skill_id = us.skill_id
    join step_state state on state.user_id = us.user_id and state.skill_id = us.skill_id
    left join step_sources source on source.skill_id = us.skill_id and source.step_index = state.step_index
    left join qualified_exercises q on q.logged_exercise_id = source.logged_exercise_id
    where us.user_id = target_user
    group by us.user_id, us.skill_id, us.name, us.cur_step
  ),
  updated_skills as (
    update public.user_skills us
    set cur_step = candidate.next_cur,
        pct = case when candidate.total = 0 then 0 else round(candidate.completed_count * 100.0 / candidate.total)::integer end,
        pr = coalesce(nullif(candidate.result, ''), us.pr)
    from skill_candidates candidate
    where us.user_id = candidate.user_id and us.skill_id = candidate.skill_id
      and (candidate.next_cur <> us.cur_step
        or (candidate.total > 0 and round(candidate.completed_count * 100.0 / candidate.total)::integer <> us.pct)
        or coalesce(nullif(candidate.result, ''), us.pr) is distinct from us.pr)
    returning us.skill_id, us.name, us.cur_step as new_cur
  ),
  history_written as (
    insert into public.skill_history as current_history(user_id, skill_id, date, text, source_session_id, source_exercise_id)
    select target_user, activity.skill_id, wl.date,
      activity.name || ': ' || coalesce(activity.actuals, 'sets logged') ||
      case when hits.step_index is not null then ' — progression rung completed: ' || coalesce(hits.labels, 'step ' || (hits.step_index + 1)::text)
           when ladder.labels is not null then ' — ladder step exercise (' || ladder.labels || '); target not met ('
             || activity.done_set_count::text || '/' || activity.required_sets::text || ' sets'
             || case when activity.metric in ('hold','duration') and activity.required_hold > 0
                  then ', at least ' || activity.required_hold::text || ' sec per set'
                  when activity.metric = 'reps' and activity.required_reps > 0
                  then ', at least ' || activity.required_reps::text || ' reps per set'
                  else '' end || ')'
           when activity.target_met then ' — target met; supporting exercise logged, ladder unchanged'
           else ' — supporting skill practice logged, ladder unchanged' end,
      target_log, activity.logged_exercise_id
    from activity
    join public.workout_logs wl on wl.user_id = target_user and wl.id = target_log
    left join lateral (
      select max(hit.step_index) as step_index,
        string_agg(distinct hit.label, ', ' order by hit.label) as labels
      from step_hits hit
      where hit.logged_exercise_id = activity.logged_exercise_id and hit.skill_id = activity.skill_id
    ) hits on true
    left join lateral (
      select string_agg(distinct step_match.label, ', ' order by step_match.label) as labels
      from step_matches step_match
      where step_match.logged_exercise_id = activity.logged_exercise_id and step_match.skill_id = activity.skill_id
    ) ladder on true
    on conflict (user_id, skill_id, source_session_id, source_exercise_id)
      where source_session_id is not null and source_exercise_id is not null
    do update set date = excluded.date, text = excluded.text
      where current_history.text is distinct from excluded.text
    returning skill_id
  ),
  advance_messages as (
    select changed.skill_id, skill.name,
      string_agg(changed.label, ', ' order by changed.step_index) as completed_steps
    from updated_steps changed
    join public.user_skills skill on skill.user_id = target_user and skill.skill_id = changed.skill_id
    group by changed.skill_id, skill.name
  )
  select jsonb_build_object(
    'advances', coalesce((
      select jsonb_agg(message.name || ': ' || message.completed_steps order by message.name)
      from advance_messages message
    ), '[]'::jsonb),
    'skillsUpdated', (select count(*) from updated_skills),
    'exerciseSkillEntries', (select count(*) from history_written)
  ) into result;

  update public.workout_logs
  set skill_synced_at = now()
  where user_id = target_user and id = target_log;

  return coalesce(result, '{"advances":[],"skillsUpdated":0,"exerciseSkillEntries":0}'::jsonb);
end;
$$;

create or replace function public.sync_pending_workout_skill_progress(
  target_user uuid, batch_size integer default 10
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  session_row record;
  processed integer := 0;
  has_more boolean;
begin
  if auth.uid() is not null and auth.uid() <> target_user then
    raise exception 'not authorized to sync another user''s workouts';
  end if;

  for session_row in
    select id
    from public.workout_logs
    where user_id = target_user and skill_synced_at is null
    order by date, started_at, id
    limit greatest(1, least(coalesce(batch_size, 10), 10))
  loop
    perform public.sync_workout_skill_progress(target_user, session_row.id);
    processed := processed + 1;
  end loop;

  select exists (
    select 1 from public.workout_logs
    where user_id = target_user and skill_synced_at is null
  ) into has_more;

  return jsonb_build_object('processed', processed, 'hasMore', has_more);
end;
$$;

revoke all on function public.resolve_skill_step_exercise(text, integer, text) from public, anon;
grant execute on function public.resolve_skill_step_exercise(text, integer, text) to authenticated;
revoke all on function public.sync_workout_skill_progress(uuid, text) from public, anon;
grant execute on function public.sync_workout_skill_progress(uuid, text) to authenticated;
revoke all on function public.sync_pending_workout_skill_progress(uuid, integer) from public, anon;
grant execute on function public.sync_pending_workout_skill_progress(uuid, integer) to authenticated;
