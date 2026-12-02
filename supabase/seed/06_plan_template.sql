-- ============================================================================
-- seed/06_plan_template.sql — default 10-DAY ROTATING CYCLE (days + exercises)
-- Source: data/programme.ts DEFAULT_PLAN (beginner skill + strength cycle).
-- Keys are day-01..day-10 (not weekdays): the app picks "today" from the
-- calendar date modulo the cycle length. Also derives exercise_catalog.
-- Idempotent. Clears the old (weekday) template first so re-seeding is clean.
-- ============================================================================

delete from public.plan_template_exercises;
delete from public.plan_template_sections;
delete from public.plan_template_days;

insert into public.plan_template_days (key, label, title, focus, is_rest, sort) values
  ('day-01','Day 1','Pull Strength','Build your first strict pull-up - negatives, band work and rows',false,1),
  ('day-02','Day 2','Push Strength','Push-up and dip strength, first planche and HSPU foundations',false,2),
  ('day-03','Day 3','Legs + Core','Lower-body strength, single-leg control and midline',false,3),
  ('day-04','Day 4','Active Recovery + Mobility','Light movement, mobility and short handstand prep',false,4),
  ('day-05','Day 5','Pull + Muscle-up Prep','More pulling strength plus the muscle-up grip and explosive pull',false,5),
  ('day-06','Day 6','Push + Handstand','Handstand balance plus pressing and dip strength',false,6),
  ('day-07','Day 7','Legs + Conditioning','Lower-body power and conditioning to stay lean',false,7),
  ('day-08','Day 8','Active Recovery + Mobility','Second recovery day - mobility, light handstand, easy cardio',false,8),
  ('day-09','Day 9','Skill + Full Body','Fresh skill practice plus a light full-body strength touch',false,9),
  ('day-10','Day 10','Rest','Full recovery - sleep, nutrition, light walking only',true,10)
on conflict (key) do update set
  label = excluded.label, title = excluded.title, focus = excluded.focus,
  is_rest = excluded.is_rest, sort = excluded.sort;

insert into public.plan_template_exercises
  (id, day_key, sort, name, metric, sets, reps, hold_seconds, rest_seconds, notes, skill_tag) values
  -- Day 1 — Pull Strength
  ('pt-d01-01','day-01',1,'Dead hang','hold',3,null,'15-30',60,'Warm-up - build grip',null),
  ('pt-d01-02','day-01',2,'Scapular pull-ups','reps',3,'8-10',null,45,'Shoulders down, no elbow bend',null),
  ('pt-d01-03','day-01',3,'Negative pull-ups','reps',4,'3-5',null,120,'Jump to the top, 2s hold, 3-5s lower',null),
  ('pt-d01-04','day-01',4,'Band-assisted pull-ups','reps',3,'5-8',null,120,'Only as many as stay strict',null),
  ('pt-d01-05','day-01',5,'Australian rows','reps',3,'8-12',null,90,'Lower the bar to make it harder',null),
  ('pt-d01-06','day-01',6,'Ring / inverted rows','reps',3,'8-12',null,90,null,null),
  ('pt-d01-07','day-01',7,'Hollow body hold','hold',3,null,'20-40',60,null,'dragonflag'),
  ('pt-d01-08','day-01',8,'Ring biceps curls','reps',2,'10-12',null,90,null,null),

  -- Day 2 — Push Strength
  ('pt-d02-01','day-02',1,'Wrist & shoulder prep','duration',1,null,'90',30,'Warm-up',null),
  ('pt-d02-02','day-02',2,'Push-ups (incline to full)','reps',4,'8-12',null,90,'Use an incline until you reach full depth',null),
  ('pt-d02-03','day-02',3,'Pseudo-planche push-ups','reps',3,'5-8',null,120,'Keep the scapula protracted','pseudoplanche'),
  ('pt-d02-04','day-02',4,'Planche lean','hold',3,null,'10-20',90,null,'planche'),
  ('pt-d02-05','day-02',5,'Dips (bench to parallel bar)','reps',3,'5-8',null,120,'Bench/support-assisted until strong',null),
  ('pt-d02-06','day-02',6,'Pike push-ups','reps',3,'6-10',null,90,null,'hspu'),
  ('pt-d02-07','day-02',7,'Diamond push-ups','reps',2,'8-12',null,60,null,null),
  ('pt-d02-08','day-02',8,'Hollow rocks','reps',3,'12-16',null,60,null,null),

  -- Day 3 — Legs + Core
  ('pt-d03-01','day-03',1,'Leg swings & hip openers','duration',1,null,'90',30,'Warm-up',null),
  ('pt-d03-02','day-03',2,'Bodyweight squats','reps',4,'15-20',null,90,null,null),
  ('pt-d03-03','day-03',3,'Bulgarian split squats','reps',3,'8-12 each leg',null,90,null,null),
  ('pt-d03-04','day-03',4,'Pistol squat progression','reps',3,'3-6 each leg',null,90,'Box/assisted until controlled','pistol'),
  ('pt-d03-05','day-03',5,'Nordic curl negatives','reps',3,'4-6',null,90,null,null),
  ('pt-d03-06','day-03',6,'Calf raises','reps',3,'15-20',null,60,null,null),
  ('pt-d03-07','day-03',7,'Hanging knee raises','reps',3,'8-12',null,90,null,'lsit'),
  ('pt-d03-08','day-03',8,'Plank','hold',3,null,'30-45',60,null,null),

  -- Day 4 — Active Recovery + Mobility
  ('pt-d04-01','day-04',1,'Full-body mobility flow','duration',1,null,'900',0,'Shoulders, hips, wrists, thoracic - slow',null),
  ('pt-d04-02','day-04',2,'Handstand wrist & shoulder prep','duration',1,null,'300',0,'Daily handstand prep - frequency over intensity','handstand'),
  ('pt-d04-03','day-04',3,'Easy zone-2 cardio','duration',1,null,'1200-1800',0,'20-30 min walk/cycle - stay lean',null),
  ('pt-d04-04','day-04',4,'Deep stretch & foam roll','duration',1,null,'600',0,'Hamstrings, hips, chest',null),

  -- Day 5 — Pull + Muscle-up Prep
  ('pt-d05-01','day-05',1,'Dead hang + scap pulls','hold',2,null,'30',60,'Warm-up',null),
  ('pt-d05-02','day-05',2,'Pull-ups or negatives','reps',4,'3-6',null,120,'Strict reps if you have them, else slow negatives',null),
  ('pt-d05-03','day-05',3,'False-grip hang','hold',3,null,'10-20',90,'Builds the muscle-up grip','muscleup'),
  ('pt-d05-04','day-05',4,'Explosive / chest-to-bar attempts','reps',4,'2-4',null,150,'Pull as high and as fast as you can','muscleup'),
  ('pt-d05-05','day-05',5,'Tuck front lever hold','hold',3,null,'8-15',120,null,'frontlever'),
  ('pt-d05-06','day-05',6,'Ring rows','reps',3,'8-12',null,90,null,null),
  ('pt-d05-07','day-05',7,'Hanging knee raises','reps',3,'8-12',null,90,null,'lsit'),

  -- Day 6 — Push + Handstand
  ('pt-d06-01','day-06',1,'Wrist & shoulder prep','duration',1,null,'120',30,'Warm-up',null),
  ('pt-d06-02','day-06',2,'Wall plank (hollow)','hold',2,null,'30-45',60,null,'handstand'),
  ('pt-d06-03','day-06',3,'Chest-to-wall handstand hold','hold',4,null,'20-45',90,'Ribs in, push tall, point the toes','handstand'),
  ('pt-d06-04','day-06',4,'Pike push-ups / wall HSPU negatives','reps',3,'5-8',null,120,null,'hspu'),
  ('pt-d06-05','day-06',5,'Dips','reps',3,'5-8',null,120,'Parallel bar; try rings when stable','ringdips'),
  ('pt-d06-06','day-06',6,'Push-ups','reps',3,'10-15',null,90,null,null),
  ('pt-d06-07','day-06',7,'Hollow body hold','hold',3,null,'20-40',60,null,'dragonflag'),

  -- Day 7 — Legs + Conditioning
  ('pt-d07-01','day-07',1,'Leg swings & ankle prep','duration',1,null,'90',30,'Warm-up',null),
  ('pt-d07-02','day-07',2,'Squats / jump squats','reps',4,'12-15',null,90,null,null),
  ('pt-d07-03','day-07',3,'Walking lunges','reps',3,'10 each leg',null,90,null,null),
  ('pt-d07-04','day-07',4,'Step-ups','reps',3,'10 each leg',null,60,null,null),
  ('pt-d07-05','day-07',5,'Skipping intervals','duration',1,null,'600',0,'30s on / 30s off x 10',null),
  ('pt-d07-06','day-07',6,'Easy-moderate run','duration',1,null,'1200-1500',0,'20-25 min',null),
  ('pt-d07-07','day-07',7,'Side plank','hold',3,null,'20-40 each side',60,null,null),

  -- Day 8 — Active Recovery + Mobility
  ('pt-d08-01','day-08',1,'Full-body mobility flow','duration',1,null,'900',0,'Slow, controlled',null),
  ('pt-d08-02','day-08',2,'Handstand wall holds (easy)','hold',3,null,'20-40',60,'Light practice - little and often','handstand'),
  ('pt-d08-03','day-08',3,'Easy zone-2 cardio','duration',1,null,'1200-1800',0,'20-30 min easy',null),
  ('pt-d08-04','day-08',4,'Stretch & breathe','duration',1,null,'600',0,null,null),

  -- Day 9 — Skill + Full Body
  ('pt-d09-01','day-09',1,'Handstand free practice','duration',1,null,'600',0,'Fresh - chase balance','handstand'),
  ('pt-d09-02','day-09',2,'Tuck front lever hold','hold',3,null,'8-15',120,null,'frontlever'),
  ('pt-d09-03','day-09',3,'Skin the cat / tuck back lever','reps',3,'3-5',null,90,'Ease slowly into the shoulders','backlever'),
  ('pt-d09-04','day-09',4,'Ring support + dips','reps',3,'5-8',null,120,null,'ringdips'),
  ('pt-d09-05','day-09',5,'Pull-ups or rows','reps',3,'5-10',null,120,null,null),
  ('pt-d09-06','day-09',6,'L-sit (tuck to full)','hold',3,null,'10-20',90,null,'lsit'),
  ('pt-d09-07','day-09',7,'Dragon flag negatives','reps',3,'3-5',null,90,null,'dragonflag')
on conflict (id) do update set
  day_key = excluded.day_key, sort = excluded.sort, name = excluded.name,
  metric = excluded.metric, sets = excluded.sets, reps = excluded.reps,
  hold_seconds = excluded.hold_seconds, rest_seconds = excluded.rest_seconds,
  notes = excluded.notes, skill_tag = excluded.skill_tag;
  -- Day 10 — Rest (no exercises)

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
