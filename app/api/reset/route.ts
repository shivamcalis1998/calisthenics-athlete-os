// ============================================================================
// POST /api/reset — wipe ALL of the signed-in user's progress and restore a
//                   clean starting state.
//
// Deletes every per-user data table (workouts, recovery, nutrition, cardio,
// skills, metrics, programme, roadmap, academy, plan…) — but KEEPS the account
// itself (user_settings + athlete_profile, so the user stays signed in and
// keeps their name/baselines) — then re-runs seed_user_defaults() to restore
// fresh catalog defaults (12-week plan, skill ladders at 0%, milestones,
// academy planner, nutrition targets). RLS-scoped: a user can only reset self.
// ============================================================================
import { withUser, json } from '@/lib/api/http'

export const dynamic = 'force-dynamic'

// Every per-user table carries user_id. Ordered leaf → parent, though all FKs
// cascade so order is not strictly required. user_settings + athlete_profile
// are intentionally omitted (kept, then settings reset below).
const USER_TABLES = [
  // sessions / logs
  'logged_sets', 'logged_exercises', 'workout_logs',
  'active_session_sets', 'active_session_exercises', 'active_sessions',
  'day_completions',
  // skills
  'skill_history', 'user_skill_steps', 'user_skills',
  // metrics
  'metric_entries', 'user_metric_defs',
  // nutrition
  'meals', 'water_entries', 'user_foods', 'nutrition_targets',
  // cardio
  'runs', 'skips',
  // recovery
  'recovery_mobility', 'recovery_entries',
  // programme
  'user_programme_days', 'user_programme_progress',
  // roadmap
  'user_milestones',
  // academy
  'academy_milestones', 'academy_levels', 'academy_equipment', 'academy_plan',
  // weekly plan (sections + exercises cascade from days, but delete explicitly)
  'user_plan_exercises', 'user_plan_sections', 'user_plan_days',
] as const

export async function POST() {
  return withUser(async ({ supabase, userId }) => {
    // 1) Delete all per-user data rows.
    for (const table of USER_TABLES) {
      const { error } = await supabase.from(table).delete().eq('user_id', userId)
      if (error) throw new Error(`reset failed on ${table}: ${error.message}`)
    }

    // 2) Reset progress counters on the kept settings row.
    await supabase
      .from('user_settings')
      .update({ current_week: 1, roadmap_sel: 0 })
      .eq('user_id', userId)

    // 2b) Clear baseline figures (they are the user's starting point, so a fresh
    //     start wipes them too; the name/height/weight are kept).
    await supabase
      .from('athlete_profile')
      .update({
        bl_pull_ups: '', bl_dips: '', bl_push_ups: '', bl_total_push_ups: '',
        bl_l_sit_seconds: 0, bl_wall_handstand_seconds: 0, bl_running: '', bl_injuries: '',
      })
      .eq('user_id', userId)

    // 3) Re-seed fresh catalog defaults (plan, skills@0, programme rows,
    //    milestones, academy, nutrition targets). Keeps onboarded = true.
    const { error } = await supabase.rpc('seed_user_defaults', { uid: userId })
    if (error) throw new Error(`reset failed on re-seed: ${error.message}`)

    return json({ ok: true })
  })
}
