-- ============================================================================
-- seed/06_plan_template.sql — default weekly split (days + exercises)
-- Source: data/programme.ts DEFAULT_PLAN
-- Also derives exercise_catalog from the distinct movements in the plan.
-- Idempotent.
-- ============================================================================

insert into public.plan_template_days (key, label, title, focus, is_rest, sort) values
  ('monday','Monday','Planche + Push','Straight-arm pushing strength and pressing volume',false,1),
  ('tuesday','Tuesday','Pull + Muscle-up','Vertical pulling power and muscle-up transition',false,2),
  ('wednesday','Wednesday','Handstand + Legs + Cardio','Balance, lower body and easy conditioning',false,3),
  ('thursday','Thursday','Planche + Push','Planche development and pressing',false,4),
  ('friday','Friday','Front Lever + Pull','Horizontal pulling and front lever progression',false,5),
  ('saturday','Saturday','Freestyle + Endurance + Mobility','Skill play, aerobic base and mobility',false,6),
  ('sunday','Sunday','Rest','Full recovery',true,7)
on conflict (key) do update set
  label = excluded.label, title = excluded.title, focus = excluded.focus,
  is_rest = excluded.is_rest, sort = excluded.sort;

delete from public.plan_template_exercises;

insert into public.plan_template_exercises
  (id, day_key, sort, name, metric, sets, reps, hold_seconds, rest_seconds, notes, skill_tag) values
  -- Monday — Planche + Push
  ('pt-mon-01','monday',1,'Wrist circles','duration',1,null,'60',30,'Warm-up',null),
  ('pt-mon-02','monday',2,'Palm pulses','reps',2,'15',null,30,null,null),
  ('pt-mon-03','monday',3,'Wrist extensions','reps',2,'15',null,30,null,null),
  ('pt-mon-04','monday',4,'Scapular push-ups','reps',2,'12',null,45,null,null),
  ('pt-mon-05','monday',5,'Planche leans','hold',4,null,'12-20',90,null,'planche'),
  ('pt-mon-06','monday',6,'Frog stand','hold',3,null,'15-20',90,null,'planche'),
  ('pt-mon-07','monday',7,'Pseudo-planche push-ups','reps',3,'6-8',null,120,null,'planche'),
  ('pt-mon-08','monday',8,'Ring dips','reps',3,'6-10',null,120,null,null),
  ('pt-mon-09','monday',9,'Pike push-ups','reps',3,'8-10',null,90,null,'handstand'),
  ('pt-mon-10','monday',10,'Ring push-ups','reps',2,'10-12',null,90,null,null),
  ('pt-mon-11','monday',11,'Hollow body hold','hold',3,null,'30-40',60,null,null),

  -- Tuesday — Pull + Muscle-up
  ('pt-tue-01','tuesday',1,'Dead hang','hold',2,null,'20',60,'Warm-up',null),
  ('pt-tue-02','tuesday',2,'Scapular pull-ups','reps',2,'10',null,45,null,null),
  ('pt-tue-03','tuesday',3,'Explosive pull-ups','reps',5,'3',null,120,null,'muscleup'),
  ('pt-tue-04','tuesday',4,'Chest-to-bar pull-ups','reps',3,'3-5',null,120,null,'muscleup'),
  ('pt-tue-05','tuesday',5,'Low-bar muscle-up transitions','reps',3,'3-5',null,150,null,'muscleup'),
  ('pt-tue-06','tuesday',6,'Strict pull-ups','reps',3,'5-7',null,120,null,null),
  ('pt-tue-07','tuesday',7,'Ring rows','reps',3,'10-12',null,90,null,null),
  ('pt-tue-08','tuesday',8,'Ring chin-ups','reps',2,'6-8',null,90,null,null),
  ('pt-tue-09','tuesday',9,'Hanging leg raises','reps',3,'8-12',null,90,null,null),

  -- Wednesday — Handstand + Legs + Cardio
  ('pt-wed-01','wednesday',1,'Wall handstand','hold',2,null,'40-60',90,null,'handstand'),
  ('pt-wed-02','wednesday',2,'Wall heel pulls','reps',4,'4-6',null,90,null,'handstand'),
  ('pt-wed-03','wednesday',3,'Freestanding kick-ups','reps',1,'10 attempts',null,90,null,'handstand'),
  ('pt-wed-04','wednesday',4,'Handstand weight shifts','reps',3,'5 each side',null,90,null,'handstand'),
  ('pt-wed-05','wednesday',5,'Bulgarian split squats','reps',3,'10 each leg',null,90,null,null),
  ('pt-wed-06','wednesday',6,'Squats','reps',3,'12-15',null,90,null,null),
  ('pt-wed-07','wednesday',7,'Calf raises','reps',3,'15-20',null,60,null,null),
  ('pt-wed-08','wednesday',8,'L-sit','hold',3,null,'15-20',90,null,null),
  ('pt-wed-09','wednesday',9,'Easy cardio','duration',1,null,'600-900',0,'10-15 min easy',null),

  -- Thursday — Planche + Push
  ('pt-thu-01','thursday',1,'Planche leans','hold',3,null,'12-15',90,null,'planche'),
  ('pt-thu-02','thursday',2,'Tuck planche progression','hold',4,null,'5-8',120,'Only if ready','planche'),
  ('pt-thu-03','thursday',3,'Planche lean push-ups','reps',3,'5-6',null,120,null,'planche'),
  ('pt-thu-04','thursday',4,'Feet-elevated push-ups','reps',3,'10-12',null,90,null,null),
  ('pt-thu-05','thursday',5,'Ring support hold','hold',3,null,'20',90,null,null),
  ('pt-thu-06','thursday',6,'Ring triceps extensions','reps',2,'10-12',null,90,null,null),
  ('pt-thu-07','thursday',7,'Side plank','hold',3,null,'30 each side',60,null,null),

  -- Friday — Front Lever + Pull
  ('pt-fri-01','friday',1,'Tuck front lever','hold',4,null,'8-12',120,null,'frontlever'),
  ('pt-fri-02','friday',2,'Tuck front lever rows','reps',3,'5-8',null,120,null,'frontlever'),
  ('pt-fri-03','friday',3,'Pull-ups','reps',3,'5-6',null,120,null,null),
  ('pt-fri-04','friday',4,'Ring rows','reps',3,'10',null,90,null,null),
  ('pt-fri-05','friday',5,'Ring face pulls','reps',3,'12',null,60,null,null),
  ('pt-fri-06','friday',6,'Ring curls','reps',2,'10-12',null,90,null,null),
  ('pt-fri-07','friday',7,'Dead hangs','hold',2,null,'30-45',90,null,null),
  ('pt-fri-08','friday',8,'Reverse crunches','reps',3,'15',null,60,null,null),

  -- Saturday — Freestyle + Endurance + Mobility
  ('pt-sat-01','saturday',1,'Freestyle practice','duration',1,null,'900-1200',0,'15-20 min',null),
  ('pt-sat-02','saturday',2,'Running','duration',1,null,'1800-2400',0,'30-40 min comfortable',null),
  ('pt-sat-03','saturday',3,'Mobility','duration',1,null,'600-900',0,'10-15 min',null);

-- Derive a de-duplicated exercise library from the plan (stable hash ids).
insert into public.exercise_catalog
  (id, name, metric, default_sets, default_reps, default_hold, rest_seconds, notes, skill_tag, sort)
select distinct on (lower(name))
  'exc-' || substr(md5(lower(name)), 1, 12),
  name, metric, sets, reps, hold_seconds, rest_seconds, notes, skill_tag, sort
from public.plan_template_exercises
order by lower(name), sort
on conflict (id) do update set
  name = excluded.name, metric = excluded.metric, skill_tag = excluded.skill_tag;
