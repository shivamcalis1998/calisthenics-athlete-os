-- ============================================================================
-- seed/02_skills.sql — skill catalog + progression ladders
-- Source: data/skillLibrary.ts SKILL_LIBRARY (kept in sync)
-- Idempotent. Re-running ADDS any new skills to existing users too (the
-- provisioning RPC inserts catalog skills they don't yet have).
-- ============================================================================

insert into public.skill_catalog (id, name, vis, note, sort) values
  ('planche',       'Planche',                 'img:planche',  'Straight-arm pushing hold. Protract hard, lean until the wrists load, keep the hips level.', 1),
  ('pseudoplanche', 'Pseudo-Planche Push-up',  'psPush',       'Hands low by the hips, scapula fully protracted, lean forward - the protraction is what keeps collapsing. Build the protracted hold first.', 2),
  ('ninety',        '90-degree Push-up',       'plancheLean',  'Bent-arm planche push-up. Build a strong pseudo-planche push-up and planche lean first.', 3),
  ('hspu',          'Handstand Push-up',       'wallHS',       'Vertical pressing power. Build pike strength, add range on the wall, then go freestanding.', 4),
  ('ringdips',      'Ring Dips',               'ringPush',     'The rings fight you for balance. Own the support hold, turn the rings out, then add depth and load.', 5),
  ('muscleup',      'Muscle-up',               'img:muscleUp', 'Bar pull-to-dip transition. Explosive chest-to-bar pulling plus a confident false grip unlock the turnover.', 6),
  ('ringmuscleup',  'Ring Muscle-up',          'muscleUp',     'The hardest muscle-up - the rings add instability on top of the false grip. Own ring dips and a false-grip pull-up first.', 7),
  ('frontlever',    'Front Lever',             'frontLever',   'Depress and retract the scapula, hollow the body, drive the bar toward the hips.', 8),
  ('backlever',     'Back Lever',              'backLever',    'Shoulder-extension hold. Earn the German hang before holding - go slow.', 9),
  ('onearm',        'One-Arm Pull-up',         'oneArm',       'Long-term pulling goal. Bank weighted pull-up and archer volume first.', 10),
  ('handstand',     'Handstand',               'handstand',    'Stack wrists, shoulders and hips. Spread the fingers and push the floor away.', 11),
  ('humanflag',     'Human Flag',              'humanFlag',    'Push with the bottom arm, pull with the top; lateral core and shoulders are the limiter.', 12),
  ('lsit',          'L-Sit',                   'lsit',         'Depress the shoulders, lock the knees, point the toes. Compression sets the ceiling.', 13),
  ('dragonflag',    'Dragon Flag',             'hollow',       'Full-body anterior core. Keep the body rigid and lower under control - no piking.', 14),
  ('pistol',        'Pistol Squat',            'squat',        'Single-leg squat. Ankle mobility and a controlled deep squat come first.', 15)
on conflict (id) do update
  set name = excluded.name, vis = excluded.vis, note = excluded.note, sort = excluded.sort;

delete from public.skill_catalog_steps where skill_id in
  ('planche','pseudoplanche','ninety','hspu','ringdips','muscleup','ringmuscleup',
   'frontlever','backlever','onearm','handstand','humanflag','lsit','dragonflag','pistol');

insert into public.skill_catalog_steps (skill_id, step_index, label) values
  ('planche',0,'Planche lean'),('planche',1,'Frog stand'),('planche',2,'Tuck planche'),
  ('planche',3,'Advanced tuck planche'),('planche',4,'Straddle planche'),('planche',5,'Full planche'),

  ('pseudoplanche',0,'Protracted plank hold'),('pseudoplanche',1,'Pseudo-planche hold'),
  ('pseudoplanche',2,'Pseudo-planche push-up (slight lean)'),('pseudoplanche',3,'Deep pseudo-planche push-up'),
  ('pseudoplanche',4,'Feet-elevated pseudo-planche push-up'),('pseudoplanche',5,'Full-lean pseudo-planche push-up'),

  ('ninety',0,'Pseudo-planche push-up'),('ninety',1,'Deep pseudo-planche push-up'),
  ('ninety',2,'Planche-lean push-up'),('ninety',3,'Tuck 90-degree hold'),
  ('ninety',4,'Straddle 90-degree push-up'),('ninety',5,'Full 90-degree push-up'),

  ('hspu',0,'Pike push-up'),('hspu',1,'Feet-elevated pike push-up'),('hspu',2,'Wall HSPU negative'),
  ('hspu',3,'Wall HSPU (full range)'),('hspu',4,'Deficit wall HSPU'),('hspu',5,'Freestanding HSPU'),

  ('ringdips',0,'Parallel-bar dips'),('ringdips',1,'Ring support hold'),
  ('ringdips',2,'Ring support turned out (RTO)'),('ringdips',3,'Ring dip negatives'),
  ('ringdips',4,'Ring dips'),('ringdips',5,'Ring dips turned out'),('ringdips',6,'Weighted ring dips'),

  ('muscleup',0,'Explosive pull-up'),('muscleup',1,'Chest-to-bar pull-up'),
  ('muscleup',2,'False-grip hang & pull'),('muscleup',3,'Transition negative'),
  ('muscleup',4,'Low-bar / jumping muscle-up'),('muscleup',5,'Bar muscle-up'),

  ('ringmuscleup',0,'Ring support hold (RTO)'),('ringmuscleup',1,'False-grip ring row'),
  ('ringmuscleup',2,'False-grip ring pull-up'),('ringmuscleup',3,'Ring dips'),
  ('ringmuscleup',4,'Ring transition negative'),('ringmuscleup',5,'Banded / jumping ring muscle-up'),
  ('ringmuscleup',6,'Strict ring muscle-up'),

  ('frontlever',0,'Tuck front lever'),('frontlever',1,'Advanced tuck front lever'),
  ('frontlever',2,'One-leg front lever'),('frontlever',3,'Straddle front lever'),
  ('frontlever',4,'Half-lay front lever'),('frontlever',5,'Full front lever'),

  ('backlever',0,'Skin the cat'),('backlever',1,'German hang'),('backlever',2,'Tuck back lever'),
  ('backlever',3,'Advanced tuck back lever'),('backlever',4,'One-leg back lever'),
  ('backlever',5,'Straddle back lever'),('backlever',6,'Full back lever'),

  ('onearm',0,'Weighted pull-up'),('onearm',1,'Archer pull-up'),('onearm',2,'Typewriter pull-up'),
  ('onearm',3,'Assisted one-arm (band)'),('onearm',4,'One-arm negative'),('onearm',5,'One-arm pull-up'),

  ('handstand',0,'Wrist prep & wall plank'),('handstand',1,'Chest-to-wall hold'),
  ('handstand',2,'Kick-up to wall'),('handstand',3,'Heel-pull balance'),
  ('handstand',4,'Freestanding handstand'),('handstand',5,'Handstand walk'),

  ('humanflag',0,'Support press hold'),('humanflag',1,'Vertical flag'),('humanflag',2,'Chamber hold'),
  ('humanflag',3,'Tuck flag'),('humanflag',4,'Straddle flag'),('humanflag',5,'Full flag'),

  ('lsit',0,'Foot-supported L-sit'),('lsit',1,'Tuck L-sit'),('lsit',2,'One-leg L-sit'),
  ('lsit',3,'Full L-sit'),('lsit',4,'L-sit to V-sit raise'),('lsit',5,'V-sit'),

  ('dragonflag',0,'Hollow body hold'),('dragonflag',1,'Tuck dragon flag negative'),
  ('dragonflag',2,'Tuck dragon flag'),('dragonflag',3,'Straddle dragon flag'),
  ('dragonflag',4,'Single-leg dragon flag'),('dragonflag',5,'Full dragon flag'),

  ('pistol',0,'Box squat (assisted)'),('pistol',1,'Deep squat hold'),('pistol',2,'Elevated pistol'),
  ('pistol',3,'Rolling pistol'),('pistol',4,'Band / TRX-assisted pistol'),('pistol',5,'Full pistol squat');
