-- ============================================================================
-- seed/07_plan_sections.sql — template sections + exercise→section mapping
-- Source: data/sitecontent.ts SiteDay.groups (Warm-up / Skill / Core …)
-- Must run AFTER seed/06 (which (re)creates plan_template_exercises).
-- Idempotent.
-- ============================================================================

insert into public.plan_template_sections (id, day_key, name, sort) values
  ('sec-mon-1','monday','Warm-up',1),
  ('sec-mon-2','monday','Planche Skill',2),
  ('sec-mon-3','monday','Push Strength',3),
  ('sec-mon-4','monday','Core Control',4),

  ('sec-tue-1','tuesday','Warm-up',1),
  ('sec-tue-2','tuesday','Explosive & Muscle-up',2),
  ('sec-tue-3','tuesday','Back Strength',3),
  ('sec-tue-4','tuesday','Core',4),

  ('sec-wed-1','wednesday','Handstand Balance',1),
  ('sec-wed-2','wednesday','Leg Strength',2),
  ('sec-wed-3','wednesday','Core',3),
  ('sec-wed-4','wednesday','Cardio',4),

  ('sec-thu-1','thursday','Planche Skill',1),
  ('sec-thu-2','thursday','Push Strength',2),
  ('sec-thu-3','thursday','Ring Stability',3),
  ('sec-thu-4','thursday','Core',4),

  ('sec-fri-1','friday','Front Lever',1),
  ('sec-fri-2','friday','Back Strength',2),
  ('sec-fri-3','friday','Scapular Control',3),
  ('sec-fri-4','friday','Core',4),

  ('sec-sat-1','saturday','Freestyle',1),
  ('sec-sat-2','saturday','Endurance',2),
  ('sec-sat-3','saturday','Mobility',3)
on conflict (id) do update set day_key = excluded.day_key, name = excluded.name, sort = excluded.sort;

-- Assign each template exercise to its section.
update public.plan_template_exercises set section_id = 'sec-mon-1' where id in ('pt-mon-01','pt-mon-02','pt-mon-03','pt-mon-04');
update public.plan_template_exercises set section_id = 'sec-mon-2' where id in ('pt-mon-05','pt-mon-06','pt-mon-07');
update public.plan_template_exercises set section_id = 'sec-mon-3' where id in ('pt-mon-08','pt-mon-09','pt-mon-10');
update public.plan_template_exercises set section_id = 'sec-mon-4' where id in ('pt-mon-11');

update public.plan_template_exercises set section_id = 'sec-tue-1' where id in ('pt-tue-01','pt-tue-02');
update public.plan_template_exercises set section_id = 'sec-tue-2' where id in ('pt-tue-03','pt-tue-04','pt-tue-05');
update public.plan_template_exercises set section_id = 'sec-tue-3' where id in ('pt-tue-06','pt-tue-07','pt-tue-08');
update public.plan_template_exercises set section_id = 'sec-tue-4' where id in ('pt-tue-09');

update public.plan_template_exercises set section_id = 'sec-wed-1' where id in ('pt-wed-01','pt-wed-02','pt-wed-03','pt-wed-04');
update public.plan_template_exercises set section_id = 'sec-wed-2' where id in ('pt-wed-05','pt-wed-06','pt-wed-07');
update public.plan_template_exercises set section_id = 'sec-wed-3' where id in ('pt-wed-08');
update public.plan_template_exercises set section_id = 'sec-wed-4' where id in ('pt-wed-09');

update public.plan_template_exercises set section_id = 'sec-thu-1' where id in ('pt-thu-01','pt-thu-02');
update public.plan_template_exercises set section_id = 'sec-thu-2' where id in ('pt-thu-03','pt-thu-04');
update public.plan_template_exercises set section_id = 'sec-thu-3' where id in ('pt-thu-05','pt-thu-06');
update public.plan_template_exercises set section_id = 'sec-thu-4' where id in ('pt-thu-07');

update public.plan_template_exercises set section_id = 'sec-fri-1' where id in ('pt-fri-01','pt-fri-02');
update public.plan_template_exercises set section_id = 'sec-fri-2' where id in ('pt-fri-03','pt-fri-04','pt-fri-06');
update public.plan_template_exercises set section_id = 'sec-fri-3' where id in ('pt-fri-05','pt-fri-07');
update public.plan_template_exercises set section_id = 'sec-fri-4' where id in ('pt-fri-08');

update public.plan_template_exercises set section_id = 'sec-sat-1' where id in ('pt-sat-01');
update public.plan_template_exercises set section_id = 'sec-sat-2' where id in ('pt-sat-02');
update public.plan_template_exercises set section_id = 'sec-sat-3' where id in ('pt-sat-03');
