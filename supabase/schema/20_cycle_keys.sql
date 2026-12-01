-- ============================================================================
-- 20_cycle_keys.sql — allow arbitrary plan-day keys (10-day rotating cycle)
-- The original schema pinned day keys to the 7 weekday names via CHECK
-- constraints. The plan is now a rotating cycle (`day-01`..`day-N`), so these
-- checks are dropped. Keys stay plain text (still PK / FK constrained).
-- Run AFTER the tables exist (02/06/07/08/14). Idempotent.
-- Depends on: 06, 07, 08, 14
-- ============================================================================

alter table public.plan_template_days    drop constraint if exists plan_template_days_key_check;
alter table public.user_plan_days         drop constraint if exists user_plan_days_key_check;
alter table public.workout_logs           drop constraint if exists workout_logs_day_key_check;
alter table public.active_sessions        drop constraint if exists active_sessions_day_key_check;
alter table public.user_programme_days    drop constraint if exists user_programme_days_day_key_check;
