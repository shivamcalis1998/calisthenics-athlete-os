// ============================================================================
// POST /api/account/delete — permanently delete the signed-in user's account.
// Calls delete_my_account() (SECURITY DEFINER), which removes the auth user
// and cascades every per-user row, plus their uploaded images. After this the
// session is invalid; the client signs out and redirects to /login.
// ============================================================================
import { withUser, json } from '@/lib/api/http'

export const dynamic = 'force-dynamic'

export async function POST() {
  return withUser(async ({ supabase, userId }) => {
    // Best-effort: clear the user's uploaded images via the Storage API first
    // (raw DELETE on storage.objects is blocked, and FKs don't cascade to it).
    try {
      const { data: files } = await supabase.storage.from('exercise-images').list(userId)
      if (files && files.length) {
        await supabase.storage.from('exercise-images').remove(files.map((f) => `${userId}/${f.name}`))
      }
    } catch {
      /* ignore — image cleanup is non-critical */
    }

    const { error } = await supabase.rpc('delete_my_account')
    if (error) throw new Error(error.message)
    return json({ ok: true })
  })
}
