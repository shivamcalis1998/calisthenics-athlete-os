// ============================================================================
// GET /api/usage/days?user=<id> — per-day / per-exercise completion for one
// user (which plan day is done, how many of its exercises were done vs missed,
// and which specific exercises). Backed by admin_user_day_detail().
// ============================================================================
import { withUser, json } from '@/lib/api/http'

export const dynamic = 'force-dynamic'

export async function GET(req: Request) {
  return withUser(async ({ supabase }) => {
    const target = new URL(req.url).searchParams.get('user')
    if (!target) throw new Error('`user` query param is required.')
    const { data, error } = await supabase.rpc('admin_user_day_detail', { target })
    if (error) throw new Error(error.message)
    return json({ days: data ?? [] })
  })
}
