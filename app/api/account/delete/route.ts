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
      const bucket = supabase.storage.from('exercise-images')
      const folders = [userId]
      const paths: string[] = []
      while (folders.length) {
        const folder = folders.pop()!
        const { data: entries, error: listError } = await bucket.list(folder, { limit: 1000 })
        if (listError) throw listError
        for (const entry of entries ?? []) {
          const path = `${folder}/${entry.name}`
          if (entry.id) paths.push(path)
          else folders.push(path)
        }
      }
      for (let index = 0; index < paths.length; index += 100) {
        await bucket.remove(paths.slice(index, index + 100))
      }
    } catch {
      /* ignore — image cleanup is non-critical */
    }

    const { error } = await supabase.rpc('delete_my_account')
    if (error) throw new Error(error.message)
    return json({ ok: true })
  })
}
