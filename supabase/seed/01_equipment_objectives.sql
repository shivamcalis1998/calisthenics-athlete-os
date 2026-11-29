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
