// ============================================================================
// GET /api/usage — cross-user usage summary for the Usage dashboard.
// Calls the `admin_user_usage()` SECURITY DEFINER function, which aggregates
// every user's workouts / training days / push-pull-legs reps / cardio /
// skills / PRs / recovery past RLS. No role split yet — any signed-in user
// may read it (see supabase/schema/21_admin_usage.sql to restrict later).
// ============================================================================
import { withUser, json } from '@/lib/api/http'

export const dynamic = 'force-dynamic'

export async function GET() {
  return withUser(async ({ supabase }) => {
    const { data, error } = await supabase.rpc('admin_user_usage')
    if (error) throw new Error(error.message)
    return json({ users: data ?? [] })
  })
}
