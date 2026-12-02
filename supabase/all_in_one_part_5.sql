-- Phase 5/12: seeds 01-05. Apply after phase 4.

-- ===== seed/01_equipment_objectives.sql =====
-- ============================================================================
-- seed/01_equipment_objectives.sql — onboarding option lists
-- Source: data/seed.ts DEFAULT_PROFILE.equipment / .objectives
-- Idempotent (upsert by id).
-- ============================================================================

insert into public.equipment_catalog (id, label, sort) values
  ('eq-rings',   'Gymnastic rings', 1),
  ('eq-bars',    'Pull-up bars', 2),
  ('eq-5kg',     '5 kg weights', 3),
  ('eq-vest',    'Planned weighted vest (up to 25 kg)', 4),
  ('eq-parallettes', 'Parallettes', 5),
  ('eq-bands',   'Resistance bands', 6)
on conflict (id) do update set label = excluded.label, sort = excluded.sort;

insert into public.objective_catalog (id, label, sort) values
  ('ob-physique',   'Lean muscular physique', 1),
  ('ob-strength',   'Advanced calisthenics strength', 2),
  ('ob-muscleup',   'Muscle-up', 3),
  ('ob-handstand',  'Freestanding handstand', 4),
  ('ob-planche',    'Planche', 5),
  ('ob-planche-pu', 'Planche push-ups', 6),
  ('ob-hspu',       'Handstand push-ups', 7),
  ('ob-frontlever', 'Front lever', 8),
  ('ob-backlever',  'Back lever', 9),
  ('ob-flag',       'Human flag', 10),
  ('ob-oapu',       'One-arm pull-up', 11),
  ('ob-freestyle',  'Freestyle calisthenics', 12),
  ('ob-stage',      'Stage performance', 13),
  ('ob-pro',        'Professional athlete development', 14),
  ('ob-academy',    'Establish my own calisthenics academy', 15)
on conflict (id) do update set label = excluded.label, sort = excluded.sort;


-- ===== seed/02_skills.sql =====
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


-- ===== seed/03_foods.sql =====
-- ============================================================================
-- seed/03_foods.sql — baseline food database + quick-add foods
-- Source: data/foods.ts DEFAULT_FOODS + QUICK_FOODS
-- Idempotent.
-- ============================================================================

insert into public.food_catalog (id, name, category, serving, calories, protein_g, carbs_g, fat_g, is_quick, sort) values
  -- Protein
  ('food-1','Egg (whole)','protein','1 egg',72,6.3,0.4,5,false,1),
  ('food-2','Egg whites','protein','100 g',52,11,0.7,0.2,false,2),
  ('food-3','Paneer','protein','100 g',296,18,3.4,23,false,3),
  ('food-4','Chicken breast (cooked)','protein','100 g',165,31,0,3.6,false,4),
  ('food-5','Soy chunks (dry)','protein','50 g',173,26,17,0.5,false,5),
  ('food-6','Dal (cooked)','protein','1 bowl (150 g)',150,9,20,3,false,6),
  ('food-7','Rajma (cooked)','protein','1 bowl (150 g)',170,10,25,2,false,7),
  ('food-8','Chole (cooked)','protein','1 bowl (150 g)',190,10,27,4,false,8),
  ('food-9','Curd / Dahi','protein','1 bowl (150 g)',90,5,7,5,false,9),
  ('food-10','Milk (toned)','protein','250 ml',125,8,12,5,false,10),
  ('food-11','Tofu','protein','100 g',144,15,3,9,false,11),
  ('food-12','Whey protein','protein','1 scoop (30 g)',120,24,3,1.5,false,12),
  ('food-13','Roasted chana','protein','50 g',180,10,30,3,false,13),
  -- Carbs
  ('food-14','Cooked rice','carb','1 bowl (150 g)',195,4,42,0.4,false,14),
  ('food-15','Roti (whole wheat)','carb','1 medium',110,3,22,1,false,15),
  ('food-16','Oats (dry)','carb','50 g',190,6.5,33,3.5,false,16),
  ('food-17','Banana','carb','1 medium',105,1.3,27,0.4,false,17),
  ('food-18','Potato (boiled)','carb','100 g',87,2,20,0.1,false,18),
  ('food-19','Apple','carb','1 medium',95,0.5,25,0.3,false,19),
  ('food-20','Toast (whole wheat)','carb','1 slice',75,3,13,1,false,20),
  -- Fats
  ('food-21','Almonds','fat','10 pieces',70,2.6,2.4,6,false,21),
  ('food-22','Peanuts','fat','30 g',170,7,5,14,false,22),
  ('food-23','Mixed seeds','fat','15 g',85,3,3,7,false,23),
  ('food-24','Peanut butter','fat','1 tbsp (16 g)',95,4,3,8,false,24),
  ('food-25','Cooking oil','fat','1 tsp (5 ml)',45,0,0,5,false,25),
  ('food-26','Ghee','fat','1 tsp (5 g)',45,0,0,5,false,26),
  -- Veg / other
  ('food-27','Mixed vegetables (cooked)','veg','1 bowl (150 g)',80,3,12,2,false,27),
  ('food-28','Green salad','veg','1 bowl',35,2,6,0.3,false,28),
  -- Quick-add foods (category estimated; macros from QUICK_FOODS)
  ('qf-1','Poha with peanuts','carb','1 plate',330,8,52,10,true,101),
  ('qf-2','Idli × 3 with sambar','carb','3 idli',300,10,58,3,true,102),
  ('qf-3','Egg bhurji × 3 eggs','protein','3 eggs',280,20,3,21,true,103),
  ('qf-4','Chicken curry + 2 roti','protein','1 plate',620,42,55,22,true,104),
  ('qf-5','Dal + rice bowl','carb','1 bowl',480,18,82,8,true,105),
  ('qf-6','Paneer tikka (150 g)','protein','150 g',360,24,8,26,true,106),
  ('qf-7','Whey shake','protein','1 shake',130,25,3,2,true,107),
  ('qf-8','Curd bowl (200 g)','protein','200 g',130,8,10,6,true,108),
  ('qf-9','Banana (quick)','carb','1 medium',105,1,27,0,true,109)
on conflict (id) do update set
  name = excluded.name, category = excluded.category, serving = excluded.serving,
  calories = excluded.calories, protein_g = excluded.protein_g, carbs_g = excluded.carbs_g,
  fat_g = excluded.fat_g, is_quick = excluded.is_quick, sort = excluded.sort;


-- ===== seed/04_metrics.sql =====
-- ============================================================================
-- seed/04_metrics.sql — metric categories + metric definitions
-- Source: data/metrics.ts DEFAULT_METRICS + METRIC_CATEGORY_LABELS
-- Idempotent.
-- ============================================================================

insert into public.metric_category (id, label, sort) values
  ('strength','Strength',1),
  ('static','Static Skills',2),
  ('balance','Balance',3),
  ('endurance','Endurance',4),
  ('body','Body Measurements',5)
on conflict (id) do update set label = excluded.label, sort = excluded.sort;

insert into public.metric_catalog (id, label, unit, category, higher_is_better, sort) values
  ('m-pullups','Pull-ups (max)','reps','strength',true,1),
  ('m-dips','Dips (max)','reps','strength',true,2),
  ('m-pushups','Push-ups (continuous)','reps','strength',true,3),
  ('m-wpullups','Weighted pull-up','kg added','strength',true,4),
  ('m-wdips','Weighted dip','kg added','strength',true,5),
  ('m-squats','Squats (max)','reps','strength',true,6),
  ('m-bss','Bulgarian split squat','reps/leg','strength',true,7),

  ('m-planche','Planche hold','sec','static',true,8),
  ('m-frontlever','Front lever hold','sec','static',true,9),
  ('m-backlever','Back lever hold','sec','static',true,10),
  ('m-lsit','L-sit','sec','static',true,11),
  ('m-vsit','V-sit','sec','static',true,12),
  ('m-flag','Human flag hold','sec','static',true,13),

  ('m-wallhs','Wall handstand','sec','balance',true,14),
  ('m-freehs','Freestanding handstand','sec','balance',true,15),
  ('m-hswalk','Handstand walk','steps','balance',true,16),

  ('m-run1k','1 km run','min','endurance',false,17),
  ('m-run5k','5 km run','min','endurance',false,18),
  ('m-run10k','10 km run','min','endurance',false,19),
  ('m-skip','Skipping (unbroken)','skips','endurance',true,20),

  ('m-weight','Bodyweight','kg','body',true,21),
  ('m-waist','Waist','cm','body',false,22),
  ('m-chest','Chest','cm','body',true,23),
  ('m-shoulders','Shoulders','cm','body',true,24),
  ('m-arms','Arms','cm','body',true,25),
  ('m-thighs','Thighs','cm','body',true,26),
  ('m-bodyfat','Body fat (est.)','%','body',false,27)
on conflict (id) do update set
  label = excluded.label, unit = excluded.unit, category = excluded.category,
  higher_is_better = excluded.higher_is_better, sort = excluded.sort;


-- ===== seed/05_programme_and_milestones.sql =====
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


