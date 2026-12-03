-- Phase 12/12: skill-aware exercise relationships. Apply after part 11.
-- Build a structured relevance profile for the complete exercise catalog.
-- Progression links certify ladder rungs; supporting links feed skill usage
-- and history without pretending to be a harder progression.

create table if not exists public.exercise_skill_profiles (
  exercise_id text not null references public.exercise_catalog(id) on delete cascade,
  skill_id text not null references public.skill_catalog(id) on delete cascade,
  role text not null check (role in ('progression','supporting','prerequisite','alternative')),
  confidence numeric(4,3) not null check (confidence >= 0 and confidence <= 1),
  progression_level numeric(5,2),
  rationale text not null,
  primary key (exercise_id, skill_id)
);
alter table public.exercise_skill_profiles
  add column if not exists progression_level numeric(5,2);
alter table public.exercise_skill_profiles enable row level security;
drop policy if exists "exercise skill profiles read" on public.exercise_skill_profiles;
create policy "exercise skill profiles read" on public.exercise_skill_profiles
  for select to authenticated using (true);
grant select on public.exercise_skill_profiles to authenticated;

-- These are exercise-to-skill roles, not name-equality rung matches. The
-- catalog category, movement pattern, explicit skill tags, and movement family
-- determine which skills receive supporting statistics.
delete from public.exercise_skill_profiles;
with exercise_features as (
  select e.id, e.name, lower(e.name) as name_lc, e.category, e.movement_pattern,
    e.skill_tag, e.skill_tags,
    coalesce(array_agg(distinct c.category_id) filter (where c.category_id is not null), '{}'::text[]) as category_ids
  from public.exercise_catalog e
  left join public.exercise_catalog_categories c on c.exercise_id = e.id
  group by e.id, e.name, e.category, e.movement_pattern, e.skill_tag, e.skill_tags
), candidate_profiles as (
  select f.id exercise_id, 'planche'::text skill_id, 'supporting'::text role,
    case when f.name_lc ~ '(planche|maltese|victorian)' then 0.990 else 0.850 end confidence,
    case when f.name_lc ~ '(planche|maltese|victorian)' then 'Movement family identifies straight-arm planche or maltese work.' else 'Catalogued in planche progressions.' end rationale
  from exercise_features f where f.name_lc ~ '(planche|maltese|victorian)' or '07-planche-progressions' = any(f.category_ids)

  union all
  select f.id, 'pseudoplanche', 'supporting',
    case when f.name_lc ~ '(pseudo.?planche|planche.?lean)' then 0.980 else 0.650 end,
    case when f.name_lc ~ '(pseudo.?planche|planche.?lean)' then 'Movement directly trains forward-lean pressing.' else 'Pressing strength supports pseudo-planche work.' end
  from exercise_features f where f.name_lc ~ '(pseudo.?planche|planche.?lean)'
    or (f.movement_pattern = 'push' and f.category_ids && array['01-push-exercises','02-ring-push-exercises','03-dip-and-bar-push-exercises']::text[])

  union all
  select f.id, 'ninety', 'supporting',
    case when f.name_lc ~ '(90.?degree|ninety.?degree)' then 0.990 else 0.800 end,
    case when f.name_lc ~ '(90.?degree|ninety.?degree)' then 'Exercise is part of the 90-degree push-up family.' else 'Planche-lean pressing is a direct strength prerequisite.' end
  from exercise_features f where f.name_lc ~ '(90.?degree|ninety.?degree)'
    or f.name_lc ~ '(pseudo.?planche push.?up|planche.?lean push.?up)'

  union all
  select f.id, 'hspu', 'supporting',
    case when f.name_lc ~ '(handstand push.?up|hspu)' then 0.990 else 0.850 end,
    case when f.name_lc ~ '(handstand push.?up|hspu)' then 'Exercise is a handstand-press variation.' else 'Pike pressing builds the same vertical-press strength.' end
  from exercise_features f where f.name_lc ~ '(handstand push.?up|hspu|pike push.?up)'

  union all
  select f.id, 'ringdips', 'supporting',
    case when f.name_lc ~ '(ring.*dip|dip.*ring|ring support)' then 0.980 else 0.760 end,
    case when f.name_lc ~ '(ring.*dip|dip.*ring|ring support)' then 'Ring dip or support variation.' else 'Dip-pattern strength supports ring dips.' end
  from exercise_features f where f.name_lc ~ '(ring.*dip|dip.*ring|ring support)'
    or ('03-dip-and-bar-push-exercises' = any(f.category_ids) and f.name_lc ~ '(dip|support)')
    or ('02-ring-push-exercises' = any(f.category_ids) and f.name_lc ~ '(dip|support)')

  union all
  select f.id, 'muscleup', 'supporting',
    case when f.name_lc like '%muscle-up%' and f.name_lc not like '%ring%' then 0.990 else 0.780 end,
    case when f.name_lc like '%muscle-up%' and f.name_lc not like '%ring%' then 'Bar muscle-up or transition movement.' else 'High pulling or transition strength supports the bar muscle-up.' end
  from exercise_features f where (f.name_lc like '%muscle-up%' and f.name_lc not like '%ring%')
    or ('06-muscle-up-exercises' = any(f.category_ids) and f.name_lc not like '%ring%')
    or (f.category_ids && array['04-pull-exercises','05-ring-pull-exercises']::text[] and f.name_lc ~ '(explosive|chest.?to.?bar|high pull|false.?grip|transition)')

  union all
  select f.id, 'ringmuscleup', 'supporting',
    case when f.name_lc ~ '(ring.*muscle-up|ring.*transition|false.?grip.*ring)' then 0.990 else 0.820 end,
    case when f.name_lc ~ '(ring.*muscle-up|ring.*transition|false.?grip.*ring)' then 'Ring-specific transition or false-grip movement.' else 'Ring pulling or support contributes to ring muscle-up preparation.' end
  from exercise_features f where f.name_lc ~ '(ring.*muscle-up|ring.*transition|false.?grip.*ring)'
    or ('06-muscle-up-exercises' = any(f.category_ids) and f.name_lc like '%ring%')
    or (f.category_ids && array['02-ring-push-exercises','05-ring-pull-exercises']::text[] and f.name_lc ~ '(ring.*(dip|support|pull|row)|false.?grip)')

  union all
  select f.id, 'frontlever', 'supporting',
    case when f.name_lc like '%front lever%' then 0.990 else 0.720 end,
    case when f.name_lc like '%front lever%' then 'Exercise is a front-lever progression or variation.' else 'Horizontal pulling or active-hang strength supports front-lever control.' end
  from exercise_features f where f.name_lc like '%front lever%'
    or '08-front-lever-progressions' = any(f.category_ids)
    or (f.category_ids && array['04-pull-exercises','05-ring-pull-exercises']::text[] and f.name_lc ~ '(row|pull-up|pull-up|active hang|scapular)')

  union all
  select f.id, 'backlever', 'supporting',
    case when f.name_lc ~ '(back lever|skin the cat|german hang|hefesto)' then 0.990 else 0.800 end,
    case when f.name_lc ~ '(back lever|skin the cat|german hang|hefesto)' then 'Exercise belongs to the back-lever shoulder-extension family.' else 'Catalogued in back-lever progressions.' end
  from exercise_features f where f.name_lc ~ '(back lever|skin the cat|german hang|hefesto)'
    or '09-back-lever-progressions' = any(f.category_ids)

  union all
  select f.id, 'onearm', 'supporting',
    case when f.name_lc ~ '(one.?arm pull.?up|archer pull.?up|typewriter pull.?up|assisted one.?arm|weighted pull.?up)' then 0.950 else 0.700 end,
    case when f.name_lc ~ '(one.?arm pull.?up|archer pull.?up|typewriter pull.?up|assisted one.?arm|weighted pull.?up)'
      then 'Unilateral or loaded pulling variation directly supports one-arm pull-up capacity.'
      else 'Vertical or horizontal pulling volume contributes supporting strength for one-arm pulling.' end
  from exercise_features f
  where f.name_lc ~ '(one.?arm pull.?up|archer pull.?up|typewriter pull.?up|assisted one.?arm|weighted pull.?up)'
    or ((f.category_ids && array['04-pull-exercises','05-ring-pull-exercises']::text[]) and f.movement_pattern = 'pull')

  union all
  select f.id, 'handstand', 'supporting',
    case when f.name_lc like '%handstand%' then 0.990 else 0.700 end,
    case when f.name_lc like '%handstand%' then 'Exercise is a handstand balance or position variation.' else 'Wrist or overhead preparation supports handstand practice.' end
  from exercise_features f where f.name_lc like '%handstand%'
    or ('17-warm-up-and-mobility' = any(f.category_ids) and f.name_lc ~ '(wrist|shoulder|overhead)')

  union all
  select f.id, 'humanflag', 'supporting',
    case when f.name_lc like '%human flag%' then 0.990 else 0.800 end,
    case when f.name_lc like '%human flag%' then 'Exercise is a human-flag position or variation.' else 'Lateral trunk, pole-grip, or side-hang work supports human-flag control.' end
  from exercise_features f where f.name_lc like '%human flag%'
    or '11-human-flag-progressions' = any(f.category_ids)
    or f.name_lc ~ '(side plank|side hang|vertical pole grip|vertical flag)'

  union all
  select f.id, 'lsit', 'supporting',
    case when f.name_lc ~ '(l.?sit|v.?sit|compression)' then 0.990 else 0.720 end,
    case when f.name_lc ~ '(l.?sit|v.?sit|compression)' then 'Exercise is an L-sit, V-sit, or active-compression variation.' else 'Core or hip-flexion work supports L-sit compression.' end
  from exercise_features f where f.name_lc ~ '(l.?sit|v.?sit|compression)'
    or '12-l-sit-v-sit-and-compression' = any(f.category_ids)
    or f.name_lc ~ '(hanging (knee|leg) raise|lying leg raise|v-up)'

  union all
  select f.id, 'dragonflag', 'supporting',
    case when f.name_lc ~ '(dragon flag|hollow body)' then 0.990 else 0.700 end,
    case when f.name_lc ~ '(dragon flag|hollow body)' then 'Exercise is a dragon-flag or hollow-body progression.' else 'Anterior-core strength supports dragon-flag control.' end
  from exercise_features f where f.name_lc ~ '(dragon flag|hollow body|candlestick)'
    or '13-core-exercises' = any(f.category_ids)

  union all
  select f.id, 'pistol', 'supporting',
    case when f.name_lc ~ '(pistol|shrimp squat)' then 0.990 else 0.700 end,
    case when f.name_lc ~ '(pistol|shrimp squat)' then 'Exercise is a pistol or shrimp-squat variation.' else 'Squat, lunge, or single-leg strength supports pistol-squat capacity.' end
  from exercise_features f where '14-leg-exercises' = any(f.category_ids)
    or f.name_lc ~ '(pistol squat|shrimp squat)'

  union all
  select f.id, f.skill_tag, 'supporting', 0.900,
    'Explicit skill tag on the exercise catalog entry.'
  from exercise_features f join public.skill_catalog s on s.id = f.skill_tag
  where f.skill_tag is not null

  union all
  select f.id, tag.skill_id, 'supporting', 0.920,
    'Explicit skill relationship already assigned to this exercise in the library.'
  from exercise_features f
  cross join lateral unnest(coalesce(f.skill_tags, '{}'::text[])) as tag(skill_id)
  join public.skill_catalog s on s.id = tag.skill_id
), deduped_profiles as (
  select distinct on (exercise_id, skill_id) exercise_id, skill_id, role, confidence, rationale
  from candidate_profiles
  order by exercise_id, skill_id, confidence desc
)
insert into public.exercise_skill_profiles(exercise_id, skill_id, role, confidence, rationale)
select exercise_id, skill_id, role, confidence, rationale from deduped_profiles
on conflict (exercise_id, skill_id) do update set
  role = excluded.role, confidence = excluded.confidence, progression_level = null, rationale = excluded.rationale;

-- A mapped rung has the strongest relationship. This list is intentionally
-- driven by each user's actual ladder mapping, not by a movement-name guess.
insert into public.exercise_skill_profiles(exercise_id, skill_id, role, confidence, rationale)
select distinct step.exercise_id, step.skill_id, 'progression', 1.000,
  'Explicitly mapped to this user skill progression rung.'
from public.user_skill_steps step
where step.exercise_id is not null
on conflict (exercise_id, skill_id) do update set
  role = excluded.role, confidence = excluded.confidence, rationale = excluded.rationale;

-- Add the missing entry-level L-sit position so the first rung has a real
-- exercise identity and can be certified by a harder L-sit variation.
insert into public.exercise_catalog(
  id, name, metric, default_sets, default_reps, default_hold, rest_seconds, notes,
  skill_tag, sort, category, difficulty, equipment, primary_muscles, secondary_muscles,
  movement_pattern, exercise_type, skill_tags, instructions, instruction_steps,
  technique_cues, common_mistakes, safety_notes
)
select 'exc-' || substr(md5(lower('Foot-Supported L-Sit')), 1, 12), 'Foot-Supported L-Sit',
  'hold', 3, null, '10-20', 90, 'Use light foot support while building straight-arm support and compression.',
  'lsit', 1200, 'L-Sit, V-Sit and Compression', 'Beginner', array['Parallel bars or parallettes']::text[],
  array['Shoulders','Core','Hip flexors']::text[], array['Triceps']::text[], 'core', 'isometric', array['lsit']::text[],
  'Hold a tucked or partially extended L-sit with the feet lightly supported.',
  array[
    'Set your hands on stable bars or parallettes at hip width and press your shoulders down.',
    'Lift into a compact tuck while keeping your arms straight and chest tall.',
    'Rest your heels lightly on a box or the floor; use only enough support to keep your hips lifted.',
    'Brace your trunk, breathe steadily, and gradually reduce the foot pressure as the hold improves.'
  ]::text[],
  array['Keep shoulders away from ears.','Press evenly through both hands.','Reduce foot help gradually.']::text[],
  array['Shrugging or bending the elbows.','Pushing heavily through the feet instead of holding the body up.','Letting the hips drop or forcing a painful wrist position.']::text[],
  'Use stable equipment and stop if wrist or shoulder pain occurs.'
where not exists (select 1 from public.exercise_catalog e where lower(trim(e.name)) = lower('Foot-Supported L-Sit'))
on conflict (id) do nothing;

insert into public.exercise_catalog_categories(exercise_id, category_id, sort_index)
select e.id, '12-l-sit-v-sit-and-compression', 1200
from public.exercise_catalog e where lower(trim(e.name)) = lower('Foot-Supported L-Sit')
on conflict (exercise_id, category_id) do update set sort_index = excluded.sort_index;

-- The programme uses this named tuck-to-full drill; normalize its catalog
-- metadata and guide even when it was first created from the plan template.
insert into public.exercise_catalog(
  id, name, metric, default_sets, default_reps, default_hold, rest_seconds, notes,
  skill_tag, sort, category, difficulty, equipment, primary_muscles, secondary_muscles,
  movement_pattern, exercise_type, skill_tags, instructions, instruction_steps,
  technique_cues, common_mistakes, safety_notes
)
select 'exc-' || substr(md5(lower('L-sit (tuck to full)')), 1, 12), 'L-sit (tuck to full)',
  'hold', 3, null, '10-20', 90, 'Progress from a controlled tuck toward the extended L position.',
  'lsit', 1201, 'L-Sit, V-Sit and Compression', 'Intermediate', array['Parallel bars or parallettes']::text[],
  array['Shoulders','Core','Hip flexors']::text[], array['Triceps']::text[], 'core', 'isometric', array['lsit']::text[],
  'Use only the tuck-to-extension range that you can hold without losing shoulder or trunk position.',
  array[
    'Set your hands firmly on stable bars or parallettes and press the shoulders down.',
    'Lift into a compact tuck with elbows straight and ribs controlled.',
    'Extend the knees gradually toward the L-sit position while keeping the hips lifted.',
    'Return to the tuck with control; stop the set when the shoulders shrug or hips drop.'
  ]::text[],
  array['Keep elbows straight.','Push tall through the shoulders.','Extend only as far as you can control.']::text[],
  array['Dropping the hips while extending the legs.','Bending the elbows to hold the body up.','Swinging into the tuck or extension.']::text[],
  'Use stable equipment and stop if wrist or shoulder pain occurs.'
where not exists (select 1 from public.exercise_catalog e where lower(trim(e.name)) = lower('L-sit (tuck to full)'))
on conflict (id) do nothing;

update public.exercise_catalog set
  metric = 'hold', default_sets = 3, default_reps = null, default_hold = '10-20', rest_seconds = 90,
  category = 'L-Sit, V-Sit and Compression', difficulty = 'Intermediate', skill_tag = 'lsit',
  skill_tags = array['lsit']::text[], movement_pattern = 'core', exercise_type = 'isometric',
  instructions = 'Use only the tuck-to-extension range that you can hold without losing shoulder or trunk position.',
  instruction_steps = array[
    'Set your hands firmly on stable bars or parallettes and press the shoulders down.',
    'Lift into a compact tuck with elbows straight and ribs controlled.',
    'Extend the knees gradually toward the L-sit position while keeping the hips lifted.',
    'Return to the tuck with control; stop the set when the shoulders shrug or hips drop.'
  ]::text[],
  technique_cues = array['Keep elbows straight.','Push tall through the shoulders.','Extend only as far as you can control.']::text[],
  common_mistakes = array['Dropping the hips while extending the legs.','Bending the elbows to hold the body up.','Swinging into the tuck or extension.']::text[],
  safety_notes = 'Use stable equipment and stop if wrist or shoulder pain occurs.'
where lower(trim(name)) = lower('L-sit (tuck to full)');

insert into public.exercise_catalog_categories(exercise_id, category_id, sort_index)
select e.id, '12-l-sit-v-sit-and-compression', 1201
from public.exercise_catalog e where lower(trim(e.name)) = lower('L-sit (tuck to full)')
on conflict (exercise_id, category_id) do update set sort_index = excluded.sort_index;

-- Repair the dragon-flag family and fill its missing progression identities.
insert into public.exercise_catalog(
  id, name, metric, default_sets, default_reps, default_hold, rest_seconds, notes,
  skill_tag, sort, category, difficulty, equipment, primary_muscles, secondary_muscles,
  movement_pattern, exercise_type, skill_tags, instructions, instruction_steps,
  technique_cues, common_mistakes, safety_notes
)
select 'exc-' || substr(md5(lower(v.name)), 1, 12), v.name, 'hold', 3, null, '5-10', 120,
  'Use a controlled lever length that keeps the trunk rigid.', 'dragonflag', v.sort,
  'Core Exercises', v.difficulty, array['Bench or stable anchor']::text[],
  array['Core','Lats','Shoulders']::text[], array['Glutes']::text[], 'core', 'isometric', array['dragonflag']::text[],
  v.instructions, v.instruction_steps, v.technique_cues, v.common_mistakes,
  'Anchor securely, use a range you can control, and stop if the lower back or shoulders hurt.'
from (values
  ('Straddle Dragon Flag', 1281, 'Advanced', 'Hold the straddle lever with the pelvis tucked and trunk rigid.',
    array['Brace on a secure bench or anchor and establish a stable shoulder position.','Lift into a straddle lever with both legs extended apart.','Keep ribs down and hips aligned; shorten the lever if the low back arches.','Breathe behind the brace and exit with control.']::text[],
    array['Keep the hips level.','Use a controlled straddle width.','Shorten the lever before form breaks.']::text[],
    array['Arching the lower back.','Using momentum to enter or exit.','Opening the straddle wider than trunk control allows.']::text[]),
  ('Single-Leg Dragon Flag', 1282, 'Advanced', 'Extend one leg while keeping the other tucked to reduce the full-lever demand.',
    array['Secure the upper-body anchor and brace before lifting.','Keep one knee tucked while extending the other leg.','Maintain a straight trunk line and switch sides only if both sides stay controlled.','Lower or hold only through the range you can own.']::text[],
    array['Keep the tucked knee close.','Keep hips level as the leg extends.','Use the same range on both sides.']::text[],
    array['Letting the extended leg pull the hips into an arch.','Twisting to one side.','Forcing the straight leg lower than control allows.']::text[])
) as v(name, sort, difficulty, instructions, instruction_steps, technique_cues, common_mistakes)
where not exists (select 1 from public.exercise_catalog e where lower(trim(e.name)) = lower(v.name))
on conflict (id) do nothing;

insert into public.exercise_catalog_categories(exercise_id, category_id, sort_index)
select e.id, '13-core-exercises', e.sort - 1200
from public.exercise_catalog e
where lower(trim(e.name)) in ('straddle dragon flag','single-leg dragon flag')
on conflict (exercise_id, category_id) do update set sort_index = excluded.sort_index;

-- These aliases bind ladder labels to canonical exercise IDs once. Workout
-- matching after that uses the directed progression graph, not fuzzy name
-- similarity. The transition drill sits above tuck L-sit and below one-leg.
insert into public.skill_step_exercise_aliases(skill_id, step_index, exercise_name) values
  ('lsit', 0, 'Foot-Supported L-Sit'),
  ('lsit', 1, 'L-sit (tuck to full)'),
  ('dragonflag', 0, 'Hollow Body Hold'),
  ('dragonflag', 1, 'Tuck Dragon Flag Negative'),
  ('dragonflag', 1, 'Negative Dragon Flag'),
  ('dragonflag', 1, 'Dragon Flag Negatives'),
  ('dragonflag', 2, 'Tuck Dragon Flag'),
  ('dragonflag', 3, 'Straddle Dragon Flag'),
  ('dragonflag', 4, 'Single-Leg Dragon Flag'),
  ('dragonflag', 5, 'Full Dragon Flag')
on conflict do nothing;

update public.user_skill_steps step set exercise_id = public.resolve_skill_step_exercise(step.skill_id, step.step_index, step.label)
where step.exercise_id is null;
update public.user_skill_steps step set exercise_id = exercise.id
from public.exercise_catalog exercise
where step.skill_id = 'lsit' and step.step_index = 0
  and lower(trim(step.label)) in ('foot-supported l-sit','foot supported l-sit')
  and lower(trim(exercise.name)) = 'foot-supported l-sit';
update public.user_skill_steps step set exercise_id = exercise.id
from public.exercise_catalog exercise
where step.skill_id = 'lsit' and step.step_index = 1
  and lower(trim(step.label)) = 'tuck l-sit'
  and lower(trim(exercise.name)) = 'tuck l-sit';

-- Include new catalog nodes and any newly resolved user ladder nodes in the
-- profile index before rebuilding the API-facing relationship tables.
insert into public.exercise_skill_profiles(exercise_id, skill_id, role, confidence, rationale)
select e.id, 'lsit', 'supporting', 1.000, 'L-sit family movement; progression level is established by directed links.'
from public.exercise_catalog e where lower(trim(e.name)) in ('foot-supported l-sit','l-sit (tuck to full)')
on conflict (exercise_id, skill_id) do update set role = excluded.role, confidence = excluded.confidence, rationale = excluded.rationale;
insert into public.exercise_skill_profiles(exercise_id, skill_id, role, confidence, rationale)
select e.id, 'dragonflag', 'supporting', 1.000, 'Dragon-flag progression family movement.'
from public.exercise_catalog e where lower(trim(e.name)) in ('straddle dragon flag','single-leg dragon flag')
on conflict (exercise_id, skill_id) do update set role = excluded.role, confidence = excluded.confidence, rationale = excluded.rationale;
insert into public.exercise_skill_profiles(exercise_id, skill_id, role, confidence, rationale)
select distinct step.exercise_id, step.skill_id, 'progression', 1.000,
  'Explicitly mapped to this user skill progression rung.'
from public.user_skill_steps step where step.exercise_id is not null
on conflict (exercise_id, skill_id) do update set role = excluded.role, confidence = excluded.confidence, rationale = excluded.rationale;

-- The library API and workout synchronizer consume these normalized links.
delete from public.exercise_catalog_skills;
insert into public.exercise_catalog_skills(exercise_id, skill_id, relationship_type)
select exercise_id, skill_id,
  case when role = 'prerequisite' then 'prerequisite' else 'supporting' end
from public.exercise_skill_profiles
on conflict (exercise_id, skill_id, relationship_type) do nothing;

update public.exercise_catalog e set
  skill_tags = coalesce((select array_agg(profile.skill_id order by profile.confidence desc, profile.skill_id)
    from public.exercise_skill_profiles profile where profile.exercise_id = e.id), '{}'::text[]),
  skill_tag = (select profile.skill_id from public.exercise_skill_profiles profile
    where profile.exercise_id = e.id order by (profile.role = 'progression') desc, profile.confidence desc, profile.skill_id limit 1);

-- Remove the reversed dragon-flag edge from the earlier seed, then persist the
-- easier-to-harder chain used to credit all lower rungs from a harder hold.
delete from public.exercise_relationships easier_wrong
using public.exercise_catalog source, public.exercise_catalog target
where easier_wrong.source_exercise_id = source.id and easier_wrong.target_exercise_id = target.id
  and easier_wrong.relationship_type = 'progression'
  and lower(trim(source.name)) = 'tuck dragon flag'
  and lower(trim(target.name)) = 'negative dragon flag';

with progression(source_name, target_name, note) as (values
  ('Foot-Supported L-Sit','Tuck L-Sit','Reduce foot support, then hold the tuck with straight arms.'),
  ('Tuck L-Sit','L-sit (tuck to full)','Progress from a compact tuck toward the extended L position.'),
  ('Tuck L-Sit','One-Leg L-Sit','Extend one leg while keeping the shoulders depressed.'),
  ('One-Leg L-Sit','Full L-Sit','Extend both legs while maintaining compression.'),
  ('Full L-Sit','L-Sit to V-Sit Raise','Increase active compression and leg height.'),
  ('L-Sit to V-Sit Raise','V-Sit','Raise the legs above hip height with control.'),
  ('Hollow Body Hold','Negative Dragon Flag','Transfer hollow-body control to a short controlled eccentric.'),
  ('Negative Dragon Flag','Tuck Dragon Flag','Build the tucked dragon-flag movement after controlling the descent.'),
  ('Tuck Dragon Flag','Straddle Dragon Flag','Lengthen the lever while the legs stay separated.'),
  ('Straddle Dragon Flag','Single-Leg Dragon Flag','Increase unilateral lever demand while keeping the trunk rigid.'),
  ('Single-Leg Dragon Flag','Full Dragon Flag','Close the legs only after the longer lever is controlled.')
)
insert into public.exercise_relationships(id, source_exercise_id, target_exercise_id, relationship_type, notes)
select 'rel-' || substr(md5('progression|' || lower(p.source_name) || '|' || lower(p.target_name)), 1, 12),
  source.id, target.id, 'progression', p.note
from progression p
join public.exercise_catalog source on lower(trim(source.name)) = lower(trim(p.source_name))
join public.exercise_catalog target on lower(trim(target.name)) = lower(trim(p.target_name))
where source.id <> target.id
on conflict (source_exercise_id, target_exercise_id, relationship_type) do update set notes = excluded.notes;

-- Rebuild the progression roles after adding the corrected L-sit and
-- dragon-flag edges in this migration.
with recursive harder_edges(easier_id, harder_id) as (
  select relation.source_exercise_id, relation.target_exercise_id
  from public.exercise_relationships relation
  where relation.relationship_type in ('progression','harder_variation','prerequisite')
  union
  select relation.target_exercise_id, relation.source_exercise_id
  from public.exercise_relationships relation
  where relation.relationship_type in ('easier_variation','regression')
), rung_reach(skill_id, exercise_id) as (
  select step.skill_id, step.exercise_id
  from public.user_skill_steps step where step.exercise_id is not null
  union
  select reach.skill_id, edge.harder_id
  from rung_reach reach join harder_edges edge on edge.easier_id = reach.exercise_id
)
insert into public.exercise_skill_profiles as current_profile(exercise_id, skill_id, role, confidence, rationale)
select distinct reach.exercise_id, reach.skill_id, 'progression', 0.980,
  'Directed harder-variation path from a mapped rung; meeting its target can satisfy easier rungs.'
from rung_reach reach
join public.exercise_skill_profiles profile on profile.exercise_id = reach.exercise_id and profile.skill_id = reach.skill_id
on conflict (exercise_id, skill_id) do update set
  role = excluded.role, confidence = greatest(current_profile.confidence, excluded.confidence), rationale = excluded.rationale;

-- Give catalog variations a skill-specific progression rank. The rank is
-- deliberately separate for each skill: a push-up can support several skills
-- without becoming a ladder rung for any of them. Only named, biomechanically
-- direct variations receive a rank; broad accessories stay supporting-only.
with ranked_patterns(skill_id, progression_level, priority, name_pattern, rationale) as (values
  ('planche',0.00,1,'(planche lean|wide planche lean)','Straight-arm forward lean is the entry planche loading rung.'),
  ('planche',1.00,2,'(frog stand|crow stand|straight-arm frog)','Balanced frog or crow support precedes the tuck planche.'),
  ('planche',1.50,3,'band-assisted planche','Assistance reduces the full planche lever.'),
  ('planche',2.00,4,'^tuck planche$','Compact tuck planche position.'),
  ('planche',3.00,5,'advanced tuck planche','Longer lever than the compact tuck.'),
  ('planche',3.50,6,'(half-lay planche|one-leg planche)','Partially extended planche lever.'),
  ('planche',4.00,7,'straddle planche','Extended straddle planche lever.'),
  ('planche',5.00,8,'full planche( hold)?$','Straight body planche hold.'),
  ('planche',2.50,9,'^tuck planche push.?up$','Dynamic pressing with a compact planche lever.'),
  ('planche',3.50,10,'advanced tuck planche push.?up','Dynamic pressing with the advanced tuck lever.'),
  ('planche',4.50,11,'straddle planche push.?up','Dynamic pressing with a straddle lever.'),
  ('planche',6.00,12,'full planche push.?up','Full-lever planche pressing.'),
  ('planche',3.00,13,'planche raise','Dynamic planche strength through a controlled range.'),
  ('planche',5.50,14,'(maltese|victorian)','Straight-arm skills with demands beyond a full planche.'),
  ('planche',6.00,15,'planche 360|planche to maltese lean|tuck maltese|maltese progression','Advanced planche or maltese variation.'),
  ('planche',6.50,16,'full maltese|full victorian','Straight-arm lever beyond full planche.'),

  ('pseudoplanche',0.00,1,'(protracted plank|planche lean)','Entry straight-arm protraction and forward-lean control.'),
  ('pseudoplanche',1.00,2,'pseudo.?planche hold','Static pseudo-planche lean hold.'),
  ('pseudoplanche',2.00,3,'^pseudo.?planche push.?up$','Partial-lean pseudo-planche push-up.'),
  ('pseudoplanche',3.00,4,'deep pseudo.?planche push.?up','Increased pseudo-planche push-up range.'),
  ('pseudoplanche',4.00,5,'feet.?elevated pseudo.?planche','Elevated feet increase forward-lean load.'),
  ('pseudoplanche',5.00,6,'full.?lean pseudo.?planche','Full-lean pseudo-planche push-up.'),

  ('ninety',0.00,1,'^pseudo.?planche push.?up$','Base bent-arm planche-lean strength.'),
  ('ninety',1.00,2,'deep pseudo.?planche push.?up','Greater depth in the bent-arm lean.'),
  ('ninety',2.00,3,'planche.?lean push.?up','Greater forward lean through the push-up.'),
  ('ninety',3.00,4,'tuck 90.?degree','Compact 90-degree bent-arm position.'),
  ('ninety',4.00,5,'straddle 90.?degree','Straddle lever in the 90-degree push-up.'),
  ('ninety',5.00,6,'full 90.?degree','Full 90-degree push-up variation.'),

  ('hspu',0.00,1,'^pike push.?up$','Pike push-up is the entry vertical pressing variation.'),
  ('hspu',1.00,2,'feet.?elevated pike push.?up','Elevated pike increases shoulder loading.'),
  ('hspu',2.00,3,'(wall hspu negative|handstand push.?up negative)','Controlled eccentric toward a wall handstand push-up.'),
  ('hspu',3.00,4,'(wall hspu|wall.?assisted handstand push.?up|chest.?to.?wall handstand push.?up|back.?to.?wall handstand push.?up)','Full-range wall-assisted vertical press.'),
  ('hspu',4.00,5,'deficit.*(hspu|handstand push.?up)','Increased range deficit wall press.'),
  ('hspu',5.00,6,'freestanding handstand push.?up','Unsupported handstand push-up.'),

  ('ringdips',0.00,1,'parallel.?bar dip|parallel bar dips','Stable dip foundation.'),
  ('ringdips',1.00,2,'ring support hold','Static support on unstable rings.'),
  ('ringdips',2.00,3,'(ring.*turn.?out support|rto support)','Externally rotated ring support.'),
  ('ringdips',3.00,4,'(ring dip negative|negative ring dip)','Controlled eccentric ring dip.'),
  ('ringdips',4.00,5,'^ring dips?$|^ring dip$','Full repetition on rings.'),
  ('ringdips',5.00,6,'(ring rto dip|ring dips turned out|turned.?out ring dip)','Ring dip with external rotation.'),
  ('ringdips',6.00,7,'weighted ring dip','Ring dip with added external load.'),

  ('muscleup',0.00,1,'explosive pull.?up','Explosive vertical pull foundation.'),
  ('muscleup',1.00,2,'chest.?to.?bar pull.?up','High strict pull before the turnover.'),
  ('muscleup',2.00,3,'(false.?grip hang.*pull|false.?grip pull.?up)','False-grip pull strength.'),
  ('muscleup',3.00,4,'(transition negative|negative muscle.?up)','Controlled transition eccentric.'),
  ('muscleup',4.00,5,'(low.?bar.*muscle.?up|jumping muscle.?up|assisted muscle.?up transition)','Assisted turnover practice.'),
  ('muscleup',5.00,6,'^bar muscle.?up$','Full bar muscle-up.'),
  ('muscleup',6.00,7,'strict bar muscle.?up','Strict bar muscle-up without momentum.'),

  ('ringmuscleup',0.00,1,'(ring support hold|ring turn.?out support)','Stable top support on rings.'),
  ('ringmuscleup',1.00,2,'false.?grip ring row','Horizontal false-grip pulling.'),
  ('ringmuscleup',2.00,3,'false.?grip ring pull.?up','Vertical false-grip pulling.'),
  ('ringmuscleup',3.00,4,'^ring dips?$|^ring dip$','Ring dip strength for the turnover finish.'),
  ('ringmuscleup',4.00,5,'(ring transition negative|negative ring muscle.?up)','Controlled ring-transition eccentric.'),
  ('ringmuscleup',5.00,6,'(banded|jumping|assisted).*ring muscle.?up|low.?ring muscle.?up|^ring muscle.?up$','Assisted or controlled ring transition.'),
  ('ringmuscleup',6.00,7,'^strict ring muscle.?up$','Full strict ring muscle-up.'),

  ('frontlever',0.00,1,'tuck front lever','Compact front-lever hold.'),
  ('frontlever',1.00,2,'advanced tuck front lever','Longer front-lever tuck.'),
  ('frontlever',2.00,3,'one.?leg front lever','Single extended leg.'),
  ('frontlever',3.00,4,'straddle front lever','Straddle front-lever position.'),
  ('frontlever',4.00,5,'half.?lay front lever','Nearly straight front-lever body line.'),
  ('frontlever',5.00,6,'full front lever','Full front-lever position.'),
  ('frontlever',6.00,7,'one.?arm.*front lever','Unilateral front-lever variation.'),

  ('backlever',0.00,1,'(skin the cat|german hang preparation)','Shoulder-extension entry and controlled inversion.'),
  ('backlever',1.00,2,'german hang','Supported German-hang position.'),
  ('backlever',2.00,3,'tuck back lever','Compact back-lever position.'),
  ('backlever',3.00,4,'advanced tuck back lever','Longer back-lever tuck.'),
  ('backlever',4.00,5,'(half.?lay|one.?leg) back lever','Partially extended back-lever position.'),
  ('backlever',5.00,6,'straddle back lever','Straddle back-lever position.'),
  ('backlever',6.00,7,'full back lever','Full back-lever position.'),
  ('backlever',7.00,8,'one.?arm.*back lever','Unilateral back-lever variation.'),

  ('onearm',0.00,1,'weighted pull.?up','Weighted strict pulling base.'),
  ('onearm',1.00,2,'archer pull.?up','Asymmetric assisted pulling.'),
  ('onearm',2.00,3,'typewriter pull.?up','Side-to-side unilateral pull.'),
  ('onearm',3.00,4,'(assisted one.?arm pull.?up|one.?arm pull.?up.*(band|assisted))','Assisted one-arm pulling.'),
  ('onearm',4.00,5,'one.?arm pull.?up negative','Unilateral eccentric pull.'),
  ('onearm',5.00,6,'^one.?arm pull.?up$','Full one-arm pull-up.'),

  ('handstand',0.00,1,'(wrist prep.*wall plank|wall plank|wrist warm.?up)','Wrist and shoulder preparation with a wall support base.'),
  ('handstand',1.00,2,'(wall handstand|chest.?to.?wall handstand|back.?to.?wall handstand)','Wall-supported inverted line.'),
  ('handstand',2.00,3,'(handstand kick.?up|kick.?up to wall)','Controlled entry to the wall.'),
  ('handstand',3.00,4,'(heel.?pull|toe.?pull|wall shoulder tap)','Brief balance away from wall support.'),
  ('handstand',4.00,5,'(freestanding handstand|freestanding balance)','Unsupported handstand balance.'),
  ('handstand',5.00,6,'(handstand walking|handstand walk|handstand turns)','Dynamic freestanding handstand control.'),

  ('humanflag',0.00,1,'(support press hold|side hang|vertical pole grip)','Grip and support foundation for the flag.'),
  ('humanflag',1.00,2,'vertical flag','Vertical body-line flag position.'),
  ('humanflag',2.00,3,'chamber hold','Compact chambered flag position.'),
  ('humanflag',3.00,4,'tuck human flag','Tucked horizontal flag.'),
  ('humanflag',3.50,5,'one.?leg human flag','Partially extended human flag.'),
  ('humanflag',4.00,6,'straddle human flag','Straddle human flag.'),
  ('humanflag',5.00,7,'full human flag','Full human flag position.'),
  ('humanflag',5.50,8,'(human flag negative|human flag pull)','Dynamic flag strength beyond static support.'),

  ('lsit',0.00,1,'(foot.?supported l.?sit|parallel bar support hold)','Supported straight-arm compression base.'),
  ('lsit',1.00,2,'tuck l.?sit','Tucked L-sit.'),
  ('lsit',1.50,3,'l.?sit \(tuck to full\)','Transition from tuck toward the extended L position.'),
  ('lsit',2.00,4,'one.?leg l.?sit','One-leg extension.'),
  ('lsit',3.00,5,'(full l.?sit|floor l.?sit|parallel bar l.?sit|l.?sit on parallettes|ring l.?sit)( hold)?$','Full L-sit position.'),
  ('lsit',3.50,6,'advanced l.?sit','Advanced compression beyond the full L-sit.'),
  ('lsit',4.00,7,'(l.?sit to v.?sit raise|l.?sit pull.?up)','Dynamic compression and pulling from L-sit.'),
  ('lsit',5.00,8,'v.?sit','V-sit position.'),
  ('lsit',5.50,9,'manna progression','Advanced straight-arm compression balance.'),

  ('dragonflag',0.00,1,'(hollow body hold|hollow body rock)','Hollow-body trunk control.'),
  ('dragonflag',1.00,2,'(negative dragon flag|tuck dragon flag negative)','Controlled dragon-flag eccentric.'),
  ('dragonflag',2.00,3,'^tuck dragon flag$','Tucked dragon-flag hold or repetition.'),
  ('dragonflag',3.00,4,'straddle dragon flag','Straddle lever variation.'),
  ('dragonflag',4.00,5,'single.?leg dragon flag','One-leg extended lever.'),
  ('dragonflag',5.00,6,'^(full )?dragon flag$|^full dragon flag$','Full dragon-flag variation.'),

  ('pistol',0.00,1,'(^box pistol squat$|^assisted pistol squat$|box squat.*assisted)','Assisted single-leg squat entry.'),
  ('pistol',1.00,2,'deep squat hold','Deep squat mobility and strength foundation.'),
  ('pistol',2.00,3,'elevated pistol','Assisted pistol range.'),
  ('pistol',3.00,4,'rolling pistol','Controlled floor transition toward a pistol.'),
  ('pistol',4.00,5,'(band|trx).*(assisted )?pistol|assisted pistol.*(band|trx)','Band or suspension-assisted pistol.'),
  ('pistol',4.50,6,'negative pistol squat','Controlled single-leg eccentric toward a full pistol.'),
  ('pistol',5.00,7,'^pistol squat$','Full pistol squat.')
), matched_ranks as (
  select distinct on (exercise.id, ranked.skill_id)
    exercise.id as exercise_id, ranked.skill_id, ranked.progression_level, ranked.rationale
  from public.exercise_catalog exercise
  join ranked_patterns ranked on lower(exercise.name) ~ ranked.name_pattern
  order by exercise.id, ranked.skill_id, ranked.priority
)
insert into public.exercise_skill_profiles as current_profile
  (exercise_id, skill_id, role, confidence, progression_level, rationale)
select exercise_id, skill_id, 'progression', 0.990, progression_level, rationale
from matched_ranks
on conflict (exercise_id, skill_id) do update set
  role = excluded.role,
  confidence = greatest(current_profile.confidence, excluded.confidence),
  progression_level = excluded.progression_level,
  rationale = excluded.rationale;

-- Publish newly propagated progression reasons to exercise detail pages.
insert into public.exercise_catalog_skills(exercise_id, skill_id, relationship_type)
select profile.exercise_id, profile.skill_id, 'supporting'
from public.exercise_skill_profiles profile
on conflict (exercise_id, skill_id, relationship_type) do nothing;

update public.exercise_catalog exercise set
  skill_tags = coalesce((
    select array_agg(profile.skill_id order by (profile.role = 'progression') desc, profile.confidence desc, profile.skill_id)
    from public.exercise_skill_profiles profile where profile.exercise_id = exercise.id
  ), '{}'::text[]),
  skill_tag = (
    select profile.skill_id from public.exercise_skill_profiles profile
    where profile.exercise_id = exercise.id
    order by (profile.role = 'progression') desc, profile.confidence desc, profile.skill_id
    limit 1
  );

-- Rebuild previously synced workout history in small application batches.
-- Normalize any gaps from earlier versions where a later completed rung did
-- not also mark the easier preceding rungs complete.
with completion_frontier as (
  select user_id, skill_id, max(step_index) filter (where completed) as highest_completed
  from public.user_skill_steps
  group by user_id, skill_id
)
update public.user_skill_steps step
set completed = true, completed_at = coalesce(step.completed_at, now())
from completion_frontier frontier
where step.user_id = frontier.user_id and step.skill_id = frontier.skill_id
  and frontier.highest_completed is not null and step.step_index <= frontier.highest_completed
  and not step.completed;

with skill_progress as (
  select user_id, skill_id, count(*)::integer as total,
    count(*) filter (where completed)::integer as completed_count,
    coalesce(min(step_index) filter (where not completed), count(*)::integer) as next_step
  from public.user_skill_steps
  group by user_id, skill_id
)
update public.user_skills skill set
  cur_step = progress.next_step,
  pct = case when progress.total = 0 then 0 else round(progress.completed_count * 100.0 / progress.total)::integer end
from skill_progress progress
where skill.user_id = progress.user_id and skill.skill_id = progress.skill_id;

update public.workout_logs set skill_synced_at = null where skill_synced_at is not null;

do $$
declare catalog_count integer; profiled_count integer; pair_count integer; ranked_count integer;
begin
  select count(*) into catalog_count from public.exercise_catalog;
  select count(distinct exercise_id) into profiled_count from public.exercise_skill_profiles;
  select count(*) into pair_count from public.exercise_skill_profiles;
  select count(*) into ranked_count from public.exercise_skill_profiles where progression_level is not null;
  raise notice 'Skill relationships applied to % of % catalog exercises, with % ranked progression variations across % exercise-skill pairs.', profiled_count, catalog_count, ranked_count, pair_count;
end $$;

-- 27_exercise_visual_media.sql
alter table public.exercise_catalog
  add column if not exists gif_url text,
  add column if not exists video_poster_url text,
  add column if not exists media_source_url text,
  add column if not exists media_license text;

alter table public.user_plan_exercises
  add column if not exists gif_url text,
  add column if not exists video_url text,
  add column if not exists video_poster_url text;

grant select, update on public.exercise_catalog to service_role;


-- 28_user_exercise_media.sql
-- Personal exercise-media overrides. Uploaded demonstrations are reused by
-- this user anywhere the shared exercise catalog is rendered.
create table if not exists public.user_exercise_media (
  user_id uuid not null references auth.users(id) on delete cascade,
  exercise_id text not null references public.exercise_catalog(id) on delete cascade,
  image_url text,
  image_path text,
  gif_url text,
  gif_path text,
  video_url text,
  video_path text,
  updated_at timestamptz not null default now(),
  primary key (user_id, exercise_id),
  constraint user_exercise_media_has_media check (
    image_url is not null or gif_url is not null or video_url is not null
  )
);

alter table public.user_exercise_media enable row level security;
drop policy if exists "users manage own exercise media" on public.user_exercise_media;
create policy "users manage own exercise media" on public.user_exercise_media
  for all to authenticated
  using (user_id = auth.uid())
  with check (user_id = auth.uid());
grant select, insert, update, delete on public.user_exercise_media to authenticated;

create index if not exists user_exercise_media_exercise_idx
  on public.user_exercise_media (exercise_id);

-- Reuse the existing public exercise-images bucket for user-owned media.
-- The existing bucket policies scope writes to the user's first path segment.
update storage.buckets
set file_size_limit = 41943040,
    allowed_mime_types = array['image/jpeg','image/png','image/webp','image/gif','video/mp4','video/webm']
where id = 'exercise-images';

-- 29_exercise_media_gallery.sql
-- Multiple personal visual references per exercise for the detail gallery.
alter table public.user_exercise_media
  add column if not exists media_items jsonb not null default '[]'::jsonb;

-- Preserve uploads made before the gallery was introduced.
update public.user_exercise_media as stored
set media_items = coalesce((
  select jsonb_agg(jsonb_build_object(
    'id', gen_random_uuid()::text,
    'kind', item.kind,
    'url', item.url,
    'path', item.path,
    'created_at', stored.updated_at
  ) order by item.kind)
  from (values
    ('image', stored.image_url, stored.image_path),
    ('gif', stored.gif_url, stored.gif_path),
    ('video', stored.video_url, stored.video_path)
  ) as item(kind, url, path)
  where item.url is not null
), '[]'::jsonb)
where stored.media_items = '[]'::jsonb
  and (stored.image_url is not null or stored.gif_url is not null or stored.video_url is not null);
