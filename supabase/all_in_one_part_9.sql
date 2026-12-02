-- Phase 9/12: seed 07 plan sections. Apply after phase 8.

-- ===== seed/07_plan_sections.sql =====
-- ============================================================================
-- seed/07_plan_sections.sql — template sections + exercise→section mapping
-- Source: the 10-day DEFAULT_PLAN structure (Warm-up / Skill / Strength / Core).
-- Must run AFTER seed/06 (which (re)creates plan_template_days + exercises).
-- Idempotent.
-- ============================================================================

delete from public.plan_template_sections;

insert into public.plan_template_sections (id, day_key, name, sort) values
  ('sec-d01-1','day-01','Warm-up',1),
  ('sec-d01-2','day-01','Pull Strength',2),
  ('sec-d01-3','day-01','Rows & Arms',3),
  ('sec-d01-4','day-01','Core',4),

  ('sec-d02-1','day-02','Warm-up',1),
  ('sec-d02-2','day-02','Push Strength',2),
  ('sec-d02-3','day-02','Dips & Triceps',3),
  ('sec-d02-4','day-02','Core',4),

  ('sec-d03-1','day-03','Warm-up',1),
  ('sec-d03-2','day-03','Leg Strength',2),
  ('sec-d03-3','day-03','Core',3),

  ('sec-d04-1','day-04','Mobility & Prep',1),
  ('sec-d04-2','day-04','Light Cardio',2),
  ('sec-d04-3','day-04','Cooldown',3),

  ('sec-d05-1','day-05','Warm-up',1),
  ('sec-d05-2','day-05','Pull Strength',2),
  ('sec-d05-3','day-05','Muscle-up Prep',3),
  ('sec-d05-4','day-05','Lever & Core',4),

  ('sec-d06-1','day-06','Warm-up',1),
  ('sec-d06-2','day-06','Handstand',2),
  ('sec-d06-3','day-06','Push Strength',3),
  ('sec-d06-4','day-06','Core',4),

  ('sec-d07-1','day-07','Warm-up',1),
  ('sec-d07-2','day-07','Leg Strength',2),
  ('sec-d07-3','day-07','Conditioning',3),
  ('sec-d07-4','day-07','Core',4),

  ('sec-d08-1','day-08','Mobility & Skill',1),
  ('sec-d08-2','day-08','Light Cardio',2),
  ('sec-d08-3','day-08','Cooldown',3),

  ('sec-d09-1','day-09','Skill Practice',1),
  ('sec-d09-2','day-09','Strength',2),
  ('sec-d09-3','day-09','Core',3)
on conflict (id) do update set day_key = excluded.day_key, name = excluded.name, sort = excluded.sort;

-- Assign each template exercise to its section.
update public.plan_template_exercises set section_id = 'sec-d01-1' where id in ('pt-d01-01','pt-d01-02');
update public.plan_template_exercises set section_id = 'sec-d01-2' where id in ('pt-d01-03','pt-d01-04');
update public.plan_template_exercises set section_id = 'sec-d01-3' where id in ('pt-d01-05','pt-d01-06','pt-d01-08');
update public.plan_template_exercises set section_id = 'sec-d01-4' where id in ('pt-d01-07');

update public.plan_template_exercises set section_id = 'sec-d02-1' where id in ('pt-d02-01');
update public.plan_template_exercises set section_id = 'sec-d02-2' where id in ('pt-d02-02','pt-d02-03','pt-d02-04');
update public.plan_template_exercises set section_id = 'sec-d02-3' where id in ('pt-d02-05','pt-d02-06','pt-d02-07');
update public.plan_template_exercises set section_id = 'sec-d02-4' where id in ('pt-d02-08');

update public.plan_template_exercises set section_id = 'sec-d03-1' where id in ('pt-d03-01');
update public.plan_template_exercises set section_id = 'sec-d03-2' where id in ('pt-d03-02','pt-d03-03','pt-d03-04','pt-d03-05','pt-d03-06');
update public.plan_template_exercises set section_id = 'sec-d03-3' where id in ('pt-d03-07','pt-d03-08');

update public.plan_template_exercises set section_id = 'sec-d04-1' where id in ('pt-d04-01','pt-d04-02');
update public.plan_template_exercises set section_id = 'sec-d04-2' where id in ('pt-d04-03');
update public.plan_template_exercises set section_id = 'sec-d04-3' where id in ('pt-d04-04');

update public.plan_template_exercises set section_id = 'sec-d05-1' where id in ('pt-d05-01');
update public.plan_template_exercises set section_id = 'sec-d05-2' where id in ('pt-d05-02');
update public.plan_template_exercises set section_id = 'sec-d05-3' where id in ('pt-d05-03','pt-d05-04');
update public.plan_template_exercises set section_id = 'sec-d05-4' where id in ('pt-d05-05','pt-d05-06','pt-d05-07');

update public.plan_template_exercises set section_id = 'sec-d06-1' where id in ('pt-d06-01');
update public.plan_template_exercises set section_id = 'sec-d06-2' where id in ('pt-d06-02','pt-d06-03');
update public.plan_template_exercises set section_id = 'sec-d06-3' where id in ('pt-d06-04','pt-d06-05','pt-d06-06');
update public.plan_template_exercises set section_id = 'sec-d06-4' where id in ('pt-d06-07');

update public.plan_template_exercises set section_id = 'sec-d07-1' where id in ('pt-d07-01');
update public.plan_template_exercises set section_id = 'sec-d07-2' where id in ('pt-d07-02','pt-d07-03','pt-d07-04');
update public.plan_template_exercises set section_id = 'sec-d07-3' where id in ('pt-d07-05','pt-d07-06');
update public.plan_template_exercises set section_id = 'sec-d07-4' where id in ('pt-d07-07');

update public.plan_template_exercises set section_id = 'sec-d08-1' where id in ('pt-d08-01','pt-d08-02');
update public.plan_template_exercises set section_id = 'sec-d08-2' where id in ('pt-d08-03');
update public.plan_template_exercises set section_id = 'sec-d08-3' where id in ('pt-d08-04');

update public.plan_template_exercises set section_id = 'sec-d09-1' where id in ('pt-d09-01','pt-d09-02','pt-d09-03');
update public.plan_template_exercises set section_id = 'sec-d09-2' where id in ('pt-d09-04','pt-d09-05');
update public.plan_template_exercises set section_id = 'sec-d09-3' where id in ('pt-d09-06','pt-d09-07');


