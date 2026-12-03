-- ============================================================================
-- run_all.sql — apply the whole schema + seeds in order.
-- Use with psql (local or Supabase connection string):
--   psql "$SUPABASE_DB_URL" -f supabase/run_all.sql
-- The Supabase dashboard SQL editor does NOT support \i — there, open each
-- file below in this order and run it. See supabase/README.md.
-- ============================================================================

\set ON_ERROR_STOP on

-- schema (DDL)
\i supabase/schema/00_extensions.sql
\i supabase/schema/01_auth_profiles.sql
\i supabase/schema/02_catalog_exercises.sql
\i supabase/schema/03_catalog_skills.sql
\i supabase/schema/04_catalog_nutrition.sql
\i supabase/schema/05_catalog_metrics.sql
\i supabase/schema/06_catalog_programme.sql
\i supabase/schema/07_training_plan.sql
\i supabase/schema/08_sessions.sql
\i supabase/schema/09_skills.sql
\i supabase/schema/10_metrics.sql
\i supabase/schema/11_nutrition.sql
\i supabase/schema/12_cardio.sql
\i supabase/schema/13_recovery.sql
\i supabase/schema/14_programme.sql
\i supabase/schema/15_roadmap.sql
\i supabase/schema/16_academy.sql
\i supabase/schema/17_provisioning.sql
\i supabase/schema/18_plan_sections.sql
\i supabase/schema/20_cycle_keys.sql
\i supabase/schema/21_admin_usage.sql
\i supabase/schema/22_delete_account.sql
\i supabase/schema/23_exercise_library.sql
\i supabase/schema/24_session_target_sets.sql
\i supabase/schema/25_usage_session_history.sql
\i supabase/schema/26_intelligent_skill_sync.sql
\i supabase/schema/27_exercise_visual_media.sql
\i supabase/schema/28_user_exercise_media.sql
\i supabase/schema/29_exercise_media_gallery.sql
\i supabase/schema/19_grants.sql

-- seeds (catalog data)
\i supabase/seed/01_equipment_objectives.sql
\i supabase/seed/02_skills.sql
\i supabase/seed/03_foods.sql
\i supabase/seed/04_metrics.sql
\i supabase/seed/05_programme_and_milestones.sql
\i supabase/seed/06_plan_template.sql
\i supabase/seed/07_plan_sections.sql
\i supabase/seed/08_exercise_library.sql
\i supabase/seed/09_exercise_skill_intelligence.sql
