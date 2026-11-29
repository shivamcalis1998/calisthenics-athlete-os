-- ============================================================================
-- seed/02_skills.sql — skill catalog + progression ladders
-- Source: data/skills.ts DEFAULT_SKILLS
-- Idempotent.
-- ============================================================================

insert into public.skill_catalog (id, name, vis, note, sort) values
  ('planche',    'Planche',          'img:planche',  'Static strength skill. Lean until the wrists load, protract and keep the hips level.', 1),
  ('frontlever', 'Front Lever',      'frontLever',   'Depress the scapula, hollow the body, pull the bar toward the hips.', 2),
  ('backlever',  'Back Lever',       'backLever',    'Shoulder extension skill. Go slowly through skin-the-cat before holding.', 3),
  ('handstand',  'Handstand',        'handstand',    'Stack wrists, shoulders, hips. Spread fingers, push the floor away.', 4),
  ('muscleup',   'Muscle-up',        'img:muscleUp', 'Next milestone: first muscle-up (60% on the programme milestone).', 5),
  ('humanflag',  'Human Flag',       'humanFlag',    'Push with the bottom arm, pull with the top; lateral core is the limiter.', 6),
  ('lsit',       'L-Sit',            'lsit',         'Depress shoulders, lock knees, point toes.', 7),
  ('onearm',     'One-Arm Pull-up',  'oneArm',       'Long-term goal. Build weighted pulling and archer volume first.', 8)
on conflict (id) do update
  set name = excluded.name, vis = excluded.vis, note = excluded.note, sort = excluded.sort;

delete from public.skill_catalog_steps where skill_id in
  ('planche','frontlever','backlever','handstand','muscleup','humanflag','lsit','onearm');

insert into public.skill_catalog_steps (skill_id, step_index, label) values
  ('planche',0,'Planche lean'),('planche',1,'Frog stand'),('planche',2,'Tuck planche'),
  ('planche',3,'Advanced tuck'),('planche',4,'Straddle planche'),('planche',5,'Full planche'),

  ('frontlever',0,'Dead hang'),('frontlever',1,'Tuck front lever'),('frontlever',2,'Advanced tuck'),
  ('frontlever',3,'One-leg'),('frontlever',4,'Straddle'),('frontlever',5,'Full front lever'),

  ('backlever',0,'Skin the cat'),('backlever',1,'Tuck back lever'),('backlever',2,'Advanced tuck'),
  ('backlever',3,'Straddle'),('backlever',4,'Full back lever'),

  ('handstand',0,'Wall plank'),('handstand',1,'Chest-to-wall'),('handstand',2,'Kick-up to wall'),
  ('handstand',3,'Freestanding'),('handstand',4,'Handstand walk'),

  ('muscleup',0,'Explosive pull-up'),('muscleup',1,'Chest-to-bar'),('muscleup',2,'Low-bar transition'),
  ('muscleup',3,'Bar muscle-up'),('muscleup',4,'Strict muscle-up'),

  ('humanflag',0,'Vertical flag'),('humanflag',1,'Tuck flag'),('humanflag',2,'Straddle flag'),
  ('humanflag',3,'Full flag'),

  ('lsit',0,'Tuck L-sit'),('lsit',1,'One-leg L-sit'),('lsit',2,'Full L-sit'),('lsit',3,'V-sit'),

  ('onearm',0,'Weighted pull-up'),('onearm',1,'Archer pull-up'),('onearm',2,'Assisted one-arm'),
  ('onearm',3,'Eccentric one-arm'),('onearm',4,'One-arm pull-up');
