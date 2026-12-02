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
