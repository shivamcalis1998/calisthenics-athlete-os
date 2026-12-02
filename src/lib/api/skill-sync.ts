/** Process one small page of older workout logs before skill data is read. */
export async function syncPendingSkillHistory(
  supabase: any,
  userId: string,
): Promise<{ pending: boolean; warning?: string }> {
  const { data, error } = await supabase.rpc('sync_pending_workout_skill_progress', {
    target_user: userId,
    batch_size: 10,
  })

  if (error) return { pending: false, warning: error.message }
  return { pending: Boolean(data?.hasMore) }
}
