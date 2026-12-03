# Supabase backend — Calisthenics Athlete OS

A **normalized** database (one table per thing) + a **backend API layer**
(Next.js Route Handlers). The old single-JSONB-blob model (`athlete_state`) is
replaced: catalog/reference data lives in DB tables (nothing static in the app
bundle), and every per-user slice is its own table, RLS-scoped to the owner.

## Folder layout

```
supabase/
  schema/      DDL — one file per domain (run in numeric order)
  seed/        catalog data (the old src/data/*.ts, as rows)
  run_all.sql  applies schema/* then seed/* in order (psql only)
  all_in_one.sql combined SQL for the Supabase dashboard SQL editor
  all_in_one_part_1.sql … part_12.sql same bundle split for SQL Editor timeouts
  README.md    this file
  schema.sql   DEPRECATED legacy single-blob schema (kept for reference)
```

## How to apply

**Option A — psql (local or Supabase connection string):**
```bash
psql "$SUPABASE_DB_URL" -f supabase/run_all.sql
```

**Option B — Supabase dashboard SQL editor** (no `\i` support): run
`all_in_one.sql`. If the editor times out on the full bundle, run
`all_in_one_part_1.sql` through `all_in_one_part_12.sql` as separate queries in
that order. The first phases are deliberately small to isolate any slow SQL;
the parts contain the same schema and seeds as the full bundle.

Everything is idempotent (`create … if not exists`, `drop policy if exists`,
seed `on conflict do update`), so re-running is safe.

The exercise library import in `seed/08_exercise_library.sql` contains every
source category placement. The supplied file has 378 category rows and 369
distinct names; repeated names are stored once and linked to all listed
categories. Progression edges are directional (easier to harder) and protected
by a database trigger against cycles. Exercise-to-skill links point to the
existing `skill_catalog`. Each imported entry also receives a numbered,
variation-aware form guide and common mistakes to avoid.

Seed `09_exercise_skill_intelligence.sql` profiles the full catalog into
skill-specific progression or supporting roles. Only direct variations get a
rank within a skill; accessories contribute usage and history without
completing ladder steps. Workout sync uses both directed exercise links and
skill-specific ranks, then checks the saved set target before it advances a
rung. The seed also repairs the L-sit and dragon-flag chains and queues old
workouts for safe batched reconciliation.

To add exercise media with exact title matches, configure
`SUPABASE_SERVICE_ROLE_KEY` locally and run
`npm run import:exercise-media -- --apply`. The importer checks free-exercise-db,
RepDB, and wger, preserves existing images and videos, skips ambiguous or
unmatched names, records source/license metadata, and writes references to the
shared exercise catalog. It never matches by movement category alone. RepDB
requires an in-app attribution link, which appears in the app footer.

## Schema files (`schema/`)

| File | Domain |
|------|--------|
| `00_extensions.sql` | pgcrypto + shared helpers (`touch_updated_at`, `new_id`) |
| `01_auth_profiles.sql` | login/identity: `profiles`, `user_settings`, `athlete_profile`, signup trigger |
| `02_catalog_exercises.sql` | **catalog**: `exercise_catalog`, `equipment_catalog`, `objective_catalog` |
| `03_catalog_skills.sql` | **catalog**: `skill_catalog` + `skill_catalog_steps` (progressions) |
| `04_catalog_nutrition.sql` | **catalog**: `food_catalog` |
| `05_catalog_metrics.sql` | **catalog**: `metric_category`, `metric_catalog` |
| `06_catalog_programme.sql` | **catalog**: `programme_template`, `plan_template_days/_exercises`, `milestone_catalog` |
| `07_training_plan.sql` | per-user editable split: `user_plan_days`, `user_plan_exercises` |
| `08_sessions.sql` | sessions: `workout_logs`, `logged_exercises`, `logged_sets` (reps/weight/hold/RPE), `active_sessions` (+children), `day_completions` |
| `09_skills.sql` | per-user `user_skills`, `user_skill_steps`, `skill_history` |
| `10_metrics.sql` | `user_metric_defs`, `metric_entries` |
| `11_nutrition.sql` | `nutrition_targets`, `user_foods`, `meals`, `water_entries` |
| `12_cardio.sql` | `runs`, `skips` |
| `13_recovery.sql` | `recovery_entries` (per day), `recovery_mobility` |
| `14_programme.sql` | `user_programme_progress`, `user_programme_days` |
| `15_roadmap.sql` | `user_milestones` |
| `16_academy.sql` | `academy_plan`, `academy_equipment`, `academy_levels`, `academy_milestones` |
| `17_provisioning.sql` | `seed_user_defaults(uid)` — clones catalogs → a new user's rows at onboarding |
| `18_plan_sections.sql` | named plan sections and exercise image storage |
| `20_cycle_keys.sql` | rotating plan cycle key constraints and conversions |
| `21_admin_usage.sql` | admin usage aggregates and authorization helpers |
| `22_delete_account.sql` | account deletion RPC |
| `23_exercise_library.sql` | exercise metadata, category links, skill links and typed exercise relationships |
| `24_session_target_sets.sql` | preserve planned set counts in completed workout logs |
| `25_usage_session_history.sql` | expose every session and logged set in User Usage history |
| `26_intelligent_skill_sync.sql` | connect catalog exercises to skill usage and ladder rungs; create a resumable, batched sync for existing sessions |
| `27_exercise_visual_media.sql` | GIF and video poster references for catalog exercises and workout plan snapshots |
| `19_grants.sql` | role grants for every table and function; apply after all schema files |

Schema 26 does not scan the full workout history inside the migration. After it
is applied, opening the dashboard or Skills page reconciles the signed-in
user's older sessions in batches of ten until the backlog is clear.

Seed `07_plan_sections.sql` fills named sections in the weekly template;
`08_exercise_library.sql` imports and verifies the supplied exercise library.

**Catalog vs per-user:** catalog tables are global and read-only to users
(`select … to authenticated using (true)`; writes via SQL editor / service
role). Per-user tables carry `user_id` and a single `for all … auth.uid() =
user_id` policy. Child tables denormalize `user_id` so RLS stays a simple
equality (no subqueries).

## Backend API (`app/api/**`)

All endpoints resolve the signed-in user via the cookie-bound server client and
enforce RLS. Shared helpers: `src/lib/api/http.ts`. Browser client:
`src/lib/api/client.ts` (`import { api } from '@/lib/api/client'`).

| Endpoint | Methods |
|----------|---------|
| `/api/catalog` | GET — all reference data, including the exercise library and relationships |
| `/api/bootstrap` | GET — assemble full user state · POST — provision new user |
| `/api/profile` | GET · PUT (profile + settings) |
| `/api/plan` | GET · PUT (replace weekly split) |
| `/api/sessions` | GET · POST (save finished log) · DELETE |
| `/api/sessions/active` | GET · PUT · DELETE |
| `/api/day-completions` | GET · POST (toggle) · PUT (set a day) |
| `/api/skills` | GET · PUT |
| `/api/metrics` | GET · POST (entry) · DELETE |
| `/api/nutrition` | GET · PUT (targets/water) · POST (food/meal) · DELETE |
| `/api/cardio` | GET · POST (run/skip) · DELETE |
| `/api/recovery` | GET · PUT |
| `/api/programme` | GET · PUT |
| `/api/roadmap` | GET · PUT |
| `/api/academy` | GET · PUT |

## New-user flow

1. Google login (Supabase Auth). The `on_auth_user_created` trigger creates a
   `profiles` + `user_settings` row.
2. On onboarding complete, the app calls `POST /api/bootstrap`, which runs
   `seed_user_defaults(uid)` — cloning the catalogs into the user's own plan,
   skills, programme, milestones, nutrition targets and academy defaults.
3. Thereafter the app reads `GET /api/bootstrap` on load and writes slices
   through the per-domain endpoints.

## Not yet done (next phase)

The **frontend rewire** — pointing `src/store/useStore.ts` + screens at these
endpoints (via `src/lib/api/client.ts`) instead of `src/data/*.ts` and the old
`loadCloudState`/`saveCloudState` JSONB path — is intentionally a separate step.
The backend contract above is stable and typed to the existing
`src/store/types.ts` shapes to make that swap mechanical.

## Personal exercise media

Signed-in users can upload multiple personal photos, GIFs, and short videos for a
catalog exercise from its detail page. The detail media area is swipeable and
horizontally scrollable. The uploads are stored in the existing
`exercise-images` bucket and reused as that user's media override in the
Exercise Library, plan, and workout views. Apply `schema/28_user_exercise_media.sql`
and `schema/29_exercise_media_gallery.sql` in the Supabase SQL Editor before
using uploads (or rerun `all_in_one.sql`; both migrations are included at the
end of part 12).
