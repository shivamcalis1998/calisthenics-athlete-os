import type { SupabaseClient } from '@supabase/supabase-js'
import type { AppState } from '@/store/types'

/** Load a user's full athlete state document from Supabase, or null if none yet. */
export async function loadCloudState(
  supabase: SupabaseClient,
  userId: string,
): Promise<Partial<AppState> | null> {
  const { data, error } = await supabase
    .from('athlete_state')
    .select('state')
    .eq('user_id', userId)
    .maybeSingle()
  if (error) {
    console.warn('[sync] loadCloudState failed:', error.message)
    return null
  }
  return (data?.state as Partial<AppState>) ?? null
}

/** Upsert a user's full athlete state document to Supabase. */
export async function saveCloudState(
  supabase: SupabaseClient,
  userId: string,
  state: AppState,
): Promise<void> {
  const { error } = await supabase
    .from('athlete_state')
    .upsert({ user_id: userId, state }, { onConflict: 'user_id' })
  if (error) console.warn('[sync] saveCloudState failed:', error.message)
}

/** Mirror the onboarding flag / name onto the profiles row (for querying). */
export async function saveProfileFlags(
  supabase: SupabaseClient,
  userId: string,
  patch: { onboarded?: boolean; full_name?: string },
): Promise<void> {
  const { error } = await supabase.from('profiles').update(patch).eq('id', userId)
  if (error) console.warn('[sync] saveProfileFlags failed:', error.message)
}
