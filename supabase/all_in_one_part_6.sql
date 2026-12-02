-- Phase 6/12: seed 06 template days. Apply after phase 5.

-- ===== seed/06_plan_template.sql =====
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

