alter table public.logged_exercises add column if not exists form_summary jsonb;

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
        'form', le.form_summary,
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
