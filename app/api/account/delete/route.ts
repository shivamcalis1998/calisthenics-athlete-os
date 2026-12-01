// ============================================================================
// POST /api/account/delete — permanently delete the signed-in user's account.
// Calls delete_my_account() (SECURITY DEFINER), which removes the auth user
// and cascades every per-user row, plus their uploaded images. After this the
// session is invalid; the client signs out and redirects to /login.
// ============================================================================
import { withUser, json } from '@/lib/api/http'

export const dynamic = 'force-dynamic'

export async function POST() {
  return withUser(async ({ supabase }) => {
    const { error } = await supabase.rpc('delete_my_account')
    if (error) throw new Error(error.message)
    return json({ ok: true })
  })
}
