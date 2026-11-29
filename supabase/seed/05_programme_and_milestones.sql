-- ============================================================================
-- seed/05_programme_and_milestones.sql — 12-week scaffold + roadmap milestones
-- Source: data/programme.ts buildProgramme() + data/seed.ts DEFAULT_MILESTONES
-- Idempotent.
-- ============================================================================

-- 12-week programme: phase 1 (w1-4), phase 2 (w5-8), phase 3 (w9-12);
-- deload on weeks 4 & 8; evaluation on week 12.
insert into public.programme_template (week, phase, phase_name, is_deload, is_evaluation)
select
  w,
  case when w <= 4 then 1 when w <= 8 then 2 else 3 end as phase,
  case when w <= 4 then 'Foundation'
       when w <= 8 then 'Strength & Skill Development'
       else 'Consolidation & Testing' end as phase_name,
  (w = 4 or w = 8) as is_deload,
  (w = 12) as is_evaluation
from generate_series(1, 12) as w
on conflict (week) do update set
  phase = excluded.phase, phase_name = excluded.phase_name,
  is_deload = excluded.is_deload, is_evaluation = excluded.is_evaluation;

insert into public.milestone_catalog (id, title, phase, sort) values
  ('ms-musclup','First muscle-up','Year 1',1),
  ('ms-free-hs','First freestanding handstand','Year 1',2),
  ('ms-10s-hs','First 10-second handstand','Year 1',3),
  ('ms-tuck-planche','First tuck planche','Year 1',4),
  ('ms-tuck-fl','First tuck front lever','Year 1',5),
  ('ms-backlever','First back lever','Year 2',6),
  ('ms-flag','First human flag','Year 2',7),
  ('ms-oapu','First one-arm pull-up','Year 3',8),
  ('ms-freestyle','First freestyle performance','Year 3',9),
  ('ms-first-batch','First coaching batch','Years 4-6+',10),
  ('ms-academy','Academy launch','Years 4-6+',11)
on conflict (id) do update set
  title = excluded.title, phase = excluded.phase, sort = excluded.sort;
