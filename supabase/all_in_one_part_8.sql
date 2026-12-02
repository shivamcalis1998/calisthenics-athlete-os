-- Phase 8/12: exercise catalog derived from plan. Apply after phase 7.

-- Derive a de-duplicated exercise library from the plan (stable hash ids).
insert into public.exercise_catalog as catalog
  (id, name, metric, default_sets, default_reps, default_hold, rest_seconds, notes, skill_tag, sort)
select distinct on (lower(plan.name))
  'exc-' || substr(md5(lower(plan.name)), 1, 12),
  plan.name, plan.metric, plan.sets, plan.reps, plan.hold_seconds, plan.rest_seconds, plan.notes, plan.skill_tag, plan.sort
from public.plan_template_exercises as plan
where true
order by lower(plan.name), plan.sort
on conflict (id) do update set
  metric = excluded.metric, skill_tag = excluded.skill_tag
where catalog.metric is distinct from excluded.metric
   or catalog.skill_tag is distinct from excluded.skill_tag;


