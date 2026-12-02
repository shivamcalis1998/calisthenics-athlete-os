-- Phase 4/12: schema 20-25 plus grants. Apply after phase 3.

-- ===== schema/20_cycle_keys.sql =====
-- ============================================================================
-- 20_cycle_keys.sql — allow arbitrary plan-day keys (10-day rotating cycle)
-- The original schema pinned day keys to the 7 weekday names via CHECK
-- constraints. The plan is now a rotating cycle (`day-01`..`day-N`), so these
-- checks are dropped. Keys stay plain text (still PK / FK constrained).
-- Run AFTER the tables exist (02/06/07/08/14). Idempotent.
-- Depends on: 06, 07, 08, 14
-- ============================================================================

alter table public.plan_template_days    drop constraint if exists plan_template_days_key_check;
alter table public.user_plan_days         drop constraint if exists user_plan_days_key_check;
alter table public.workout_logs           drop constraint if exists workout_logs_day_key_check;
alter table public.active_sessions        drop constraint if exists active_sessions_day_key_check;
alter table public.user_programme_days    drop constraint if exists user_programme_days_day_key_check;


-- ===== schema/21_admin_usage.sql =====
-- ============================================================================
-- 21_admin_usage.sql — cross-user USAGE dashboard aggregation
-- A SECURITY DEFINER function that bypasses RLS to return one summary row per
-- user (workouts, training days, push/pull/legs reps, cardio, skills, PRs,
-- recovery). The app currently has NO admin/user role split — every signed-in
-- user is effectively an admin — so this is callable by any authenticated user.
-- (To restrict it later: uncomment the all-list guard below and grant per role.)
-- Depends on: 00_extensions.sql, 01 (auth), 08 (sessions), 09 (skills),
--             10 (metrics), 12 (cardio), 13 (recovery), 14 (programme)
-- ============================================================================

create or replace function public.admin_user_usage()
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  result jsonb;
  -- caller_email text := coalesce(auth.jwt() ->> 'email', '');
  -- admin_emails text[] := array['shivam.s@trutech.org'];
begin
  -- No role split yet: any authenticated user may read usage for everyone.
  -- To lock this down later, uncomment:
  -- if not (caller_email = any(admin_emails)) then
  --   raise exception 'Not authorized (admin only).' using errcode = '42501';
  -- end if;

  with
  -- completed workout logs: counts, totals + distinct training dates
  wl as (
    select user_id,
           count(*)                            as cnt,
           coalesce(sum(total_sets), 0)        as sets,
           coalesce(sum(total_reps), 0)        as reps,
           coalesce(sum(total_volume_kg), 0)   as volume,
           coalesce(sum(duration_seconds), 0)  as dur,
           max(date)                           as last_date,
           array_agg(distinct date order by date) as dates
    from workout_logs group by user_id
  ),
  -- per-exercise completion ticks (the "day completed" count)
  dc as (
    select user_id, count(*) as days, array_agg(date order by date) as dates
    from (
      select user_id, date from day_completions
      union
      select user_id, date from workout_logs
    ) activity_dates
    group by user_id
  ),
  -- categorized reps/holds from logged sets (push / pull / legs)
  er as (
    select e.user_id,
      coalesce(sum(case when e.name ~* '(push|dip|press|hspu)'                      then coalesce(s.reps, 0) else 0 end), 0) as push_reps,
      coalesce(sum(case when e.name ~* '(pull|row|muscle|chin|lat)'                 then coalesce(s.reps, 0) else 0 end), 0) as pull_reps,
      coalesce(sum(case when e.name ~* '(squat|lunge|pistol|calf|glute|bridge|leg)' then coalesce(s.reps, 0) else 0 end), 0) as leg_reps,
      coalesce(sum(coalesce(s.reps, 0)), 0)         as all_reps,
      coalesce(sum(coalesce(s.hold_seconds, 0)), 0) as hold_sec
    from logged_exercises e
    left join logged_sets s
      on s.user_id = e.user_id and s.logged_exercise_id = e.id
    group by e.user_id
  ),
  run_agg as (
    select user_id, count(*) as cnt,
           coalesce(sum(distance_km), 0)  as km,
           coalesce(sum(duration_min), 0) as mins
    from runs group by user_id
  ),
  skip_agg as (
    select user_id, count(*) as cnt,
           coalesce(sum(skips), 0)        as total,
           coalesce(sum(duration_min), 0) as mins
    from skips group by user_id
  ),
  sk as (
    select user_id,
           count(*)                       as cnt,
           coalesce(round(avg(pct)), 0)   as avg_pct,
           coalesce(max(pct), 0)          as max_pct,
           count(*) filter (where pct >= 90) as mastered,
           jsonb_agg(jsonb_build_object('name', name, 'pct', pct, 'id', skill_id)
                     order by pct desc)   as list
    from user_skills group by user_id
  ),
  pr as (
    select user_id, jsonb_object_agg(metric_id, mx) as prs
    from (
      select user_id, metric_id, max(value) as mx
      from metric_entries group by user_id, metric_id
    ) t
    group by user_id
  ),
  rec as (
    select user_id, count(*) as cnt,
           coalesce(round(avg(readiness)::numeric, 1), 0) as avg_read,
           max(date) as last_date
    from recovery_entries group by user_id
  ),
  rec_latest as (
    select distinct on (user_id) user_id, readiness, sleep_min, date
    from recovery_entries order by user_id, date desc
  ),
  prog as (
    select user_id, count(*) filter (where status = 'completed') as completed
    from user_programme_days group by user_id
  )
  select coalesce(jsonb_agg(q.obj order by q.last_active desc nulls last), '[]'::jsonb)
  into result
  from (
    select
      greatest(wl.last_date::timestamptz, rec.last_date::timestamptz, p.created_at) as last_active,
      jsonb_build_object(
        'id',            p.id,
        'email',         p.email,
        'name',          coalesce(ap.name, p.full_name, split_part(coalesce(p.email, 'athlete'), '@', 1)),
        'avatar',        p.avatar_url,
        'onboarded',     p.onboarded,
        'joined',        p.created_at,
        'lastActive',    greatest(wl.last_date::timestamptz, rec.last_date::timestamptz, p.created_at),
        'currentWeek',   coalesce(us.current_week, 1),
        'startDate',     ap.start_date,
        'weightKg',      ap.weight_kg,
        'trainingDaysPerWeek', ap.training_days_per_week,
        'trainingDays',  coalesce(dc.days, coalesce(array_length(wl.dates, 1), 0)),
        'trainingDates', to_jsonb(coalesce(dc.dates, wl.dates, array[]::date[])),
        'workouts', jsonb_build_object(
          'count',            coalesce(wl.cnt, 0),
          'totalSets',        coalesce(wl.sets, 0),
          'totalReps',        coalesce(wl.reps, 0),
          'totalVolumeKg',    coalesce(wl.volume, 0),
          'totalDurationSec', coalesce(wl.dur, 0)
        ),
        'push',        coalesce(er.push_reps, 0),
        'pull',        coalesce(er.pull_reps, 0),
        'legs',        coalesce(er.leg_reps, 0),
        'holdSeconds', coalesce(er.hold_sec, 0),
        'cardio', jsonb_build_object(
          'runs',         coalesce(run_agg.cnt, 0),
          'runKm',        coalesce(run_agg.km, 0),
          'runMin',       coalesce(run_agg.mins, 0),
          'skipSessions', coalesce(skip_agg.cnt, 0),
          'skipCount',    coalesce(skip_agg.total, 0),
          'skipMin',      coalesce(skip_agg.mins, 0)
        ),
        'skills', jsonb_build_object(
          'count',    coalesce(sk.cnt, 0),
          'avgPct',   coalesce(sk.avg_pct, 0),
          'maxPct',   coalesce(sk.max_pct, 0),
          'mastered', coalesce(sk.mastered, 0),
          'list',     coalesce(sk.list, '[]'::jsonb)
        ),
        'prs',                   coalesce(pr.prs, '{}'::jsonb),
        'programmeDaysCompleted', coalesce(prog.completed, 0),
        'recovery', jsonb_build_object(
          'entries',         coalesce(rec.cnt, 0),
          'avgReadiness',    coalesce(rec.avg_read, 0),
          'latestReadiness', coalesce(rl.readiness, 0),
          'latestSleepMin',  coalesce(rl.sleep_min, 0)
        )
      ) as obj
    from profiles p
    left join user_settings  us       on us.user_id       = p.id
    left join athlete_profile ap      on ap.user_id       = p.id
    left join wl                      on wl.user_id       = p.id
    left join dc                      on dc.user_id       = p.id
    left join er                      on er.user_id       = p.id
    left join run_agg                 on run_agg.user_id  = p.id
    left join skip_agg                on skip_agg.user_id = p.id
    left join sk                      on sk.user_id       = p.id
    left join pr                      on pr.user_id       = p.id
    left join rec                     on rec.user_id      = p.id
    left join rec_latest rl           on rl.user_id       = p.id
    left join prog                    on prog.user_id     = p.id
  ) q;

  return result;
end;
$$;

revoke all on function public.admin_user_usage() from public, anon;
grant execute on function public.admin_user_usage() to authenticated;

-- ============================================================================
-- admin_user_day_detail(target) — per-day / per-exercise completion for ONE
-- user. For every plan day (day-01…) it returns the day's exercises and, for
-- each, whether that user has ever completed it (via day_completions ticks),
-- how many times, and the last date — plus how many of the day's exercises are
-- done vs missed, and how many logged sessions that day has. Loaded on demand
-- when a user is opened in the Usage dashboard. Same open access as above.
-- ============================================================================
create or replace function public.admin_user_day_detail(target uuid)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  result jsonb;
begin
  with ex as (
    select
      ue.day_key,
      ue.id,
      ue.name,
      ue.sort,
      coalesce(sec.name, '') as section,
      (select count(distinct dc.date) from day_completions dc
         where dc.user_id = ue.user_id and dc.exercise_id = ue.id) as completions,
      (select max(dc.date) from day_completions dc
         where dc.user_id = ue.user_id and dc.exercise_id = ue.id) as last_date
    from user_plan_exercises ue
    left join user_plan_sections sec
      on sec.user_id = ue.user_id and sec.id = ue.section_id
    where ue.user_id = target
  ),
  per_day_ex as (
    select day_key,
      jsonb_agg(jsonb_build_object(
        'id', id, 'name', name, 'section', section,
        'done', completions > 0, 'completions', completions, 'lastDate', last_date
      ) order by sort) as exercises,
      count(*)                               as total,
      count(*) filter (where completions > 0) as done_count,
      max(last_date)                          as last_date
    from ex group by day_key
  ),
  workout_exercises as (
    select le.log_id,
      jsonb_agg(jsonb_build_object(
        'exerciseId', le.exercise_id,
        'name', le.name,
        'metric', le.metric,
        'targetSets', coalesce(
          nullif(to_jsonb(le) ->> 'target_sets', '')::int,
          nullif(substring(le.notes from '\[\[target-sets:([0-9]+)\]\]'), '')::int,
          (select ue.sets from user_plan_exercises ue
           where ue.user_id = target and (ue.id = le.exercise_id or lower(trim(ue.name)) = lower(trim(le.name)))
           order by case when ue.id = le.exercise_id then 0 else 1 end limit 1)
        ),
        'targetReps', le.target_reps,
        'targetHold', le.target_hold,
        'skipped', le.skipped,
        'sets', coalesce(set_rows.items, '[]'::jsonb)
      ) order by le.sort) as exercises
    from logged_exercises le
    left join lateral (
      select jsonb_agg(jsonb_build_object(
        'reps', ls.reps,
        'holdSeconds', ls.hold_seconds,
        'weightKg', ls.weight_kg,
        'rpe', ls.rpe,
        'done', ls.done
      ) order by ls.set_index) as items
      from logged_sets ls
      where ls.user_id = le.user_id and ls.logged_exercise_id = le.id
    ) set_rows on true
    where le.user_id = target
    group by le.log_id
  ),
  sess as (
    select wl.day_key, count(*) as cnt, max(wl.date) as last_date,
      jsonb_agg(jsonb_build_object(
        'id', wl.id,
        'date', wl.date,
        'startedAt', wl.started_at,
        'finishedAt', wl.finished_at,
        'title', wl.title,
        'durationSeconds', wl.duration_seconds,
        'totalSets', wl.total_sets,
        'totalReps', wl.total_reps,
        'totalVolumeKg', wl.total_volume_kg,
        'exercises', coalesce(we.exercises, '[]'::jsonb)
      ) order by wl.started_at desc) as workouts
    from workout_logs wl
    left join workout_exercises we on we.log_id = wl.id
    where wl.user_id = target
    group by wl.day_key
  ),
  day_rows as (
    select d.key, d.label, d.title, d.focus, d.is_rest, d.sort
    from user_plan_days d
    where d.user_id = target
    union all
    select distinct wl.day_key, 'Other', 'Additional training', '', false, 9999
    from workout_logs wl
    where wl.user_id = target
      and not exists (
        select 1 from user_plan_days d where d.user_id = target and d.key = wl.day_key
      )
  )
  select coalesce(jsonb_agg(jsonb_build_object(
    'key',       d.key,
    'label',     d.label,
    'title',     d.title,
    'focus',     d.focus,
    'isRest',    d.is_rest,
    'sort',      d.sort,
    'total',     coalesce(pde.total, 0),
    'doneCount', coalesce(pde.done_count, 0),
    'lastDate',  greatest(pde.last_date, s.last_date),
    'sessions',  coalesce(s.cnt, 0),
    'exercises', coalesce(pde.exercises, '[]'::jsonb),
    'workouts',  coalesce(s.workouts, '[]'::jsonb)
  ) order by d.sort, d.key), '[]'::jsonb)
  into result
  from day_rows d
  left join per_day_ex pde on pde.day_key = d.key
  left join sess s         on s.day_key   = d.key;

  return result;
end;
$$;

revoke all on function public.admin_user_day_detail(uuid) from public, anon;
grant execute on function public.admin_user_day_detail(uuid) to authenticated;


-- ===== schema/22_delete_account.sql =====
-- ============================================================================
-- 22_delete_account.sql — self-service account deletion
-- Deleting a row from auth.users cascades to every per-user public table
-- (they all `references auth.users(id) on delete cascade`). The cookie/anon
-- client cannot touch auth.users, so this SECURITY DEFINER function lets a
-- signed-in user delete ONLY their own account (auth.uid()).
-- NOTE: uploaded exercise images are NOT removed here — Supabase blocks raw
-- DELETEs on storage.objects ("use the Storage API instead"), so the API route
-- (/api/account/delete) clears them via the Storage API before calling this.
-- Depends on: 01 (auth)
-- ============================================================================

create or replace function public.delete_my_account()
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  uid uuid := auth.uid();
begin
  if uid is null then
    raise exception 'Not authenticated.' using errcode = '42501';
  end if;

  -- Delete the auth user; all public per-user rows cascade via their FKs.
  delete from auth.users where id = uid;
end;
$$;

revoke all on function public.delete_my_account() from public, anon;
grant execute on function public.delete_my_account() to authenticated;


-- ===== schema/23_exercise_library.sql =====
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
  add column if not exists video_url text;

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


-- ===== schema/24_session_target_sets.sql =====
-- Preserve the exercise set count prescribed by the plan at session time.
-- Existing session rows remain readable and have no assumed target count.
alter table public.logged_exercises
  add column if not exists target_sets integer;


-- ===== schema/25_usage_session_history.sql =====
-- ============================================================================
-- 25_usage_session_history.sql — include every session in user usage history
-- A SECURITY DEFINER function that bypasses RLS to return one summary row per
-- user (workouts, training days, push/pull/legs reps, cardio, skills, PRs,
-- recovery). The app currently has NO admin/user role split — every signed-in
-- user is effectively an admin — so this is callable by any authenticated user.
-- (To restrict it later: uncomment the all-list guard below and grant per role.)
-- Depends on: 00_extensions.sql, 01 (auth), 08 (sessions), 09 (skills),
--             10 (metrics), 12 (cardio), 13 (recovery), 14 (programme)
-- ============================================================================

create or replace function public.admin_user_usage()
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  result jsonb;
  -- caller_email text := coalesce(auth.jwt() ->> 'email', '');
  -- admin_emails text[] := array['shivam.s@trutech.org'];
begin
  -- No role split yet: any authenticated user may read usage for everyone.
  -- To lock this down later, uncomment:
  -- if not (caller_email = any(admin_emails)) then
  --   raise exception 'Not authorized (admin only).' using errcode = '42501';
  -- end if;

  with
  -- completed workout logs: counts, totals + distinct training dates
  wl as (
    select user_id,
           count(*)                            as cnt,
           coalesce(sum(total_sets), 0)        as sets,
           coalesce(sum(total_reps), 0)        as reps,
           coalesce(sum(total_volume_kg), 0)   as volume,
           coalesce(sum(duration_seconds), 0)  as dur,
           max(date)                           as last_date,
           array_agg(distinct date order by date) as dates
    from workout_logs group by user_id
  ),
  -- per-exercise completion ticks (the "day completed" count)
  dc as (
    select user_id, count(*) as days, array_agg(date order by date) as dates
    from (
      select user_id, date from day_completions
      union
      select user_id, date from workout_logs
    ) activity_dates
    group by user_id
  ),
  -- categorized reps/holds from logged sets (push / pull / legs)
  er as (
    select e.user_id,
      coalesce(sum(case when e.name ~* '(push|dip|press|hspu)'                      then coalesce(s.reps, 0) else 0 end), 0) as push_reps,
      coalesce(sum(case when e.name ~* '(pull|row|muscle|chin|lat)'                 then coalesce(s.reps, 0) else 0 end), 0) as pull_reps,
      coalesce(sum(case when e.name ~* '(squat|lunge|pistol|calf|glute|bridge|leg)' then coalesce(s.reps, 0) else 0 end), 0) as leg_reps,
      coalesce(sum(coalesce(s.reps, 0)), 0)         as all_reps,
      coalesce(sum(coalesce(s.hold_seconds, 0)), 0) as hold_sec
    from logged_exercises e
    left join logged_sets s
      on s.user_id = e.user_id and s.logged_exercise_id = e.id
    group by e.user_id
  ),
  run_agg as (
    select user_id, count(*) as cnt,
           coalesce(sum(distance_km), 0)  as km,
           coalesce(sum(duration_min), 0) as mins
    from runs group by user_id
  ),
  skip_agg as (
    select user_id, count(*) as cnt,
           coalesce(sum(skips), 0)        as total,
           coalesce(sum(duration_min), 0) as mins
    from skips group by user_id
  ),
  sk as (
    select user_id,
           count(*)                       as cnt,
           coalesce(round(avg(pct)), 0)   as avg_pct,
           coalesce(max(pct), 0)          as max_pct,
           count(*) filter (where pct >= 90) as mastered,
           jsonb_agg(jsonb_build_object('name', name, 'pct', pct, 'id', skill_id)
                     order by pct desc)   as list
    from user_skills group by user_id
  ),
  pr as (
    select user_id, jsonb_object_agg(metric_id, mx) as prs
    from (
      select user_id, metric_id, max(value) as mx
      from metric_entries group by user_id, metric_id
    ) t
    group by user_id
  ),
  rec as (
    select user_id, count(*) as cnt,
           coalesce(round(avg(readiness)::numeric, 1), 0) as avg_read,
           max(date) as last_date
    from recovery_entries group by user_id
  ),
  rec_latest as (
    select distinct on (user_id) user_id, readiness, sleep_min, date
    from recovery_entries order by user_id, date desc
  ),
  prog as (
    select user_id, count(*) filter (where status = 'completed') as completed
    from user_programme_days group by user_id
  )
  select coalesce(jsonb_agg(q.obj order by q.last_active desc nulls last), '[]'::jsonb)
  into result
  from (
    select
      greatest(wl.last_date::timestamptz, rec.last_date::timestamptz, p.created_at) as last_active,
      jsonb_build_object(
        'id',            p.id,
        'email',         p.email,
        'name',          coalesce(ap.name, p.full_name, split_part(coalesce(p.email, 'athlete'), '@', 1)),
        'avatar',        p.avatar_url,
        'onboarded',     p.onboarded,
        'joined',        p.created_at,
        'lastActive',    greatest(wl.last_date::timestamptz, rec.last_date::timestamptz, p.created_at),
        'currentWeek',   coalesce(us.current_week, 1),
        'startDate',     ap.start_date,
        'weightKg',      ap.weight_kg,
        'trainingDaysPerWeek', ap.training_days_per_week,
        'trainingDays',  coalesce(dc.days, coalesce(array_length(wl.dates, 1), 0)),
        'trainingDates', to_jsonb(coalesce(dc.dates, wl.dates, array[]::date[])),
        'workouts', jsonb_build_object(
          'count',            coalesce(wl.cnt, 0),
          'totalSets',        coalesce(wl.sets, 0),
          'totalReps',        coalesce(wl.reps, 0),
          'totalVolumeKg',    coalesce(wl.volume, 0),
          'totalDurationSec', coalesce(wl.dur, 0)
        ),
        'push',        coalesce(er.push_reps, 0),
        'pull',        coalesce(er.pull_reps, 0),
        'legs',        coalesce(er.leg_reps, 0),
        'holdSeconds', coalesce(er.hold_sec, 0),
        'cardio', jsonb_build_object(
          'runs',         coalesce(run_agg.cnt, 0),
          'runKm',        coalesce(run_agg.km, 0),
          'runMin',       coalesce(run_agg.mins, 0),
          'skipSessions', coalesce(skip_agg.cnt, 0),
          'skipCount',    coalesce(skip_agg.total, 0),
          'skipMin',      coalesce(skip_agg.mins, 0)
        ),
        'skills', jsonb_build_object(
          'count',    coalesce(sk.cnt, 0),
          'avgPct',   coalesce(sk.avg_pct, 0),
          'maxPct',   coalesce(sk.max_pct, 0),
          'mastered', coalesce(sk.mastered, 0),
          'list',     coalesce(sk.list, '[]'::jsonb)
        ),
        'prs',                   coalesce(pr.prs, '{}'::jsonb),
        'programmeDaysCompleted', coalesce(prog.completed, 0),
        'recovery', jsonb_build_object(
          'entries',         coalesce(rec.cnt, 0),
          'avgReadiness',    coalesce(rec.avg_read, 0),
          'latestReadiness', coalesce(rl.readiness, 0),
          'latestSleepMin',  coalesce(rl.sleep_min, 0)
        )
      ) as obj
    from profiles p
    left join user_settings  us       on us.user_id       = p.id
    left join athlete_profile ap      on ap.user_id       = p.id
    left join wl                      on wl.user_id       = p.id
    left join dc                      on dc.user_id       = p.id
    left join er                      on er.user_id       = p.id
    left join run_agg                 on run_agg.user_id  = p.id
    left join skip_agg                on skip_agg.user_id = p.id
    left join sk                      on sk.user_id       = p.id
    left join pr                      on pr.user_id       = p.id
    left join rec                     on rec.user_id      = p.id
    left join rec_latest rl           on rl.user_id       = p.id
    left join prog                    on prog.user_id     = p.id
  ) q;

  return result;
end;
$$;

revoke all on function public.admin_user_usage() from public, anon;
grant execute on function public.admin_user_usage() to authenticated;

-- ============================================================================
-- admin_user_day_detail(target) — per-day / per-exercise completion for ONE
-- user. For every plan day (day-01…) it returns the day's exercises and, for
-- each, whether that user has ever completed it (via day_completions ticks),
-- how many times, and the last date — plus how many of the day's exercises are
-- done vs missed, and how many logged sessions that day has. Loaded on demand
-- when a user is opened in the Usage dashboard. Same open access as above.
-- ============================================================================
create or replace function public.admin_user_day_detail(target uuid)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  result jsonb;
begin
  with ex as (
    select
      ue.day_key,
      ue.id,
      ue.name,
      ue.sort,
      coalesce(sec.name, '') as section,
      (select count(distinct dc.date) from day_completions dc
         where dc.user_id = ue.user_id and dc.exercise_id = ue.id) as completions,
      (select max(dc.date) from day_completions dc
         where dc.user_id = ue.user_id and dc.exercise_id = ue.id) as last_date
    from user_plan_exercises ue
    left join user_plan_sections sec
      on sec.user_id = ue.user_id and sec.id = ue.section_id
    where ue.user_id = target
  ),
  per_day_ex as (
    select day_key,
      jsonb_agg(jsonb_build_object(
        'id', id, 'name', name, 'section', section,
        'done', completions > 0, 'completions', completions, 'lastDate', last_date
      ) order by sort) as exercises,
      count(*)                               as total,
      count(*) filter (where completions > 0) as done_count,
      max(last_date)                          as last_date
    from ex group by day_key
  ),
  workout_exercises as (
    select le.log_id,
      jsonb_agg(jsonb_build_object(
        'exerciseId', le.exercise_id,
        'name', le.name,
        'metric', le.metric,
        'targetSets', coalesce(
          nullif(to_jsonb(le) ->> 'target_sets', '')::int,
          nullif(substring(le.notes from '\[\[target-sets:([0-9]+)\]\]'), '')::int,
          (select ue.sets from user_plan_exercises ue
           where ue.user_id = target and (ue.id = le.exercise_id or lower(trim(ue.name)) = lower(trim(le.name)))
           order by case when ue.id = le.exercise_id then 0 else 1 end limit 1)
        ),
        'targetReps', le.target_reps,
        'targetHold', le.target_hold,
        'skipped', le.skipped,
        'sets', coalesce(set_rows.items, '[]'::jsonb)
      ) order by le.sort) as exercises
    from logged_exercises le
    left join lateral (
      select jsonb_agg(jsonb_build_object(
        'reps', ls.reps,
        'holdSeconds', ls.hold_seconds,
        'weightKg', ls.weight_kg,
        'rpe', ls.rpe,
        'done', ls.done
      ) order by ls.set_index) as items
      from logged_sets ls
      where ls.user_id = le.user_id and ls.logged_exercise_id = le.id
    ) set_rows on true
    where le.user_id = target
    group by le.log_id
  ),
  sess as (
    select wl.day_key, count(*) as cnt, max(wl.date) as last_date,
      jsonb_agg(jsonb_build_object(
        'id', wl.id,
        'date', wl.date,
        'startedAt', wl.started_at,
        'finishedAt', wl.finished_at,
        'title', wl.title,
        'durationSeconds', wl.duration_seconds,
        'totalSets', wl.total_sets,
        'totalReps', wl.total_reps,
        'totalVolumeKg', wl.total_volume_kg,
        'exercises', coalesce(we.exercises, '[]'::jsonb)
      ) order by wl.started_at desc) as workouts
    from workout_logs wl
    left join workout_exercises we on we.log_id = wl.id
    where wl.user_id = target
    group by wl.day_key
  ),
  day_rows as (
    select d.key, d.label, d.title, d.focus, d.is_rest, d.sort
    from user_plan_days d
    where d.user_id = target
    union all
    select distinct wl.day_key, 'Other', 'Additional training', '', false, 9999
    from workout_logs wl
    where wl.user_id = target
      and not exists (
        select 1 from user_plan_days d where d.user_id = target and d.key = wl.day_key
      )
  )
  select coalesce(jsonb_agg(jsonb_build_object(
    'key',       d.key,
    'label',     d.label,
    'title',     d.title,
    'focus',     d.focus,
    'isRest',    d.is_rest,
    'sort',      d.sort,
    'total',     coalesce(pde.total, 0),
    'doneCount', coalesce(pde.done_count, 0),
    'lastDate',  greatest(pde.last_date, s.last_date),
    'sessions',  coalesce(s.cnt, 0),
    'exercises', coalesce(pde.exercises, '[]'::jsonb),
    'workouts',  coalesce(s.workouts, '[]'::jsonb)
  ) order by d.sort, d.key), '[]'::jsonb)
  into result
  from day_rows d
  left join per_day_ex pde on pde.day_key = d.key
  left join sess s         on s.day_key   = d.key;

  return result;
end;
$$;

revoke all on function public.admin_user_day_detail(uuid) from public, anon;
grant execute on function public.admin_user_day_detail(uuid) to authenticated;


-- ===== schema/19_grants.sql =====
-- ============================================================================
-- 19_grants.sql — role privileges for the API (the `authenticated` role)
-- Tables created via the SQL editor are NOT auto-granted to Supabase's
-- anon/authenticated roles, which causes "permission denied for table …"
-- even with RLS policies in place (RLS gates rows; GRANT gates the table).
-- This grants table/sequence/function access; RLS still restricts each row.
-- Run LAST. Idempotent.
-- ============================================================================

grant usage on schema public to anon, authenticated;

-- Full table access for signed-in users (row visibility still enforced by RLS).
grant select, insert, update, delete on all tables in schema public to authenticated;
-- Catalog reads for anon too (their RLS policies are "to authenticated", so this
-- is harmless, but keeps parity with Supabase defaults).
grant select on all tables in schema public to anon;

grant usage, select on all sequences in schema public to anon, authenticated;
grant execute on all functions in schema public to anon, authenticated;

-- Make the same grants apply to any tables/sequences/functions added later.
alter default privileges in schema public
  grant select, insert, update, delete on tables to authenticated;
alter default privileges in schema public
  grant select on tables to anon;
alter default privileges in schema public
  grant usage, select on sequences to anon, authenticated;
alter default privileges in schema public
  grant execute on functions to anon, authenticated;


