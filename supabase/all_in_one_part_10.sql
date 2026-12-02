-- Phase 10/12: exercise library seed 08. Apply after phase 9.

-- ===== seed/08_exercise_library.sql =====
-- Full source import: 378 category placements, 369 distinct names.
-- Re-running updates catalog metadata and links without duplicate records.
insert into public.exercise_category_catalog(id,name,sort) values
('01-push-exercises','Push Exercises',1)
,('02-ring-push-exercises','Ring Push Exercises',2)
,('03-dip-and-bar-push-exercises','Dip and Bar Push Exercises',3)
,('04-pull-exercises','Pull Exercises',4)
,('05-ring-pull-exercises','Ring Pull Exercises',5)
,('06-muscle-up-exercises','Muscle-up Exercises',6)
,('07-planche-progressions','Planche Progressions',7)
,('08-front-lever-progressions','Front Lever Progressions',8)
,('09-back-lever-progressions','Back Lever Progressions',9)
,('10-handstand-progressions','Handstand Progressions',10)
,('11-human-flag-progressions','Human Flag Progressions',11)
,('12-l-sit-v-sit-and-compression','L-Sit, V-Sit and Compression',12)
,('13-core-exercises','Core Exercises',13)
,('14-leg-exercises','Leg Exercises',14)
,('15-freestyle-and-dynamic-movements','Freestyle and Dynamic Movements',15)
,('16-cardio-and-endurance','Cardio and Endurance',16)
,('17-warm-up-and-mobility','Warm-up and Mobility',17)
,('18-recovery','Recovery',18)
,('19-main-skills-lab','Main Skills Lab',19)
on conflict(id) do update set name=excluded.name,sort=excluded.sort;

create temporary table if not exists exercise_library_source(category_id text,sort_index int,name text);
truncate table exercise_library_source;
insert into exercise_library_source(category_id,sort_index,name) values
('01-push-exercises',1,'Standard Push-up')
,('01-push-exercises',2,'Incline Push-up')
,('01-push-exercises',3,'Decline Push-up')
,('01-push-exercises',4,'Wide-Grip Push-up')
,('01-push-exercises',5,'Close-Grip Push-up')
,('01-push-exercises',6,'Diamond Push-up')
,('01-push-exercises',7,'Archer Push-up')
,('01-push-exercises',8,'One-Arm Push-up')
,('01-push-exercises',9,'Incline One-Arm Push-up')
,('01-push-exercises',10,'Straddle One-Arm Push-up')
,('01-push-exercises',11,'Knee Push-up')
,('01-push-exercises',12,'Negative Push-up')
,('01-push-exercises',13,'Explosive Push-up')
,('01-push-exercises',14,'Clap Push-up')
,('01-push-exercises',15,'Full-Body Explosive Push-up')
,('01-push-exercises',16,'Pike Push-up')
,('01-push-exercises',17,'Elevated Pike Push-up')
,('01-push-exercises',18,'Feet-Elevated Pike Push-up')
,('01-push-exercises',19,'Wall Pike Push-up')
,('01-push-exercises',20,'Hindu Push-up')
,('01-push-exercises',21,'Sphinx Push-up')
,('01-push-exercises',22,'Tiger Bend Push-up')
,('01-push-exercises',23,'Plyometric Push-up')
,('01-push-exercises',24,'Aztec Push-up')
,('01-push-exercises',25,'180-Degree Push-up')
,('01-push-exercises',26,'Scapular Push-up')
,('01-push-exercises',27,'Deficit Push-up on Parallettes')
,('02-ring-push-exercises',1,'Ring Push-up')
,('02-ring-push-exercises',2,'Deep Ring Push-up')
,('02-ring-push-exercises',3,'Wide Ring Push-up')
,('02-ring-push-exercises',4,'Ring Archer Push-up')
,('02-ring-push-exercises',5,'Ring Turned-Out Push-up')
,('02-ring-push-exercises',6,'Ring Support Hold')
,('02-ring-push-exercises',7,'Ring Turn-Out Support Hold')
,('02-ring-push-exercises',8,'Ring Dip')
,('02-ring-push-exercises',9,'Ring Triceps Dip')
,('02-ring-push-exercises',10,'Ring Triceps Extension')
,('02-ring-push-exercises',11,'Ring Chest Fly')
,('02-ring-push-exercises',12,'Ring Pike Push-up')
,('02-ring-push-exercises',13,'Bulgarian Ring Dip')
,('02-ring-push-exercises',14,'Ring L-Sit Dip')
,('02-ring-push-exercises',15,'Ring RTO Dip')
,('02-ring-push-exercises',16,'Ring Forward-Lean Dip')
,('02-ring-push-exercises',17,'Ring Support Hold with RTO')
,('03-dip-and-bar-push-exercises',1,'Parallel Bar Dip')
,('03-dip-and-bar-push-exercises',2,'Straight Bar Dip')
,('03-dip-and-bar-push-exercises',3,'Bench Dip')
,('03-dip-and-bar-push-exercises',4,'Assisted Dip')
,('03-dip-and-bar-push-exercises',5,'Negative Dip')
,('03-dip-and-bar-push-exercises',6,'Deep Dip Hold')
,('03-dip-and-bar-push-exercises',7,'Weighted Dip')
,('03-dip-and-bar-push-exercises',8,'L-Sit Dip')
,('03-dip-and-bar-push-exercises',9,'Wide Dip')
,('03-dip-and-bar-push-exercises',10,'Forward-Lean Dip')
,('03-dip-and-bar-push-exercises',11,'Korean Dip')
,('03-dip-and-bar-push-exercises',12,'Russian Dip')
,('03-dip-and-bar-push-exercises',13,'One-Arm Dip')
,('03-dip-and-bar-push-exercises',14,'Impossible Dip Progression')
,('03-dip-and-bar-push-exercises',15,'RTO Dip')
,('03-dip-and-bar-push-exercises',16,'RTO Lean Dip')
,('03-dip-and-bar-push-exercises',17,'Parallel Bar Support Hold')
,('04-pull-exercises',1,'Strict Pull-up')
,('04-pull-exercises',2,'Chin-up')
,('04-pull-exercises',3,'Wide-Grip Pull-up')
,('04-pull-exercises',4,'Close-Grip Pull-up')
,('04-pull-exercises',5,'Neutral-Grip Pull-up')
,('04-pull-exercises',6,'Archer Pull-up')
,('04-pull-exercises',7,'Typewriter Pull-up')
,('04-pull-exercises',8,'One-Arm Pull-up')
,('04-pull-exercises',9,'Assisted One-Arm Pull-up')
,('04-pull-exercises',10,'Negative One-Arm Pull-up')
,('04-pull-exercises',11,'One-Arm Chin-up')
,('04-pull-exercises',12,'One-Arm High Pull-up')
,('04-pull-exercises',13,'Negative Pull-up')
,('04-pull-exercises',14,'Band-Assisted Pull-up')
,('04-pull-exercises',15,'Explosive Pull-up')
,('04-pull-exercises',16,'High Pull-up')
,('04-pull-exercises',17,'Chest-to-Bar Pull-up')
,('04-pull-exercises',18,'Explosive Chest-to-Bar Pull-up')
,('04-pull-exercises',19,'Sternum Pull-up')
,('04-pull-exercises',20,'Weighted Pull-up')
,('04-pull-exercises',21,'L-Sit Pull-up')
,('04-pull-exercises',22,'False-Grip Pull-up')
,('04-pull-exercises',23,'Towel Pull-up')
,('04-pull-exercises',24,'Scapular Pull-up')
,('04-pull-exercises',25,'Australian Pull-up')
,('04-pull-exercises',26,'Incline Bodyweight Row')
,('04-pull-exercises',27,'Inverted Row')
,('04-pull-exercises',28,'Feet-Elevated Inverted Row')
,('04-pull-exercises',29,'One-Arm Dead Hang')
,('04-pull-exercises',30,'Passive Dead Hang')
,('04-pull-exercises',31,'Active Hang')
,('04-pull-exercises',32,'Chin-Over-Bar Hold')
,('05-ring-pull-exercises',1,'Ring Row')
,('05-ring-pull-exercises',2,'Feet-Elevated Ring Row')
,('05-ring-pull-exercises',3,'Horizontal Ring Row')
,('05-ring-pull-exercises',4,'Archer Ring Row')
,('05-ring-pull-exercises',5,'Ring High Row')
,('05-ring-pull-exercises',6,'Ring Scapular Row')
,('05-ring-pull-exercises',7,'Ring Face Pull')
,('05-ring-pull-exercises',8,'Ring Rear Delt Row')
,('05-ring-pull-exercises',9,'Ring Biceps Curl')
,('05-ring-pull-exercises',10,'Ring Bodyweight Curl')
,('05-ring-pull-exercises',11,'Ring Chin-up')
,('05-ring-pull-exercises',12,'Ring Pull-up')
,('05-ring-pull-exercises',13,'Ring False-Grip Hang')
,('05-ring-pull-exercises',14,'Ring False-Grip Pull-up')
,('06-muscle-up-exercises',1,'Jumping Muscle-up')
,('06-muscle-up-exercises',2,'Low-Bar Muscle-up Transition')
,('06-muscle-up-exercises',3,'Low-Ring Muscle-up')
,('06-muscle-up-exercises',4,'Assisted Muscle-up Transition')
,('06-muscle-up-exercises',5,'Band-Assisted Muscle-up')
,('06-muscle-up-exercises',6,'Negative Muscle-up')
,('06-muscle-up-exercises',7,'Kipping Muscle-up')
,('06-muscle-up-exercises',8,'Bar Muscle-up')
,('06-muscle-up-exercises',9,'Strict Bar Muscle-up')
,('06-muscle-up-exercises',10,'Ring Muscle-up')
,('06-muscle-up-exercises',11,'Strict Ring Muscle-up')
,('06-muscle-up-exercises',12,'Weighted Muscle-up')
,('06-muscle-up-exercises',13,'Wide Muscle-up')
,('06-muscle-up-exercises',14,'L-Sit Muscle-up')
,('06-muscle-up-exercises',15,'Archer Muscle-up')
,('06-muscle-up-exercises',16,'Assisted One-Arm Muscle-up')
,('06-muscle-up-exercises',17,'Full One-Arm Muscle-up')
,('06-muscle-up-exercises',18,'Muscle-up Top Support')
,('07-planche-progressions',1,'Planche Lean')
,('07-planche-progressions',2,'Wide Planche Lean')
,('07-planche-progressions',3,'Frog Stand')
,('07-planche-progressions',4,'Straight-Arm Frog Stand')
,('07-planche-progressions',5,'Crow Stand')
,('07-planche-progressions',6,'Tuck Planche')
,('07-planche-progressions',7,'Advanced Tuck Planche')
,('07-planche-progressions',8,'Half-Lay Planche')
,('07-planche-progressions',9,'One-Leg Planche')
,('07-planche-progressions',10,'Straddle Planche')
,('07-planche-progressions',11,'Full Planche')
,('07-planche-progressions',12,'Band-Assisted Planche')
,('07-planche-progressions',13,'Pseudo-Planche Push-up')
,('07-planche-progressions',14,'Tuck Planche Push-up')
,('07-planche-progressions',15,'Advanced Tuck Planche Push-up')
,('07-planche-progressions',16,'Straddle Planche Push-up')
,('07-planche-progressions',17,'Full Planche Push-up')
,('07-planche-progressions',18,'Planche Lean Push-up')
,('07-planche-progressions',19,'Planche Raise')
,('07-planche-progressions',20,'Planche to Maltese Lean')
,('07-planche-progressions',21,'Maltese Progression')
,('07-planche-progressions',22,'Tuck Maltese')
,('07-planche-progressions',23,'Full Maltese')
,('08-front-lever-progressions',1,'Tuck Front Lever')
,('08-front-lever-progressions',2,'Advanced Tuck Front Lever')
,('08-front-lever-progressions',3,'Half-Lay Front Lever')
,('08-front-lever-progressions',4,'One-Leg Front Lever')
,('08-front-lever-progressions',5,'Straddle Front Lever')
,('08-front-lever-progressions',6,'Full Front Lever')
,('08-front-lever-progressions',7,'One-Arm Tuck Front Lever')
,('08-front-lever-progressions',8,'One-Arm Advanced Tuck Front Lever')
,('08-front-lever-progressions',9,'One-Arm Straddle Front Lever')
,('08-front-lever-progressions',10,'One-Arm Full Front Lever')
,('08-front-lever-progressions',11,'Tuck Front Lever Raise')
,('08-front-lever-progressions',12,'Front Lever Raise')
,('08-front-lever-progressions',13,'Band-Assisted Front Lever Raise')
,('08-front-lever-progressions',14,'Front Lever Negative')
,('08-front-lever-progressions',15,'Front Lever Pull')
,('08-front-lever-progressions',16,'Tuck Front Lever Row')
,('08-front-lever-progressions',17,'Advanced Tuck Front Lever Row')
,('08-front-lever-progressions',18,'Front Lever Scapular Pull')
,('08-front-lever-progressions',19,'Pseudo Front Lever Row')
,('09-back-lever-progressions',1,'German Hang Preparation')
,('09-back-lever-progressions',2,'German Hang')
,('09-back-lever-progressions',3,'Skin the Cat')
,('09-back-lever-progressions',4,'Tuck Back Lever')
,('09-back-lever-progressions',5,'Advanced Tuck Back Lever')
,('09-back-lever-progressions',6,'Half-Lay Back Lever')
,('09-back-lever-progressions',7,'One-Leg Back Lever')
,('09-back-lever-progressions',8,'One-Arm Tuck Back Lever')
,('09-back-lever-progressions',9,'Straddle Back Lever')
,('09-back-lever-progressions',10,'Full Back Lever')
,('09-back-lever-progressions',11,'One-Arm Straddle Back Lever')
,('09-back-lever-progressions',12,'One-Arm Full Back Lever')
,('09-back-lever-progressions',13,'Back Lever Negative')
,('09-back-lever-progressions',14,'Back Lever Pull')
,('09-back-lever-progressions',15,'Back Lever Weight Shift')
,('10-handstand-progressions',1,'Wall Handstand')
,('10-handstand-progressions',2,'Chest-to-Wall Handstand')
,('10-handstand-progressions',3,'Back-to-Wall Handstand')
,('10-handstand-progressions',4,'Wall Handstand Shoulder Shrugs')
,('10-handstand-progressions',5,'Handstand Heel Pulls')
,('10-handstand-progressions',6,'Handstand Toe Pulls')
,('10-handstand-progressions',7,'Handstand Kick-ups')
,('10-handstand-progressions',8,'Freestanding Handstand')
,('10-handstand-progressions',9,'Freestanding Balance')
,('10-handstand-progressions',10,'Handstand Weight Shifts')
,('10-handstand-progressions',11,'Wall Shoulder Taps')
,('10-handstand-progressions',12,'Handstand Shoulder Taps')
,('10-handstand-progressions',13,'Handstand Walking')
,('10-handstand-progressions',14,'Straddle Handstand')
,('10-handstand-progressions',15,'Handstand Turns')
,('10-handstand-progressions',16,'Handstand Bail')
,('10-handstand-progressions',17,'Wall-Assisted Handstand Push-up')
,('10-handstand-progressions',18,'Chest-to-Wall Handstand Push-up')
,('10-handstand-progressions',19,'Back-to-Wall Handstand Push-up')
,('10-handstand-progressions',20,'Freestanding Handstand Push-up')
,('10-handstand-progressions',21,'Explosive Wall Handstand Push-up')
,('10-handstand-progressions',22,'Handstand Clap Push-up')
,('10-handstand-progressions',23,'Fingertip One-Arm Handstand')
,('10-handstand-progressions',24,'One-Arm Handstand')
,('11-human-flag-progressions',1,'Side Plank')
,('11-human-flag-progressions',2,'Side Hang')
,('11-human-flag-progressions',3,'Vertical Pole Grip')
,('11-human-flag-progressions',4,'Tuck Human Flag')
,('11-human-flag-progressions',5,'Tuck Human Flag Raise')
,('11-human-flag-progressions',6,'One-Leg Human Flag')
,('11-human-flag-progressions',7,'Straddle Human Flag')
,('11-human-flag-progressions',8,'Full Human Flag')
,('11-human-flag-progressions',9,'Human Flag Negative')
,('11-human-flag-progressions',10,'Human Flag Pull')
,('11-human-flag-progressions',11,'Human Flag Hold')
,('11-human-flag-progressions',12,'Vertical Flag')
,('12-l-sit-v-sit-and-compression',1,'Parallel Bar Support Hold')
,('12-l-sit-v-sit-and-compression',2,'Tuck L-Sit')
,('12-l-sit-v-sit-and-compression',3,'One-Leg L-Sit')
,('12-l-sit-v-sit-and-compression',4,'Full L-Sit')
,('12-l-sit-v-sit-and-compression',5,'Floor L-Sit')
,('12-l-sit-v-sit-and-compression',6,'Parallel Bar L-Sit')
,('12-l-sit-v-sit-and-compression',7,'Ring L-Sit')
,('12-l-sit-v-sit-and-compression',8,'L-Sit on Parallettes')
,('12-l-sit-v-sit-and-compression',9,'Advanced L-Sit')
,('12-l-sit-v-sit-and-compression',10,'L-Sit Pull-up')
,('12-l-sit-v-sit-and-compression',11,'V-Sit')
,('12-l-sit-v-sit-and-compression',12,'V-Sit Progression')
,('12-l-sit-v-sit-and-compression',13,'Seated Leg Lift')
,('12-l-sit-v-sit-and-compression',14,'Compression Pike Lift')
,('12-l-sit-v-sit-and-compression',15,'Straddle Compression')
,('12-l-sit-v-sit-and-compression',16,'Manna Progression')
,('12-l-sit-v-sit-and-compression',17,'Back Support Hold')
,('13-core-exercises',1,'Hollow Body Hold')
,('13-core-exercises',2,'Hollow Body Rock')
,('13-core-exercises',3,'Arch Body Hold')
,('13-core-exercises',4,'Plank')
,('13-core-exercises',5,'Forearm Plank')
,('13-core-exercises',6,'Side Plank')
,('13-core-exercises',7,'Reverse Plank')
,('13-core-exercises',8,'Reverse Crunch')
,('13-core-exercises',9,'Crunch')
,('13-core-exercises',10,'Sit-up')
,('13-core-exercises',11,'V-Up')
,('13-core-exercises',12,'Dead Bug')
,('13-core-exercises',13,'Lying Leg Raise')
,('13-core-exercises',14,'Hanging Knee Raise')
,('13-core-exercises',15,'Hanging Leg Raise')
,('13-core-exercises',16,'Toes-to-Bar')
,('13-core-exercises',17,'Hanging Windshield Wiper')
,('13-core-exercises',18,'Lying Windshield Wiper')
,('13-core-exercises',19,'Dragon Flag')
,('13-core-exercises',20,'Tuck Dragon Flag')
,('13-core-exercises',21,'Negative Dragon Flag')
,('13-core-exercises',22,'Full Dragon Flag')
,('13-core-exercises',23,'Candlestick Hold')
,('13-core-exercises',24,'Flutter Kicks')
,('13-core-exercises',25,'Bicycle Crunch')
,('13-core-exercises',26,'Mountain Climber')
,('13-core-exercises',27,'Hanging Knee Raise Combination')
,('13-core-exercises',28,'Elbow Lever')
,('14-leg-exercises',1,'Bodyweight Squat')
,('14-leg-exercises',2,'Deep Squat')
,('14-leg-exercises',3,'Jump Squat')
,('14-leg-exercises',4,'Assisted Squat')
,('14-leg-exercises',5,'Bulgarian Split Squat')
,('14-leg-exercises',6,'Forward Lunge')
,('14-leg-exercises',7,'Reverse Lunge')
,('14-leg-exercises',8,'Walking Lunge')
,('14-leg-exercises',9,'Jumping Lunge')
,('14-leg-exercises',10,'Pistol Squat')
,('14-leg-exercises',11,'Assisted Pistol Squat')
,('14-leg-exercises',12,'Box Pistol Squat')
,('14-leg-exercises',13,'Shrimp Squat')
,('14-leg-exercises',14,'Assisted Shrimp Squat')
,('14-leg-exercises',15,'Full Shrimp Squat')
,('14-leg-exercises',16,'Cossack Squat')
,('14-leg-exercises',17,'Sissy Squat')
,('14-leg-exercises',18,'Assisted Sissy Squat')
,('14-leg-exercises',19,'Nordic Curl')
,('14-leg-exercises',20,'Negative Nordic Curl')
,('14-leg-exercises',21,'Glute Bridge')
,('14-leg-exercises',22,'Single-Leg Glute Bridge')
,('14-leg-exercises',23,'Hip Thrust')
,('14-leg-exercises',24,'Single-Leg Deadlift')
,('14-leg-exercises',25,'Good Morning')
,('14-leg-exercises',26,'Hamstring Walkout')
,('14-leg-exercises',27,'Reverse Nordic Hold')
,('14-leg-exercises',28,'Reverse Nordic Curl')
,('14-leg-exercises',29,'Calf Raise')
,('14-leg-exercises',30,'Single-Leg Calf Raise')
,('14-leg-exercises',31,'Wall Sit')
,('14-leg-exercises',32,'Step-up')
,('14-leg-exercises',33,'Box Jump')
,('14-leg-exercises',34,'High Knees')
,('15-freestyle-and-dynamic-movements',1,'Bar Swing')
,('15-freestyle-and-dynamic-movements',2,'Controlled Bar Transition')
,('15-freestyle-and-dynamic-movements',3,'Bar Grip Change')
,('15-freestyle-and-dynamic-movements',4,'Bar Movement Combination')
,('15-freestyle-and-dynamic-movements',5,'Ring Transition')
,('15-freestyle-and-dynamic-movements',6,'Ring Support Transition')
,('15-freestyle-and-dynamic-movements',7,'Ring Swing')
,('15-freestyle-and-dynamic-movements',8,'Dynamic Ring Movement')
,('15-freestyle-and-dynamic-movements',9,'Freestyle Bar Movement')
,('15-freestyle-and-dynamic-movements',10,'Freestyle Ring Movement')
,('15-freestyle-and-dynamic-movements',11,'Controlled Dismount')
,('15-freestyle-and-dynamic-movements',12,'Calisthenics Performance Pose')
,('15-freestyle-and-dynamic-movements',13,'Freestyle Routine')
,('15-freestyle-and-dynamic-movements',14,'360 Push-up')
,('15-freestyle-and-dynamic-movements',15,'Full-Body Jump Push-up')
,('15-freestyle-and-dynamic-movements',16,'Planche 360')
,('15-freestyle-and-dynamic-movements',17,'Hefesto Progression')
,('15-freestyle-and-dynamic-movements',18,'Negative Hefesto')
,('15-freestyle-and-dynamic-movements',19,'Full Hefesto')
,('15-freestyle-and-dynamic-movements',20,'Victorian Lean')
,('15-freestyle-and-dynamic-movements',21,'Tuck Victorian')
,('15-freestyle-and-dynamic-movements',22,'Full Victorian')
,('15-freestyle-and-dynamic-movements',23,'Maltese-to-Planche Transition')
,('16-cardio-and-endurance',1,'Easy Running')
,('16-cardio-and-endurance',2,'Distance Running')
,('16-cardio-and-endurance',3,'Outdoor Running')
,('16-cardio-and-endurance',4,'Track Running')
,('16-cardio-and-endurance',5,'Sprinting')
,('16-cardio-and-endurance',6,'Running Intervals')
,('16-cardio-and-endurance',7,'Warm-up Jog')
,('16-cardio-and-endurance',8,'Cooldown Walking')
,('16-cardio-and-endurance',9,'Jump Rope Skipping')
,('16-cardio-and-endurance',10,'Basic Skipping')
,('16-cardio-and-endurance',11,'High-Knee Skipping')
,('16-cardio-and-endurance',12,'Double Under Skipping')
,('16-cardio-and-endurance',13,'Jump Rope Endurance')
,('16-cardio-and-endurance',14,'Recovery Walking')
,('17-warm-up-and-mobility',1,'Wrist Circles')
,('17-warm-up-and-mobility',2,'Wrist Flexor Stretch')
,('17-warm-up-and-mobility',3,'Wrist Extensor Stretch')
,('17-warm-up-and-mobility',4,'Wrist Warm-up')
,('17-warm-up-and-mobility',5,'Palm Pulses')
,('17-warm-up-and-mobility',6,'Shoulder Circles')
,('17-warm-up-and-mobility',7,'Arm Circles')
,('17-warm-up-and-mobility',8,'Shoulder Dislocates')
,('17-warm-up-and-mobility',9,'Scapular Push-up')
,('17-warm-up-and-mobility',10,'Scapular Pull-up')
,('17-warm-up-and-mobility',11,'Active Hang')
,('17-warm-up-and-mobility',12,'Passive Hang')
,('17-warm-up-and-mobility',13,'Shoulder Mobility')
,('17-warm-up-and-mobility',14,'Thoracic Extension Mobility')
,('17-warm-up-and-mobility',15,'Cat-Cow')
,('17-warm-up-and-mobility',16,'Lat Stretch')
,('17-warm-up-and-mobility',17,'Chest Stretch')
,('17-warm-up-and-mobility',18,'Hip Flexor Stretch')
,('17-warm-up-and-mobility',19,'Couch Stretch')
,('17-warm-up-and-mobility',20,'Hamstring Stretch')
,('17-warm-up-and-mobility',21,'Pancake Stretch')
,('17-warm-up-and-mobility',22,'Straddle Stretch')
,('17-warm-up-and-mobility',23,'Pike Stretch')
,('17-warm-up-and-mobility',24,'Ankle Mobility')
,('17-warm-up-and-mobility',25,'Deep Squat Hold')
,('17-warm-up-and-mobility',26,'Lunge with Rotation')
,('17-warm-up-and-mobility',27,'Child''s Pose')
,('17-warm-up-and-mobility',28,'Gentle Recovery Stretch')
,('17-warm-up-and-mobility',29,'Foam Rolling')
,('17-warm-up-and-mobility',30,'Mobility Flow')
,('18-recovery',1,'Gentle Recovery Stretching')
,('18-recovery',2,'Relaxed Walking')
,('18-recovery',3,'Cooldown Walking')
,('18-recovery',4,'Foam Rolling')
,('18-recovery',5,'Breathing Exercises')
,('18-recovery',6,'Rest and Recovery')
,('19-main-skills-lab',1,'Planche')
,('19-main-skills-lab',2,'Front Lever')
,('19-main-skills-lab',3,'Back Lever')
,('19-main-skills-lab',4,'Handstand')
,('19-main-skills-lab',5,'Muscle-up')
,('19-main-skills-lab',6,'Human Flag')
,('19-main-skills-lab',7,'L-Sit')
,('19-main-skills-lab',8,'One-Arm Pull-up');

with primary_rows as (
  select distinct on(lower(trim(s.name))) s.name,s.category_id,c.name category
  from exercise_library_source s join public.exercise_category_catalog c on c.id=s.category_id
  order by lower(trim(s.name)),s.category_id,s.sort_index
)
insert into public.exercise_catalog(id,name,metric,default_sets,default_reps,default_hold,rest_seconds,notes,sort)
select 'lib-'||substr(md5(lower(trim(p.name))),1,12),p.name,
  case when p.category_id like '16-%' or p.category_id like '17-%' or p.category_id like '18-%' then 'duration'
       when lower(p.name) ~ '(hold|hang|stand|lean|plank|flag|lever|support|pose|balance)' then 'hold' else 'reps' end,
  case when p.category_id like '16-%' or p.category_id like '17-%' or p.category_id like '18-%' then 1 else 3 end,
  case when p.category_id like '16-%' or p.category_id like '17-%' or p.category_id like '18-%' or lower(p.name) ~ '(hold|hang|stand|lean|plank|flag|lever|support|pose|balance)' then null else '6-10' end,
  case when lower(p.name) ~ '(hold|hang|stand|lean|plank|flag|lever|support|pose|balance)' then '10-20'
       when p.category_id like '16-%' or p.category_id like '17-%' or p.category_id like '18-%' then '300-600' else null end,
  case when p.category_id like '16-%' or p.category_id like '17-%' or p.category_id like '18-%' then 0 else 90 end,
  'Library default; adjust to your ability and available equipment.',1000
from primary_rows p where not exists(select 1 from public.exercise_catalog e where lower(trim(e.name))=lower(trim(p.name)))
on conflict(id) do nothing;

with primary_rows as (
  select distinct on(lower(trim(s.name))) s.name,s.category_id,c.name category
  from exercise_library_source s join public.exercise_category_catalog c on c.id=s.category_id
  order by lower(trim(s.name)),s.category_id,s.sort_index
)
update public.exercise_catalog e set
  category=p.category,
  difficulty=case
    when lower(e.name) ~ '(one-arm|one arm|full planche|full front lever|full back lever|full maltese|full victorian|full hefesto|fingertip|impossible)' then 'Elite'
    when lower(e.name) ~ '(advanced|straddle|archer|typewriter|explosive|freestanding|weighted|full dragon flag|handstand walking|one-leg)' then 'Advanced'
    when lower(e.name) ~ '(assisted|incline|knee|negative|tuck|wall|preparation|jumping)' then 'Beginner' else 'Intermediate' end,
  equipment=case
    when lower(e.name) like '%ring%' then array['Gymnastics rings']::text[]
    when lower(e.name) like '%parallette%' or lower(e.name) like '%parallel bar%' then array['Parallel bars']::text[]
    when lower(e.name) like '%pull-up%' or lower(e.name) like '%pull up%' or lower(e.name) like '%hang%' or lower(e.name) like '%bar%' then array['Pull-up bar']::text[]
    when lower(e.name) like '%pole%' or lower(e.name) like '%flag%' then array['Vertical pole']::text[]
    when lower(e.name) like '%skipping%' or lower(e.name) like '%jump rope%' or lower(e.name) like '%double under%' then array['Jump rope']::text[] else '{}'::text[] end,
  primary_muscles=case
    when p.category_id like '01-%' or p.category_id like '02-%' or p.category_id like '03-%' then array['Chest','Triceps','Shoulders']::text[]
    when p.category_id like '04-%' or p.category_id like '05-%' or p.category_id like '06-%' then array['Back','Biceps','Forearms']::text[]
    when p.category_id like '07-%' then array['Shoulders','Chest','Core']::text[]
    when p.category_id like '08-%' or p.category_id like '09-%' then array['Back','Core','Shoulders']::text[]
    when p.category_id like '10-%' then array['Shoulders','Core','Wrists']::text[]
    when p.category_id like '11-%' then array['Obliques','Shoulders','Back']::text[]
    when p.category_id like '12-%' or p.category_id like '13-%' then array['Core','Hip flexors','Shoulders']::text[]
    when p.category_id like '14-%' then array['Quadriceps','Glutes','Hamstrings']::text[]
    when p.category_id like '16-%' then array['Cardiovascular system','Legs']::text[] else array['Shoulders','Hips','Core']::text[] end,
  secondary_muscles=case when p.category_id like '14-%' then array['Core','Calves']::text[] else array['Core','Forearms']::text[] end,
  movement_pattern=case
    when p.category_id like '01-%' or p.category_id like '02-%' or p.category_id like '03-%' or p.category_id like '07-%' or p.category_id like '10-%' then 'push'
    when p.category_id like '04-%' or p.category_id like '05-%' or p.category_id like '06-%' or p.category_id like '08-%' or p.category_id like '09-%' then 'pull'
    when p.category_id like '11-%' then 'lateral_core' when p.category_id like '12-%' or p.category_id like '13-%' then 'core'
    when p.category_id like '14-%' then 'squat_hinge_jump' when p.category_id like '15-%' then 'dynamic_skill'
    when p.category_id like '16-%' then 'locomotion' when p.category_id like '17-%' then 'mobility'
    when p.category_id like '18-%' then 'recovery' else 'skill' end,
  exercise_type=case when p.category_id like '16-%' then 'cardio' when p.category_id like '17-%' or p.category_id like '18-%' then 'mobility'
    when lower(e.name) ~ '(hold|hang|stand|lean|plank|flag|lever|support|pose|balance)' then 'isometric'
    when p.category_id='19-main-skills-lab' then 'skill' else 'repetition' end,
  instructions=case when p.category_id like '16-%' then 'Use an effort and duration suited to your current conditioning; build gradually.'
    when p.category_id like '17-%' or p.category_id like '18-%' then 'Move gently through a comfortable range and do not force end positions.'
    when p.category_id like '14-%' then 'Move with control, keep the foot stable, and use a comfortable range.'
    else 'Use a variation you can control and keep each repetition or hold steady.' end,
  technique_cues=case when p.category_id like '16-%' then array['Start at a manageable pace','Increase volume gradually']::text[]
    when p.category_id like '17-%' or p.category_id like '18-%' then array['Breathe steadily','Stay in a pain-free range']::text[]
    when p.category_id like '04-%' or p.category_id like '05-%' or p.category_id like '06-%' or p.category_id like '08-%' or p.category_id like '09-%' then array['Control the shoulder blades','Avoid swinging','Scale as needed']::text[]
    else array['Brace and stay controlled','Scale the variation to your ability','Stop if pain occurs']::text[] end,
  safety_notes='Scale to a variation you can control. Stop for sharp pain, numbness, or unusual discomfort.'
from primary_rows p where lower(trim(e.name))=lower(trim(p.name));

-- Every imported exercise receives a numbered, variation-aware form guide and
-- common mistakes. The names are supplied by the source list; the step copy is
-- intentionally conservative and teaches a scalable version first.
with primary_rows as (
  select distinct on(lower(trim(s.name))) s.name,s.category_id
  from exercise_library_source s order by lower(trim(s.name)),s.category_id,s.sort_index
)
update public.exercise_catalog e set
  instruction_steps=case
    when lower(e.name) like '%support hold%' and (lower(e.name) like '%rto%' or lower(e.name) like '%turned-out%' or lower(e.name) like '%turn-out%') then array[
      'Mount safely: Grip the rings or bars and use foot support to enter the straight-arm support if needed.',
      'Stabilize first: Keep rings close to your hips and shoulders pushed down before turning them out.',
      'Rotate gently: Turn the rings outward only as far as you can keep elbows straight and shoulders comfortable.',
      'Hold and exit: Keep ribs stacked, breathe steadily, and step down before the rings or shoulders lose control.'
    ]::text[]
    when lower(e.name) like '%ring dip%' then array[
      'Start in support: Begin only from a stable ring support with straight elbows, controlled shoulders, and rings close to your sides.',
      'Lower with control: Brace your trunk, bend your elbows slowly, and keep the rings close while lowering to a comfortable depth.',
      'Press back up: Press the rings down until you return to stable support; do not kick or swing to finish.',
      'Scale first: If you cannot hold the top position steady, practice ring support holds or assisted/parallel-bar dips before ring dips.'
    ]::text[]
    when lower(e.name)='side plank' then array[
      'Set your base: Lie on one side and place your forearm under your shoulder; stack or stagger your feet for balance.',
      'Brace: Tighten your abdomen and glutes while keeping your neck in line with your body.',
      'Lift: Press the forearm into the floor and raise your hips until shoulders, hips, and ankles form a straight line.',
      'Hold and switch: Keep hips lifted without rolling forward, then lower gently and repeat on the other side.',
      'Scale: Bend your knees and support yourself from the knees if the full side plank is not steady.'
    ]::text[]
    when lower(e.name) like '%ring support hold%' then array[
      'Grip the rings: Stand between the rings, take a firm neutral grip, and use a box or light foot support to mount if needed.',
      'Press to support: Press the rings down beside your hips until your elbows are straight; keep the rings close to your sides.',
      'Brace and hold: Push your shoulders down, keep ribs stacked over hips, and hold the rings still without swinging.',
      'Exit safely: Start with a short hold, then step down before releasing. Build a steady support hold before ring dips.'
    ]::text[]
    when p.category_id like '01-%' and lower(e.name) like '%pike push-up%' then array[
      'Set your base: Place hands about shoulder width apart and lift hips into an inverted V with feet planted.',
      'Brace: Tighten your trunk and keep your neck in line with your spine.',
      'Lower: Bend elbows so your head travels toward the floor just in front of your hands.',
      'Press: Push the floor away to return to the inverted V without letting your lower back sag.',
      'Scale: Elevate hands or shorten the range if you cannot control the descent.'
    ]::text[]
    when p.category_id like '01-%' and lower(e.name) ~ '(one-arm|archer)' then array[
      'Set your base: Widen your feet and brace your body in a straight line.',
      'Load one side: Shift your chest over the working hand; keep the other arm extended or lightly assisting as the variation allows.',
      'Lower: Bend the working elbow slowly through a comfortable range without twisting your hips.',
      'Press: Push the floor away and return to the start while keeping your trunk square.',
      'Scale: Use an archer, incline, or wider-foot version before a full one-arm repetition.'
    ]::text[]
    when p.category_id like '01-%' and lower(e.name) ~ '(explosive|plyometric|clap|aztec|180-degree)' then array[
      'Prepare: Set a firm push-up plank and make sure there is clear space around you.',
      'Load: Lower under control while keeping your trunk and legs aligned.',
      'Drive: Push forcefully through both hands to leave the floor and perform only the clap/turn your level allows.',
      'Land: Catch yourself softly with elbows slightly bent and hands under control.',
      'Reset: Pause between repetitions; use standard push-ups if you cannot land quietly and stay aligned.'
    ]::text[]
    when p.category_id like '01-%' and lower(e.name) like '%scapular push-up%' then array[
      'Set up in a high plank with hands under shoulders and elbows straight.',
      'Keep your arms straight and let your chest sink slightly as the shoulder blades come together.',
      'Push the floor away and spread the shoulder blades without rounding your whole back.',
      'Move through a small, smooth range; keep hips still and breathe normally.'
    ]::text[]
    when p.category_id like '01-%' then array[
      'Set your hand position: Place palms flat slightly wider than shoulder width, fingers spread, and shoulders over wrists.',
      'Get into a plank: Step feet back onto toes and align head, hips, and heels; use the incline/knee position named by the variation.',
      'Brace: Tighten core and glutes, keep neck neutral, and prevent hips from sagging or piking.',
      'Lower with control: Bend elbows at a comfortable 30–45 degree angle and lower chest toward the floor.',
      'Press and breathe: Push the floor away to return to the start; inhale down and exhale as you press.'
    ]::text[]
    when p.category_id like '02-%' and lower(e.name) like '%support hold%' then array[
      'Mount with control: Grip the rings and step or lightly jump to a straight-arm support; use foot assistance if needed.',
      'Set the rings: Keep them close to your hips; for a turned-out hold rotate only as far as your shoulders can control.',
      'Hold tall: Press shoulders down, lock elbows comfortably, brace your trunk, and keep the rings from drifting.',
      'Step down safely and shorten the hold before form starts to shake.'
    ]::text[]
    when p.category_id like '02-%' and lower(e.name) like '%turned-out push-up%' then array[
      'Set rings low and stable, grip firmly, and begin in a straight-body push-up plank.',
      'Keep shoulders over wrists and gently rotate rings outward only as far as wrists and shoulders remain comfortable.',
      'Brace your trunk, lower chest between the rings with elbows at a comfortable angle, and keep rings from drifting.',
      'Press back to plank and return the rings to neutral if you cannot stabilize the turned-out position.'
    ]::text[]
    when p.category_id like '02-%' and lower(e.name) ~ '(triceps extension|chest fly)' then array[
      'Anchor the rings securely and lean forward with a braced, straight body.',
      'Keep shoulders controlled and elbows softly bent; set the range small enough to stay stable.',
      'For extensions, bend and straighten elbows; for flyes, open and close the arms while keeping the same slight elbow bend.',
      'Return slowly without letting the rings pull your shoulders forward; step closer to make it easier.'
    ]::text[]
    when p.category_id like '02-%' then array[
      'Set rings around lower-chest height and stand or plank with a firm body line.',
      'Stabilize the rings beside your chest; keep wrists neutral and shoulders away from your ears.',
      'Lower your chest between the rings with elbows at a comfortable angle and a range you can control.',
      'Press the rings down and inward enough to return to the start without them swinging.',
      'Raise the rings or reduce depth if you cannot keep them steady.'
    ]::text[]
    when p.category_id like '03-%' and lower(e.name) like '%support hold%' then array[
      'Grip the parallel bars and step or lightly jump into a straight-arm support.',
      'Press shoulders down, keep elbows straight, and hold your body tall with bars beside your hips.',
      'Breathe steadily and keep the bars from moving while you hold.',
      'Step down under control; build this support before adding dips or L-sit holds.'
    ]::text[]
    when p.category_id like '03-%' and lower(e.name) like '%hold%' then array[
      'Grip the bars and mount with assistance if needed; keep wrists and shoulders comfortable.',
      'Brace your trunk and lower or lean only into the position your current variation calls for.',
      'Pause while elbows, shoulders, and torso stay controlled; do not bounce into the bottom.',
      'Press or step out slowly and reduce depth if the hold is unstable.'
    ]::text[]
    when p.category_id like '03-%' then array[
      'Take a secure grip on the bars and begin in stable support with elbows straight.',
      'Brace your abdomen and lower slowly by bending elbows; keep shoulders controlled and use a comfortable depth.',
      'Pause briefly without bouncing, then press the bars down to return to support.',
      'Use assistance or a reduced range if you cannot keep a steady body position.',
      'For weighted dips, add load only after unweighted repetitions are controlled.'
    ]::text[]
    when p.category_id like '04-%' and lower(e.name) like '%row%' then array[
      'Set the bar at a height that lets you hold a straight body line; bend knees or raise the bar to make it easier.',
      'Begin with arms extended and shoulders controlled.',
      'Pull your chest toward the bar by drawing shoulder blades back; keep hips from sagging.',
      'Lower slowly until arms are long again, then repeat without swinging.'
    ]::text[]
    when p.category_id like '04-%' and lower(e.name) like '%one-arm dead hang%' then array[
      'Use a secure bar and grip with one hand; keep the other hand close to the bar or use foot support to assist.',
      'Draw the working shoulder gently down so you do not hang passively on a shrugged joint.',
      'Keep ribs and hips quiet and hold only while grip and shoulder feel secure.',
      'Place feet back on a box before changing hands or releasing; build time gradually.'
    ]::text[]
    when p.category_id like '04-%' and lower(e.name) like '%chin-over-bar hold%' then array[
      'Use a box, band, or jump to reach the top of a pull-up with chin above the bar.',
      'Grip firmly, keep shoulders active, and hold your chin clear without craning your neck.',
      'Breathe steadily for the planned time while keeping legs still.',
      'Step down or lower with control before grip fails; use more assistance to build longer holds.'
    ]::text[]
    when p.category_id like '04-%' and lower(e.name) like '%hang%' then array[
      'Check that the bar is secure and take the grip named by the variation.',
      'Hang with feet clear; for an active hang, gently pull shoulders away from your ears.',
      'Keep breathing and hold only while grip and shoulder position stay comfortable.',
      'Put feet on a box or the floor before releasing; use support to reduce the load.'
    ]::text[]
    when p.category_id like '04-%' and lower(e.name) like '%scapular pull-up%' then array[
      'Take a shoulder-width overhand grip and hang with elbows straight.',
      'Without bending elbows, draw shoulders down and lift your body a small amount.',
      'Pause briefly, then relax back to the starting hang without swinging.',
      'Keep the movement small and smooth; use foot support if the hang is too demanding.'
    ]::text[]
    when p.category_id like '04-%' and lower(e.name) like '%negative%' then array[
      'Use a step or jump to reach the top position; do not jump down into the repetition.',
      'Brace your trunk and begin with chin near or above the bar.',
      'Lower slowly for the planned count while keeping shoulders controlled.',
      'Return feet to the support and reset each repetition; stop if the descent becomes a drop.'
    ]::text[]
    when p.category_id like '04-%' and lower(e.name) like '%false-grip%' then array[
      'Take the grip so the heel of your palm sits over the bar or wrist stays curled over the rings.',
      'Begin from a supported hang or foot-assisted position and keep shoulders gently engaged.',
      'Pull only through the range where the false grip remains secure; avoid twisting the wrist suddenly.',
      'Lower with control and release only after your feet are supported if the grip fatigues.'
    ]::text[]
    when p.category_id like '04-%' and lower(e.name) like '%weighted pull-up%' then array[
      'Secure a small load so it cannot swing and take a grip you can maintain.',
      'Start from a controlled hang, brace your trunk, and draw shoulders down.',
      'Pull smoothly toward the bar without kicking or letting the load swing.',
      'Lower slowly and use a lighter load or bodyweight if the repetition stops being strict.'
    ]::text[]
    when p.category_id like '04-%' and lower(e.name) like '%l-sit pull-up%' then array[
      'Take a secure bar grip and raise legs into a tuck or L position before pulling.',
      'Brace your trunk and keep legs in front without swinging.',
      'Pull your chest toward the bar while maintaining the leg position as much as possible.',
      'Lower slowly, relax the legs only after reaching the hang, and use a tuck if needed.'
    ]::text[]
    when p.category_id like '04-%' then array[
      'Take the grip named by the variation and begin from a controlled hang.',
      'Draw shoulders down, brace your trunk, and keep legs still; use a band or foot support for assisted versions.',
      'Pull toward the bar with elbows moving down and back; aim for the height named by the variation.',
      'Lower slowly to the starting hang without dropping or swinging.',
      'For one-arm versions, use the listed assistance and stop before the shoulder rotates out of control.'
    ]::text[]
    when p.category_id like '05-%' and lower(e.name) like '%row%' then array[
      'Anchor rings securely and lean back with a straight body; bend knees to reduce difficulty.',
      'Start with arms long, palms facing as the variation requires, and shoulders controlled.',
      'Pull chest toward the rings; keep elbows and wrists following the chosen row path.',
      'Lower slowly without letting the rings twist or your hips sag.'
    ]::text[]
    when p.category_id like '05-%' and lower(e.name) like '%hang%' then array[
      'Check the rings and straps, then take the false grip or neutral grip named by the movement.',
      'Keep wrists curled over the rings and shoulders gently engaged; use foot support to unload.',
      'Hold or pull only while the grip stays secure and shoulders remain comfortable.',
      'Step down before releasing the grip; do not drop from a fatigued hang.'
    ]::text[]
    when p.category_id like '05-%' and lower(e.name) like '%curl%' then array[
      'Anchor rings securely and lean back with elbows extended and palms facing as the curl variation requires.',
      'Keep your body straight and elbows lifted in front of your shoulders.',
      'Bend elbows to bring hands toward temples or shoulders without letting hips sag.',
      'Straighten arms slowly; step closer to the anchor to reduce difficulty.'
    ]::text[]
    when p.category_id like '05-%' and lower(e.name) like '%face pull%' then array[
      'Set rings around face height and lean back with a braced, straight body.',
      'Start with arms long and palms facing each other; keep shoulders away from ears.',
      'Pull hands toward either side of your face while elbows travel outward.',
      'Return slowly without arching your lower back or shrugging.'
    ]::text[]
    when p.category_id like '05-%' then array[
      'Secure rings at the correct height and begin from a stable hang or support.',
      'Brace your trunk and keep the rings from twisting before you pull.',
      'Pull your chest toward the rings with the grip and elbow path named by the variation.',
      'Lower to the start slowly; shorten the range or use foot assistance if the rings become unstable.'
    ]::text[]
    when p.category_id like '06-%' then array[
      'Secure the bar or rings and use the grip and assistance specified by this muscle-up variation.',
      'Brace your trunk and pull powerfully toward the upper chest; keep the start controlled.',
      'As your chest reaches the bar or rings, move your shoulders over your hands and turn wrists through the transition.',
      'Press to a steady top support, then reverse the movement under control.',
      'For jumping, banded, or low transitions, reduce assistance gradually; do not kip unless the variation is explicitly kipping.'
    ]::text[]
    when p.category_id like '07-%' and lower(e.name) ~ '(push-up|push up|raise)' then array[
      'Set hands on the floor or parallettes and lean shoulders forward; spread fingers and keep elbows in the position required by the variation.',
      'Brace core and glutes, protract shoulder blades, and keep hips level.',
      'Bend elbows or move through the raise slowly, using only the range you can control.',
      'Press back or return to the lean without losing protraction.',
      'Shorten the lever or use bands/foot support before form collapses.'
    ]::text[]
    when p.category_id like '07-%' then array[
      'Place hands on a stable floor or parallettes and warm wrists and shoulders first.',
      'Lean shoulders forward and push the floor away; choose the tuck, one-leg, straddle, or full body shape named by the exercise.',
      'Brace your trunk, keep elbows straight, and hold only while shoulders stay protracted and hips remain controlled.',
      'Return feet to the floor or release the hold before fatigue causes a collapse.',
      'Use the shorter lever or band assistance if you cannot maintain the position.'
    ]::text[]
    when p.category_id like '08-%' and lower(e.name) ~ '(row|raise|pull|negative)' then array[
      'Grip a secure bar or rings and begin from the tuck or assisted shape named by the exercise.',
      'Brace hollow, depress shoulders, and keep elbows straight for raises/negatives or bend them only for row/pull variations.',
      'Move hips toward shoulder height without swinging or losing body tension.',
      'Reverse slowly to the start; shorten the lever or add band support if control fades.'
    ]::text[]
    when p.category_id like '08-%' then array[
      'Grip a secure bar or rings with straight elbows and start from a still hang.',
      'Brace into a hollow body and pull shoulders down away from your ears.',
      'Raise the tuck, one-leg, straddle, or full position named by the exercise; keep hips level with shoulders.',
      'Hold while body line stays controlled, then lower slowly to the hang.',
      'Shorten the lever or use assistance if your hips drop or you swing.'
    ]::text[]
    when p.category_id like '09-%' and lower(e.name) like '%skin the cat%' then array[
      'Grip rings or a bar securely and begin from a controlled hang with space below you.',
      'Tuck knees and rotate slowly through the shoulders; keep elbows straight and use a range that feels comfortable.',
      'Pause in the German hang only if the shoulders remain pain-free.',
      'Reverse the rotation with control and return to a hang; do not drop through the bottom.'
    ]::text[]
    when p.category_id like '09-%' then array[
      'Use a secure bar or rings and warm shoulders before loading the position.',
      'Begin in the tuck or assisted shape named by the exercise with elbows straight.',
      'Rotate shoulders into the back-lever line slowly; keep the trunk braced and avoid forcing shoulder extension.',
      'Hold only in a comfortable range, then reverse or lower under control.',
      'Shorten the lever or return to German-hang preparation if the position strains your shoulders or biceps.'
    ]::text[]
    when p.category_id like '10-%' and lower(e.name) like '%push-up%' then array[
      'Set hands shoulder width apart beside a wall or use the support named by the variation; clear the landing area.',
      'Stack shoulders over wrists and brace your trunk before lowering.',
      'Bend elbows and lower your head between your hands under control.',
      'Press evenly through both hands to return to the handstand line.',
      'Use pike push-ups or a reduced range if you cannot control the descent.'
    ]::text[]
    when p.category_id like '10-%' and lower(e.name) ~ '(kick-up|walking|turn|bail|weight shift|heel pull|toe pull|tap)' then array[
      'Warm wrists and shoulders, clear the space, and choose a safe wall or open area for this drill.',
      'Enter the position slowly using the kick-up, wall contact, or starting stance named by the exercise.',
      'Keep arms straight, shoulders pushed tall, and ribs drawn in; shift weight only as far as you can control.',
      'For walking or turns, move one hand/shoulder at a time and pause between steps.',
      'Exit with a practiced step-down or cartwheel bail before fatigue affects control.'
    ]::text[]
    when p.category_id like '10-%' then array[
      'Warm wrists and shoulders, then use a clear wall area and a safe entry for the handstand variation.',
      'Place hands shoulder width apart, lock arms comfortably, and push shoulders tall.',
      'Stack shoulders over hands and keep ribs in, glutes lightly tight, and legs together or in the named shape.',
      'Use small fingertip pressure changes to balance; keep wall support if this is a wall variation.',
      'Exit with a practiced step-down or cartwheel bail before fatigue.'
    ]::text[]
    when p.category_id like '11-%' then array[
      'Use a fixed pole or vertical bars and confirm the grip points are secure before loading them.',
      'Grip high with the pulling hand and low with the pushing hand; brace your side body.',
      'Begin with a vertical or tucked shape, pushing and pulling against the pole without twisting.',
      'Extend only to the tuck, one-leg, straddle, or full position named by the exercise.',
      'Lower under control. Return to side-plank or vertical-grip practice if the hold is unstable.'
    ]::text[]
    when p.category_id like '12-%' then array[
      'Set up on the floor, bars, or parallettes named by the exercise; check that the support is stable.',
      'Press shoulders down and brace your trunk before lifting your legs.',
      'Raise into the tuck, one-leg, L-sit, V-sit, or compression shape named by the exercise.',
      'Keep knees and toes in the intended position; breathe without leaning back or shrugging.',
      'Lower slowly and use a shorter lever or foot support if you lose shoulder depression.'
    ]::text[]
    when p.category_id like '13-%' and lower(e.name) like '%dragon flag%' then array[
      'Lie on a secure bench or floor and grip a stable anchor behind your head.',
      'Brace your trunk, lift hips, and set the tuck, negative, or straight-body shape named by the variation.',
      'Lower your body as one controlled unit; stop before your lower back arches.',
      'Return to the top without kicking, or reset from the floor between negatives.',
      'Shorten the lever if you cannot keep a rigid body line.'
    ]::text[]
    when p.category_id like '13-%' and lower(e.name) ~ '(hanging|toes-to-bar|windshield)' then array[
      'Take a secure bar grip and begin from a still hang with shoulders controlled.',
      'Brace your trunk and raise knees or legs using the range named by the exercise; avoid swinging.',
      'For rotational variations, turn through a small controlled range while keeping grip secure.',
      'Lower slowly to the hang and reset before the next repetition.',
      'Use bent knees or a smaller range if momentum takes over.'
    ]::text[]
    when p.category_id like '13-%' and lower(e.name) like '%plank%' then array[
      'Set forearms or hands under shoulders; place feet or knees as the variation allows.',
      'Make a straight line from head through hips to heels and brace abdomen and glutes.',
      'For side/reverse planks, stack or align shoulders and hips without twisting.',
      'Breathe steadily and end the hold when hips sag, rise, or rotate.',
      'Shorten the hold or use knees if you cannot keep alignment.'
    ]::text[]
    when p.category_id like '13-%' and lower(e.name) like '%hollow%' then array[
      'Lie on your back and gently press your lower back toward the floor.',
      'Lift shoulders and legs only as high as you can keep the lower back down.',
      'Hold the hollow shape or rock in a small range without letting ribs flare.',
      'Breathe steadily; bend knees or raise legs to make the position easier.'
    ]::text[]
    when p.category_id like '13-%' and lower(e.name) like '%elbow lever%' then array[
      'Practice over a mat and place hands on the floor with fingers spread.',
      'Bend elbows and place them gently against the lower abdomen or hips as the balance point.',
      'Lean forward gradually, lift one foot and then the other, and keep gaze slightly ahead.',
      'Hold only while wrists and shoulders feel comfortable; set feet down before balance fails.'
    ]::text[]
    when p.category_id like '13-%' and lower(e.name) like '%dead bug%' then array[
      'Lie on your back with arms above shoulders and hips and knees bent to about 90 degrees.',
      'Gently brace and keep your lower back comfortably connected to the floor.',
      'Slowly extend the opposite arm and leg without letting the back arch.',
      'Return to the start and alternate sides, shortening the reach if your back lifts.'
    ]::text[]
    when p.category_id like '13-%' then array[
      'Lie or brace in the starting position named by the exercise and keep your neck relaxed.',
      'Tighten your trunk before moving your arms or legs; keep the pelvis steady.',
      'Lift, curl, rotate, or step through the exercise range slowly without pulling on your neck.',
      'Return to the start with control and breathe out through the effort.',
      'Reduce range or use a simpler variation if your lower back arches or momentum takes over.'
    ]::text[]
    when p.category_id like '14-%' and lower(e.name) ~ '(pistol|shrimp)' then array[
      'Stand near a support or box and balance on the working foot; extend the free leg as the variation requires.',
      'Brace your trunk and sit hips back while the working knee tracks in line with the foot.',
      'Lower only to the depth you can control without the heel lifting or knee collapsing inward.',
      'Press through the whole foot to stand; use a box or hand support for assisted versions.',
      'Use a higher target before attempting a full single-leg squat.'
    ]::text[]
    when p.category_id like '14-%' and lower(e.name) ~ '(nordic)' then array[
      'Kneel on padding and secure your ankles under a fixed support or with a partner.',
      'Brace hips and trunk in a straight line from knees to shoulders.',
      'Lean forward slowly, resisting the fall with your hamstrings; use your hands to catch or assist as needed.',
      'Push lightly from the floor to return if the exercise is a negative version.',
      'Shorten the lowering range before you lose control.'
    ]::text[]
    when p.category_id like '14-%' and lower(e.name) ~ '(lunge|step-up|cossack)' then array[
      'Stand tall with feet stable and enough clear space to step in the direction named by the exercise.',
      'Brace your trunk and step or shift weight while keeping the front foot planted.',
      'Lower under control until both legs reach a comfortable depth; keep the front knee tracking over the foot.',
      'Push through the front foot to return and reset before changing sides.',
      'Use a shorter step or hand support if balance or knee control is lost.'
    ]::text[]
    when p.category_id like '14-%' and lower(e.name) ~ '(bridge|hip thrust)' then array[
      'Lie on your back or rest your upper back on a stable bench as the variation requires; plant feet hip width.',
      'Brace your abdomen and keep ribs down before lifting your hips.',
      'Drive through your feet and squeeze glutes until hips extend without arching your lower back.',
      'Pause briefly, then lower slowly to the start.',
      'Use a two-leg version before adding a single-leg variation or load.'
    ]::text[]
    when p.category_id like '14-%' and lower(e.name) ~ '(jump|high knees)' then array[
      'Stand with feet stable and clear the landing area; bend knees slightly to prepare.',
      'Jump or drive knees with a quick, controlled effort while keeping torso upright.',
      'Land softly through the whole foot with knees slightly bent, or alternate steps with light contacts.',
      'Reset your balance before the next repetition and stop if landings become noisy or unstable.'
    ]::text[]
    when p.category_id like '14-%' and lower(e.name) like '%calf raise%' then array[
      'Stand on level ground or a step and hold a support lightly for balance.',
      'Keep knees straight but soft and press through the ball of the foot to rise onto your toes.',
      'Pause briefly at the top without rolling ankles outward.',
      'Lower slowly below or back to level; use both legs if single-leg balance fails.'
    ]::text[]
    when p.category_id like '14-%' and lower(e.name) like '%wall sit%' then array[
      'Stand with your back against a clear wall and feet about hip width, a step in front of you.',
      'Slide down until knees are comfortably bent and roughly over your ankles.',
      'Press your back lightly into the wall and hold while breathing steadily.',
      'Slide back up before your knees or legs become painful; use a shallower bend to scale.'
    ]::text[]
    when p.category_id like '14-%' and lower(e.name) ~ '(good morning|deadlift|hamstring walkout)' then array[
      'Stand with feet hip width and knees softly bent; brace your trunk.',
      'Push hips back while keeping spine long and weight balanced through the feet.',
      'Lower only until hamstrings feel tension without rounding your back.',
      'Drive hips forward to stand; shorten the range if your back position changes.'
    ]::text[]
    when p.category_id like '14-%' and lower(e.name) ~ '(reverse nordic)' then array[
      'Kneel on padding with knees hip width and hips extended so your body forms a straight line.',
      'Brace abdomen and glutes, then lean backward slowly from the knees.',
      'Use hands or a shorter range to control the descent and return upright.',
      'Do not force the knee range; increase the lean only while it remains comfortable.'
    ]::text[]
    when p.category_id like '14-%' then array[
      'Stand with feet about hip or shoulder width and set your balance before the repetition.',
      'Brace your trunk and lower hips by bending knees and hips while keeping heels grounded.',
      'Keep knees tracking with toes and use the comfortable depth named by the variation.',
      'Press through the feet to return to standing; land softly if the variation is a jump.',
      'Use a box, hand support, or reduced range when needed.'
    ]::text[]
    when p.category_id like '15-%' and lower(e.name) like '%transition%' then array[
      'Check the bar or rings and practice from a low, assisted start before full height.',
      'Move into the transition slowly, keeping grip secure and shoulders close to the apparatus.',
      'Shift chest and shoulders over the hands without dropping suddenly through the turnover.',
      'Finish in a supported position, then reverse or dismount under control.',
      'Do not add speed until each part of the transition is repeatable.'
    ]::text[]
    when p.category_id like '15-%' and lower(e.name) like '%swing%' then array[
      'Grip the apparatus securely and begin with a small, quiet hang or support swing.',
      'Alternate hollow and arch body shapes to create a controlled rhythm; keep shoulders active.',
      'Increase swing amplitude only while grip and timing remain steady.',
      'Reduce the swing and dismount to a clear landing area before releasing.'
    ]::text[]
    when p.category_id like '15-%' and lower(e.name) like '%dismount%' then array[
      'Choose a low, stable starting position and clear the landing area.',
      'Rehearse the exit path slowly and keep hands on the apparatus until ready to release.',
      'Release only when your body is traveling toward the clear landing space.',
      'Land softly with knees bent, regain balance, and lower the difficulty if the landing is uncertain.'
    ]::text[]
    when p.category_id like '15-%' then array[
      'Use a clear space and secure apparatus; warm up wrists, shoulders, and hips first.',
      'Rehearse the entry and each linked movement at low speed before combining them.',
      'Keep grip, body tension, and transition points controlled; do not force a skill you have not practiced separately.',
      'Finish with the planned pose or dismount and hold the landing before moving again.',
      'Reduce the combination to its individual parts if timing or control breaks down.'
    ]::text[]
    when p.category_id like '16-%' and lower(e.name) ~ '(skipping|jump rope|double under)' then array[
      'Set rope length so handles reach around chest or armpit height and stand on a clear, level surface.',
      'Keep elbows near your sides and turn the rope mainly from the wrists.',
      'Use low, relaxed jumps and land softly on the balls of your feet; for double unders, increase wrist speed only when rhythm is steady.',
      'Pause and reset after missed turns; build rounds or time gradually.'
    ]::text[]
    when p.category_id like '16-%' and lower(e.name) like '%running%' or p.category_id like '16-%' and lower(e.name) like '%run%' or p.category_id like '16-%' and lower(e.name) like '%sprinting%' then array[
      'Choose a clear route or track and begin with an easy walk or jog to warm up.',
      'Run with relaxed shoulders, a steady trunk, and short quiet steps at the planned pace.',
      'For intervals or sprints, use the planned work/rest time and walk until breathing is controlled between efforts.',
      'Cool down with an easy walk; add distance or speed gradually rather than increasing both at once.'
    ]::text[]
    when p.category_id like '16-%' then array[
      'Choose a safe route and start with an easy warm-up pace.',
      'Keep effort conversational for recovery and distance work, or follow the set interval for harder sessions.',
      'Maintain relaxed posture and steady steps; stop if you feel unwell or get sharp pain.',
      'Finish with an easy walk and build duration gradually.'
    ]::text[]
    when p.category_id like '17-%' and lower(e.name) like '%wrist%' then array[
      'Rest the forearm on a stable surface or hold the arm comfortably in front of you.',
      'Move the wrist slowly through the circles, flexion, extension, or pulses named by the drill.',
      'Keep fingers relaxed and use a range that feels like gentle motion, not a forced stretch.',
      'Repeat smoothly on both sides and stop for pinching, numbness, or sharp pain.'
    ]::text[]
    when p.category_id like '17-%' and lower(e.name) ~ '(shoulder|arm|scapular|hang)' then array[
      'Stand or hang in a stable position and keep your ribs from flaring.',
      'Move shoulders or shoulder blades through the named circle, reach, shrug, or hang pattern slowly.',
      'Keep elbows straight for scapular drills and use assistance for hanging if needed.',
      'Repeat both sides where applicable and stay within a comfortable shoulder range.'
    ]::text[]
    when p.category_id like '17-%' and lower(e.name) like '%foam rolling%' then array[
      'Place the roller under the muscle area you intend to loosen, avoiding joints and the lower back.',
      'Support body weight with your hands or feet so pressure stays comfortable.',
      'Roll slowly over a short area, pausing gently on tight spots without forcing pain.',
      'Spend a brief, even amount of time on each side and stop if you feel numbness or sharp pain.'
    ]::text[]
    when p.category_id like '17-%' then array[
      'Settle into a stable stance or floor position and breathe normally.',
      'Move the named joint or muscle slowly into a gentle stretch or mobility range.',
      'Pause where you feel mild tension, keeping the stretch pain-free and without bouncing.',
      'Ease back to the start and repeat on the other side when applicable.'
    ]::text[]
    when p.category_id like '18-%' and lower(e.name) like '%walking%' then array[
      'Choose a safe, level route and begin at a relaxed pace.',
      'Let your arms move naturally and keep breathing easy.',
      'Walk until your breathing settles without turning recovery into a hard workout.',
      'Slow down and stop if symptoms or discomfort increase.'
    ]::text[]
    when p.category_id like '18-%' and lower(e.name) like '%breathing%' then array[
      'Sit or lie in a comfortable, supported position.',
      'Relax shoulders and jaw, then breathe in gently through the nose if comfortable.',
      'Let each exhale be slow and easy; never force or hold your breath.',
      'Stop and breathe normally if you feel dizzy or uncomfortable.'
    ]::text[]
    when p.category_id like '18-%' then array[
      'Choose a comfortable position and support the body so it can relax.',
      'Move gently through a pain-free range or rest completely for the planned recovery period.',
      'Breathe normally and avoid forcing a stretch or pressing hard on sore areas.',
      'Finish feeling the same or better; stop if discomfort increases.'
    ]::text[]
    when p.category_id like '19-%' and lower(e.name) like '%planche%' then array[
      'Warm wrists and shoulders, then place hands on a stable floor or parallettes.',
      'Lean shoulders forward and push the floor away while keeping elbows straight.',
      'Brace your trunk and hold the tuck or progression you can maintain with level hips.',
      'Return feet to the floor before your shoulders or wrists lose control.'
    ]::text[]
    when p.category_id like '19-%' and lower(e.name) like '%lever%' then array[
      'Grip a secure bar or rings and begin from a controlled hang.',
      'Brace your trunk, set shoulders, and enter the tuck or assisted lever position.',
      'Keep the body line level for a short hold, then lower slowly.',
      'Use a shorter lever or band assistance if hips drop or shoulders lose position.'
    ]::text[]
    when p.category_id like '19-%' and lower(e.name) like '%handstand%' then array[
      'Warm wrists and shoulders and clear a safe practice area.',
      'Use a wall-supported entry and stack shoulders over hands with arms straight.',
      'Brace ribs and glutes, push tall through shoulders, and hold only while balanced.',
      'Exit with a practiced step-down or cartwheel bail before fatigue.'
    ]::text[]
    when p.category_id like '19-%' and lower(e.name) like '%muscle-up%' then array[
      'Use a secure bar or rings and choose a band-assisted or low transition if needed.',
      'Pull toward chest height and keep the body braced.',
      'Turn shoulders and wrists through the transition, then press to top support.',
      'Lower or dismount with control; build high pulls and support strength first.'
    ]::text[]
    when p.category_id like '19-%' and lower(e.name) like '%flag%' then array[
      'Use a fixed vertical pole or bars and confirm your grip points.',
      'Set top-hand pull and bottom-hand push, then brace your side body.',
      'Start tucked or vertical and extend only as far as you can control.',
      'Lower slowly and return to a side-plank or tuck variation if unstable.'
    ]::text[]
    when p.category_id like '19-%' and lower(e.name) like '%l-sit%' then array[
      'Set up on stable bars, parallettes, or the floor and grip or plant hands beside your hips.',
      'Press shoulders down and brace before lifting your feet.',
      'Tuck or extend legs into the hold only as far as you can keep elbows straight and torso upright.',
      'Lower feet slowly; use a tuck variation to build the full L-sit.'
    ]::text[]
    when p.category_id like '19-%' then array[
      'Set up in a clear area and warm the joints used by this skill.',
      'Practice the easiest stable entry or progression for the skill.',
      'Keep the body position controlled for a short hold or single repetition.',
      'Exit safely and advance only after the current position is repeatable.'
    ]::text[]
    else array[
      'Set up: Arrange your body and equipment for this exercise; use a stable support or assistance if needed.',
      'Brace: Tighten the muscles that keep your trunk and joints steady before starting.',
      'Perform: Move through a comfortable range at a speed you can control.',
      'Finish safely: Return to the start under control and stop if form breaks or pain occurs.'
    ]::text[]
  end,
  common_mistakes=case
    when lower(e.name) like '%ring support hold%' or lower(e.name) like '%ring dip%' then array[
      'Letting rings drift away from the body or wobble without control.',
      'Shrugging shoulders, swinging, or bending elbows during a straight-arm support hold.',
      'Attempting ring dips before a stable ring support hold is repeatable.',
      'Forcing depth or continuing through sharp shoulder or elbow pain.'
    ]::text[]
    when p.category_id like '01-%' or p.category_id like '02-%' or p.category_id like '03-%' then array[
      'Letting hips sag or pike instead of keeping the trunk braced.',
      'Flaring elbows straight sideways or shrugging shoulders toward the ears.',
      'Dropping quickly, bouncing, or cutting range short without using a planned easier variation.',
      'Holding your breath through the whole set.'
    ]::text[]
    when p.category_id like '04-%' or p.category_id like '05-%' or p.category_id like '06-%' or p.category_id like '08-%' then array[
      'Kipping or swinging when the variation is meant to be controlled.',
      'Shrugging shoulders or losing grip and shoulder control at the start.',
      'Dropping through the lowering phase instead of controlling it.',
      'Using a lever or transition that is too difficult to repeat safely.'
    ]::text[]
    when p.category_id like '07-%' or p.category_id like '09-%' or p.category_id like '10-%' or p.category_id like '11-%' or p.category_id like '12-%' then array[
      'Attempting a longer lever or freestanding position before the easier shape is steady.',
      'Losing shoulder position, trunk tension, or a controlled exit as fatigue builds.',
      'Forcing wrist, shoulder, or back range to reach the final shape.',
      'Holding your breath instead of using short, controlled practice sets.'
    ]::text[]
    when p.category_id like '13-%' then array[
      'Letting the lower back arch or hips rotate as the arms or legs move.',
      'Pulling on the neck or using momentum to finish repetitions.',
      'Holding the breath until the set ends.',
      'Continuing after trunk position is no longer controlled.'
    ]::text[]
    when p.category_id like '14-%' then array[
      'Letting the foot collapse or knee twist inward while lowering.',
      'Dropping into depth or shifting balance onto the toes without control.',
      'Using a single-leg range you cannot stand up from smoothly.',
      'Landing stiffly on jump variations.'
    ]::text[]
    when p.category_id like '15-%' then array[
      'Combining transitions before each part is practiced on its own.',
      'Releasing grip or attempting a dismount without a clear landing area.',
      'Adding speed or amplitude before timing is consistent.',
      'Continuing when grip, landing, or shoulder control is uncertain.'
    ]::text[]
    when p.category_id like '16-%' then array[
      'Starting too fast and losing relaxed, repeatable form.',
      'Increasing speed, distance, or rope volume too quickly.',
      'Skipping recovery between hard intervals.',
      'Ignoring pain, dizziness, or unusual shortness of breath.'
    ]::text[]
    when p.category_id like '17-%' or p.category_id like '18-%' then array[
      'Forcing a stretch or bouncing into an end position.',
      'Holding your breath or tensing the rest of your body.',
      'Treating sharp pain or tingling as normal stretching sensation.'
    ]::text[]
    else array[
      'Moving faster or through more range than you can control.',
      'Holding your breath and losing trunk position.',
      'Choosing a progression that is too difficult to repeat cleanly.',
      'Ignoring sharp pain, numbness, or unusual discomfort.'
    ]::text[]
  end
from primary_rows p where lower(trim(e.name))=lower(trim(p.name));

insert into public.exercise_catalog_categories(exercise_id,category_id,sort_index)
select e.id,s.category_id,s.sort_index from exercise_library_source s
join public.exercise_catalog e on lower(trim(e.name))=lower(trim(s.name))
on conflict(exercise_id,category_id) do update set sort_index=excluded.sort_index;

-- Structured links to the existing skill catalog; no duplicate skill system.
insert into public.exercise_catalog_skills(exercise_id,skill_id,relationship_type)
select distinct e.id,m.skill_id,m.relationship_type from public.exercise_catalog e
join exercise_library_source s on lower(trim(s.name))=lower(trim(e.name))
cross join lateral (
  select 'planche'::text skill_id,'related_skill'::text relationship_type where s.category_id='07-planche-progressions' or lower(e.name) like '%planche%' or lower(e.name) like '%maltese%' or lower(e.name) like '%victorian%'
  union all select 'frontlever','related_skill' where s.category_id='08-front-lever-progressions' or lower(e.name) like '%front lever%' or (s.category_id in ('04-pull-exercises','05-ring-pull-exercises') and lower(e.name) ~ '(scapular|row|active hang|pull-up)')
  union all select 'backlever','related_skill' where s.category_id='09-back-lever-progressions' or lower(e.name) like '%back lever%' or lower(e.name) in ('skin the cat','german hang preparation','german hang') or lower(e.name) like '%hefesto%'
  union all select 'handstand','related_skill' where s.category_id='10-handstand-progressions' or lower(e.name) like '%handstand%'
  union all select 'hspu','supporting' where lower(e.name) like '%handstand push-up%' or lower(e.name) like '%hspu%' or lower(e.name) like '%pike push-up%'
  union all select 'muscleup','related_skill' where (s.category_id='06-muscle-up-exercises' and lower(e.name) not like '%ring%') or (s.category_id in ('04-pull-exercises','05-ring-pull-exercises') and lower(e.name) ~ '(explosive|chest-to-bar|high pull|false-grip)')
  union all select 'ringmuscleup','related_skill' where (s.category_id='06-muscle-up-exercises' and lower(e.name) like '%ring%') or (s.category_id='05-ring-pull-exercises' and lower(e.name) like '%false-grip%')
  union all select 'humanflag','related_skill' where s.category_id='11-human-flag-progressions' or lower(e.name) like '%human flag%' or lower(e.name) in ('side plank','side hang')
  union all select 'lsit','related_skill' where s.category_id='12-l-sit-v-sit-and-compression' or lower(e.name) like '%l-sit%' or lower(e.name) like '%v-sit%' or lower(e.name) like '%compression%'
  union all select 'onearm','related_skill' where lower(e.name) like '%one-arm pull-up%' or lower(e.name) like '%archer pull-up%' or lower(e.name) like '%typewriter pull-up%'
  union all select 'dragonflag','related_skill' where lower(e.name) like '%dragon flag%' or lower(e.name) like '%hollow body%'
  union all select 'pistol','related_skill' where lower(e.name) like '%pistol squat%' or lower(e.name) like '%shrimp squat%'
) m where exists(select 1 from public.skill_catalog sk where sk.id=m.skill_id)
on conflict(exercise_id,skill_id,relationship_type) do nothing;

-- Category-wide support links connect the full exercise catalog to the skills
-- those movements can build. These links feed usage/history; they never certify
-- a progression rung by themselves.
with category_skill_links(category_id, skill_id) as (
  values
    ('01-push-exercises','planche'),('01-push-exercises','pseudoplanche'),('01-push-exercises','ninety'),('01-push-exercises','hspu'),
    ('02-ring-push-exercises','planche'),('02-ring-push-exercises','pseudoplanche'),('02-ring-push-exercises','ninety'),('02-ring-push-exercises','ringdips'),('02-ring-push-exercises','ringmuscleup'),('02-ring-push-exercises','hspu'),
    ('03-dip-and-bar-push-exercises','ringdips'),('03-dip-and-bar-push-exercises','muscleup'),
    ('04-pull-exercises','frontlever'),('04-pull-exercises','backlever'),('04-pull-exercises','muscleup'),('04-pull-exercises','onearm'),
    ('05-ring-pull-exercises','frontlever'),('05-ring-pull-exercises','backlever'),('05-ring-pull-exercises','muscleup'),('05-ring-pull-exercises','ringmuscleup'),('05-ring-pull-exercises','onearm'),
    ('07-planche-progressions','planche'),('07-planche-progressions','pseudoplanche'),('07-planche-progressions','ninety'),
    ('08-front-lever-progressions','frontlever'),('08-front-lever-progressions','dragonflag'),('08-front-lever-progressions','lsit'),('08-front-lever-progressions','humanflag'),
    ('09-back-lever-progressions','backlever'),('09-back-lever-progressions','frontlever'),('09-back-lever-progressions','dragonflag'),('09-back-lever-progressions','humanflag'),('09-back-lever-progressions','ringmuscleup'),
    ('10-handstand-progressions','handstand'),('10-handstand-progressions','hspu'),('10-handstand-progressions','planche'),('10-handstand-progressions','ninety'),
    ('11-human-flag-progressions','humanflag'),('11-human-flag-progressions','frontlever'),('11-human-flag-progressions','backlever'),('11-human-flag-progressions','onearm'),
    ('12-l-sit-v-sit-and-compression','lsit'),('12-l-sit-v-sit-and-compression','dragonflag'),('12-l-sit-v-sit-and-compression','frontlever'),('12-l-sit-v-sit-and-compression','humanflag'),
    ('13-core-exercises','dragonflag'),('13-core-exercises','lsit'),('13-core-exercises','frontlever'),('13-core-exercises','backlever'),('13-core-exercises','humanflag'),
    ('14-leg-exercises','pistol')
), special_links(exercise_id, skill_id) as (
  select c.exercise_id, case when lower(e.name) like '%ring%' then 'ringmuscleup' else 'muscleup' end
  from public.exercise_catalog_categories c join public.exercise_catalog e on e.id = c.exercise_id
  where c.category_id = '06-muscle-up-exercises'
  union all
  select c.exercise_id, skill.id
  from public.exercise_catalog_categories c
  join public.exercise_catalog e on e.id = c.exercise_id
  cross join lateral (values
    ('planche'),('pseudoplanche'),('ninety'),('hspu'),('ringdips'),('ringmuscleup'),
    ('frontlever'),('backlever'),('onearm'),('humanflag'),('lsit'),('dragonflag'),('pistol')
  ) skill(id)
  where c.category_id = '15-freestyle-and-dynamic-movements'
    and (
      (skill.id in ('planche','pseudoplanche','ninety') and lower(e.name) like '%planche%')
      or (skill.id = 'hspu' and lower(e.name) ~ '(handstand push|hspu|pike)')
      or (skill.id in ('ringdips','ringmuscleup') and lower(e.name) ~ '(ring.*dip|ring.*support|ring.*muscle-up)')
      or (skill.id in ('frontlever','backlever') and lower(e.name) like '%lever%')
      or (skill.id = 'onearm' and lower(e.name) ~ '(one-arm|archer pull)')
      or (skill.id = 'humanflag' and lower(e.name) like '%flag%')
      or (skill.id = 'lsit' and lower(e.name) ~ '(l-sit|v-sit|compression)')
      or (skill.id = 'dragonflag' and lower(e.name) like '%dragon flag%')
      or (skill.id = 'pistol' and lower(e.name) ~ '(pistol|shrimp squat)')
    )
  union all
  select c.exercise_id, skill.id
  from public.exercise_catalog_categories c
  join public.exercise_catalog e on e.id = c.exercise_id
  cross join lateral (values ('handstand'),('hspu'),('planche'),('backlever'),('ringdips')) skill(id)
  where c.category_id in ('17-warm-up-and-mobility','18-recovery')
    and (
      (skill.id in ('handstand','hspu','planche') and lower(e.name) ~ '(wrist|shoulder|overhead)')
      or (skill.id in ('backlever','ringdips') and lower(e.name) ~ '(shoulder|ring|scapular)')
    )
)
insert into public.exercise_catalog_skills(exercise_id, skill_id, relationship_type)
select distinct link.exercise_id, link.skill_id, 'supporting'
from (
  select c.exercise_id, mapped.skill_id
  from public.exercise_catalog_categories c
  join category_skill_links mapped on mapped.category_id = c.category_id
  union all
  select exercise_id, skill_id from special_links
) link
where exists (select 1 from public.skill_catalog skill where skill.id = link.skill_id)
on conflict(exercise_id, skill_id, relationship_type) do nothing;

update public.exercise_catalog e set
  skill_tags=coalesce((select array_agg(distinct link.skill_id order by link.skill_id)
    from public.exercise_catalog_skills link where link.exercise_id=e.id),'{}'::text[]),
  skill_tag=coalesce(e.skill_tag,(select link.skill_id from public.exercise_catalog_skills link
    where link.exercise_id=e.id order by link.skill_id limit 1))
where exists(select 1 from public.exercise_catalog_skills link where link.exercise_id=e.id);

with pairs(source_name,target_name,relationship_type,notes) as (values
('Incline Push-up','Standard Push-up','progression','Increase the challenge as incline repetitions become controlled.'),
('Standard Push-up','Decline Push-up','progression','Use a stable decline and controlled shoulder position.'),
('Decline Push-up','Diamond Push-up','progression','Narrow the hands after standard pressing is strong.'),
('Diamond Push-up','Archer Push-up','progression','Shift more load toward one side.'),
('Archer Push-up','One-Arm Push-up','progression','Advanced unilateral pressing target.'),
('Standard Push-up','Wide-Grip Push-up','alternative','Different hand width and pressing emphasis.'),
('Standard Push-up','Close-Grip Push-up','alternative','Different hand width and triceps emphasis.'),
('Knee Push-up','Standard Push-up','progression','Move to full body alignment when controlled.'),
('Negative Push-up','Standard Push-up','prerequisite','Controlled lowering develops pressing control.'),
('Ring Support Hold','Ring Turn-Out Support Hold','progression','Add external rotation after stable support.'),
('Ring Support Hold','Parallel Bar Support Hold','easier_variation','Stable parallel bars reduce the balance demand of rings.'),
('Ring Push-up','Deep Ring Push-up','progression','Increase range while keeping the rings controlled.'),
('Ring Push-up','Standard Push-up','equipment_variation','Stable floor variation of ring pressing.'),
('Ring Push-up','Wide Ring Push-up','alternative','Different ring width and chest emphasis.'),
('Ring Support Hold','Ring Dip','prerequisite','Stable support is a foundation for ring dips.'),
('Ring Dip','Parallel Bar Dip','easier_variation','Parallel bars reduce ring instability while preserving the dip pattern.'),
('Ring Dip','Assisted Dip','regression','Use assistance to reduce load while building dip strength.'),
('Ring Dip','Ring RTO Dip','progression','Turn the rings out after stable ring dips.'),
('Ring Turn-Out Support Hold','Ring RTO Dip','progression','Build a controlled turned-out support before turned-out dips.'),
('Ring RTO Dip','Weighted Dip','progression','Add external load only after controlled turned-out ring dips.'),
('Assisted Dip','Negative Dip','progression','Reduce support and control the lowering phase.'),
('Negative Dip','Parallel Bar Dip','progression','Add full repetitions when lowering is controlled.'),
('Parallel Bar Dip','Forward-Lean Dip','harder_variation','Forward lean increases chest demand.'),
('Parallel Bar Dip','Straight Bar Dip','equipment_variation','Bar position changes the dip variation.'),
('Band-Assisted Pull-up','Negative Pull-up','progression','Reduce assistance while building lowering control.'),
('Negative Pull-up','Strict Pull-up','progression','Add full concentric repetitions when ready.'),
('Strict Pull-up','Explosive Pull-up','progression','Add speed after strict pulling is consistent.'),
('Strict Pull-up','Chest-to-Bar Pull-up','progression','Increase pulling height while staying strict.'),
('Chest-to-Bar Pull-up','High Pull-up','progression','Build greater pulling height for transitions.'),
('High Pull-up','Archer Pull-up','progression','Progress toward unilateral pulling strength.'),
('Archer Pull-up','One-Arm Pull-up','progression','Advanced unilateral pulling goal.'),
('High Pull-up','Low-Bar Muscle-up Transition','prerequisite','High pulling supports the turnover.'),
('Australian Pull-up','Strict Pull-up','progression','Increase vertical pulling demand gradually.'),
('Chin-up','Strict Pull-up','alternative','Related vertical pull with a different grip.'),
('Neutral-Grip Pull-up','Strict Pull-up','alternative','Grip variation for vertical pulling.'),
('Ring Scapular Row','Ring Row','prerequisite','Learn shoulder-blade control before full rows.'),
('Ring Row','Feet-Elevated Ring Row','progression','Increase leverage demand.'),
('Ring Row','Inverted Row','equipment_variation','Similar horizontal pulling with a different setup.'),
('Ring Row','Archer Ring Row','progression','Shift more load toward one arm.'),
('Ring False-Grip Hang','Ring False-Grip Pull-up','progression','Build pulling strength while maintaining false grip.'),
('Explosive Pull-up','Chest-to-Bar Pull-up','related_movement_pattern','Both train high pulling power.'),
('Chest-to-Bar Pull-up','Low-Bar Muscle-up Transition','prerequisite','High pulling strength supports transition practice.'),
('Low-Bar Muscle-up Transition','Assisted Muscle-up Transition','progression','Increase range and reduce support gradually.'),
('Assisted Muscle-up Transition','Negative Muscle-up','progression','Control the transition on the way down.'),
('Negative Muscle-up','Bar Muscle-up','progression','Build a controlled full transition.'),
('Bar Muscle-up','Strict Bar Muscle-up','harder_variation','Remove kip and keep the transition strict.'),
('Ring Support Hold','Low-Ring Muscle-up','prerequisite','Stable ring support underpins ring transitions.'),
('Ring False-Grip Hang','Low-Ring Muscle-up','supporting','Develop the grip used in ring transitions.'),
('Low-Ring Muscle-up','Ring Muscle-up','progression','Increase transition height and reduce support.'),
('Ring Muscle-up','Strict Ring Muscle-up','harder_variation','Perform the transition without momentum.'),
('Planche Lean','Frog Stand','progression','Introduce balance while building forward shoulder loading.'),
('Frog Stand','Tuck Planche','progression','Move the knees away from the arms gradually.'),
('Tuck Planche','Advanced Tuck Planche','progression','Open the hip angle while maintaining protraction.'),
('Advanced Tuck Planche','Half-Lay Planche','progression','Lengthen the body lever gradually.'),
('Half-Lay Planche','One-Leg Planche','progression','Extend one leg while controlling the pelvis.'),
('One-Leg Planche','Straddle Planche','progression','Extend both legs into a straddle.'),
('Straddle Planche','Full Planche','progression','Close the legs after a stable straddle.'),
('Planche Lean','Pseudo-Planche Push-up','supporting','Build lean and protraction strength.'),
('Tuck Planche','Tuck Planche Push-up','supporting','Dynamic pressing variation of the tuck hold.'),
('Tuck Planche Push-up','Advanced Tuck Planche Push-up','progression','Increase the lever only with stable shoulders.'),
('German Hang Preparation','German Hang','progression','Enter the position gradually before loading it.'),
('Skin the Cat','German Hang','prerequisite','Controlled rotation builds familiarity with the hang.'),
('German Hang','Tuck Back Lever','progression','Progress only with comfortable shoulder extension.'),
('Tuck Back Lever','Advanced Tuck Back Lever','progression','Open the tuck while maintaining body position.'),
('Advanced Tuck Back Lever','Half-Lay Back Lever','progression','Lengthen the body lever gradually.'),
('Half-Lay Back Lever','One-Leg Back Lever','progression','Extend one leg under control.'),
('One-Leg Back Lever','Straddle Back Lever','progression','Extend both legs into a straddle.'),
('Straddle Back Lever','Full Back Lever','progression','Close the legs after building a stable straddle.'),
('Tuck Front Lever','Advanced Tuck Front Lever','progression','Open the tuck while maintaining a hollow body.'),
('Advanced Tuck Front Lever','Half-Lay Front Lever','progression','Lengthen the lever gradually.'),
('Half-Lay Front Lever','One-Leg Front Lever','progression','Extend one leg while keeping hips level.'),
('One-Leg Front Lever','Straddle Front Lever','progression','Extend both legs into a straddle.'),
('Straddle Front Lever','Full Front Lever','progression','Close the legs after a stable straddle.'),
('One-Arm Tuck Front Lever','One-Arm Advanced Tuck Front Lever','progression','Increase the lever while maintaining one-arm control.'),
('One-Arm Advanced Tuck Front Lever','One-Arm Straddle Front Lever','progression','Extend into a straddle.'),
('One-Arm Straddle Front Lever','One-Arm Full Front Lever','progression','Close the legs with control.'),
('Tuck Front Lever','Tuck Front Lever Row','supporting','Dynamic rowing supports the isometric lever.'),
('Tuck Front Lever Row','Advanced Tuck Front Lever Row','progression','Increase body extension gradually.'),
('Wall Handstand','Chest-to-Wall Handstand','progression','Build a stacked line facing the wall.'),
('Back-to-Wall Handstand','Handstand Kick-ups','progression','Practice entering the balance position.'),
('Chest-to-Wall Handstand','Handstand Weight Shifts','progression','Learn controlled pressure shifts through the hands.'),
('Handstand Weight Shifts','Handstand Heel Pulls','progression','Begin shifting away from wall support.'),
('Handstand Heel Pulls','Freestanding Handstand','progression','Build brief unsupported balance.'),
('Freestanding Handstand','Freestanding Balance','progression','Extend balance time with small finger corrections.'),
('Freestanding Balance','Handstand Walking','progression','Add controlled steps after balance is consistent.'),
('Wall Handstand','Wall-Assisted Handstand Push-up','supporting','Wall position supports vertical pressing practice.'),
('Wall-Assisted Handstand Push-up','Chest-to-Wall Handstand Push-up','progression','Increase control and pressing range.'),
('Chest-to-Wall Handstand Push-up','Freestanding Handstand Push-up','progression','Progress to unsupported pressing when ready.'),
('Side Plank','Tuck Human Flag','supporting','Build lateral trunk strength for flag progressions.'),
('Side Hang','Tuck Human Flag','progression','Add a compact flag position after the side hang.'),
('Tuck Human Flag','One-Leg Human Flag','progression','Extend one leg while maintaining the flag line.'),
('One-Leg Human Flag','Straddle Human Flag','progression','Extend both legs into a straddle.'),
('Straddle Human Flag','Full Human Flag','progression','Close the legs after a stable straddle.'),
('Vertical Pole Grip','Vertical Flag','progression','Build a vertical flag position from the pole grip.'),
('Tuck L-Sit','One-Leg L-Sit','progression','Extend one leg while keeping shoulders depressed.'),
('One-Leg L-Sit','Full L-Sit','progression','Extend both legs when compression allows.'),
('Full L-Sit','Advanced L-Sit','harder_variation','Increase compression demand while holding the L position.'),
('Full L-Sit','V-Sit','progression','Increase hip compression and leg height.'),
('Seated Leg Lift','Compression Pike Lift','progression','Increase active compression range.'),
('Compression Pike Lift','Straddle Compression','progression','Transfer compression strength to a straddle.'),
('Hollow Body Hold','Hollow Body Rock','progression','Add controlled movement without losing the hollow shape.'),
('Negative Dragon Flag','Tuck Dragon Flag','progression','Build the tucked dragon-flag movement after controlling the descent.'),
('Negative Dragon Flag','Full Dragon Flag','progression','Attempt full repetitions after controlled negatives.'),
('Assisted Squat','Bodyweight Squat','progression','Reduce assistance while keeping balance and depth.'),
('Bodyweight Squat','Deep Squat','progression','Build comfortable depth with control.'),
('Assisted Pistol Squat','Box Pistol Squat','progression','Reduce support and control the target depth.'),
('Box Pistol Squat','Pistol Squat','progression','Reduce the box height as control improves.'),
('Assisted Shrimp Squat','Full Shrimp Squat','progression','Reduce assistance while keeping the knee comfortable.'),
('Negative Nordic Curl','Nordic Curl','progression','Build the concentric phase after controlled negatives.'),
('Warm-up Jog','Easy Running','prerequisite','Gradual warm-up before steady running.'),
('Easy Running','Distance Running','progression','Build distance at a manageable pace.'),
('Basic Skipping','High-Knee Skipping','progression','Add a coordination challenge after steady rhythm.'),
('High-Knee Skipping','Double Under Skipping','progression','Build timing and rope speed progressively.'),
('Basic Skipping','Jump Rope Endurance','progression','Increase continuous time as technique improves.'),
('Wrist Circles','Wrist Warm-up','supporting','Gentle preparation before wrist-loaded practice.'),
('Scapular Pull-up','Strict Pull-up','supporting','Develop shoulder-blade control for pulling.'),
('Active Hang','Strict Pull-up','prerequisite','Build active shoulder control before full pulls.'),
('Shoulder Dislocates','Handstand','supporting','Shoulder mobility supports overhead positioning.'),
('Ring Row','Ring Biceps Curl','related_movement_pattern','Shared ring pulling setup with a different emphasis.'),
('Ring Pull-up','Ring Chin-up','alternative','Grip variation for ring-based vertical pulling.'),
('Planche Lean','Wide Planche Lean','alternative','Hand width changes the lean variation.'),
('One-Arm Push-up','Archer Push-up','easier_variation','Use an archer variation to reduce unilateral demand.'),
('Strict Pull-up','Negative Pull-up','easier_variation','Use controlled lowering to reduce concentric demand.'),
('Full Front Lever','Tuck Front Lever','easier_variation','Tuck the legs to reduce the lever.'),
('Full Back Lever','Tuck Back Lever','easier_variation','Tuck the legs to reduce the lever.'),
('Outdoor Running','Track Running','alternative','Same locomotion pattern in a different setting.'),
('Jump Rope Skipping','Basic Skipping','alternative','Basic rope rhythm variation.'),
('Handstand','Wall Handstand','regression','Use wall support to learn the inverted position.'),
('Muscle-up','Jumping Muscle-up','regression','Use assistance to learn the transition.'),
('Human Flag','Tuck Human Flag','regression','Tuck the legs to reduce the lever.'),
('L-Sit','Tuck L-Sit','regression','Tuck the legs to reduce compression demand.'),
('One-Arm Pull-up','Assisted One-Arm Pull-up','regression','Use assistance to reduce unilateral load.')
)
insert into public.exercise_relationships(id,source_exercise_id,target_exercise_id,relationship_type,notes)
select 'rel-'||substr(md5(p.relationship_type||'|'||lower(p.source_name)||'|'||lower(p.target_name)),1,12),src.id,dst.id,p.relationship_type,p.notes
from pairs p join public.exercise_catalog src on lower(trim(src.name))=lower(trim(p.source_name))
join public.exercise_catalog dst on lower(trim(dst.name))=lower(trim(p.target_name)) where src.id<>dst.id
on conflict(source_exercise_id,target_exercise_id,relationship_type) do update set notes=excluded.notes;

do $$ declare source_rows int; unique_names int; imported_rows int; missing_names int; incomplete_guides int; begin
  select count(*),count(distinct lower(trim(name))) into source_rows,unique_names from exercise_library_source;
  select count(*) into imported_rows from exercise_library_source s join public.exercise_catalog_categories ec on ec.category_id=s.category_id
    join public.exercise_catalog e on e.id=ec.exercise_id and lower(trim(e.name))=lower(trim(s.name));
  select count(*) into missing_names from (select distinct lower(trim(s.name)) from exercise_library_source s
    where not exists(select 1 from public.exercise_catalog e where lower(trim(e.name))=lower(trim(s.name)))) missing;
  select count(distinct e.id) into incomplete_guides from exercise_library_source s
    join public.exercise_catalog e on lower(trim(e.name))=lower(trim(s.name))
    where cardinality(e.instruction_steps)<3 or cardinality(e.common_mistakes)<3;
  if source_rows<>378 or unique_names<>369 or imported_rows<>source_rows or missing_names<>0 or incomplete_guides<>0 then
    raise exception 'Exercise import verification failed: source %, unique %, linked %, missing %, incomplete guides %',source_rows,unique_names,imported_rows,missing_names,incomplete_guides;
  end if;
end $$;

select c.name category,count(s.name) source_count,count(e.id) imported_count,count(s.name)-count(e.id) missing
from public.exercise_category_catalog c left join exercise_library_source s on s.category_id=c.id
left join public.exercise_catalog_categories ec on ec.category_id=c.id
left join public.exercise_catalog e on e.id=ec.exercise_id and lower(trim(e.name))=lower(trim(s.name))
where c.sort between 1 and 19 group by c.id,c.name,c.sort order by c.sort;


-- ============================================================================

-- ============================================================================
-- ============================================================================
-- ============================================================================
-- ============================================================================
