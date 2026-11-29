// ============================================================================
// GET /api/profile — athlete profile + app settings
// PUT /api/profile — patch profile and/or settings
//   body: { profile?: Partial<Profile>, settings?: {units,onboarded,currentWeek,roadmapSel} }
// ============================================================================
import { withUser, json, readJson, must } from '@/lib/api/http'

export const dynamic = 'force-dynamic'

export async function GET() {
  return withUser(async ({ supabase, userId }) => {
    const [prof, set] = await Promise.all([
      supabase.from('athlete_profile').select('*').eq('user_id', userId).maybeSingle(),
      supabase.from('user_settings').select('*').eq('user_id', userId).maybeSingle(),
    ])
    return json({ profile: must(prof), settings: must(set) })
  })
}

export async function PUT(req: Request) {
  return withUser(async ({ supabase, userId }) => {
    const body = await readJson<{ profile?: Record<string, any>; settings?: Record<string, any> }>(req)

    if (body.profile) {
      const p = body.profile
      const row: Record<string, any> = { user_id: userId }
      const set = (k: string, v: unknown) => { if (v !== undefined) row[k] = v }
      set('name', p.name); set('age', p.age); set('height_cm', p.heightCm); set('weight_kg', p.weightKg)
      set('training_days_per_week', p.trainingDaysPerWeek); set('session_minutes', p.sessionMinutes)
      set('rest_day', p.restDay); set('equipment', p.equipment); set('objectives', p.objectives)
      set('start_date', p.startDate)
      if (p.baselines) {
        const b = p.baselines
        set('bl_pull_ups', b.pullUps); set('bl_dips', b.dips); set('bl_push_ups', b.pushUps)
        set('bl_total_push_ups', b.totalPushUps); set('bl_l_sit_seconds', b.lSitSeconds)
        set('bl_wall_handstand_seconds', b.wallHandstandSeconds); set('bl_running', b.running); set('bl_injuries', b.injuries)
      }
      const { error } = await supabase.from('athlete_profile').upsert(row, { onConflict: 'user_id' })
      if (error) throw new Error(error.message)
    }

    if (body.settings) {
      const s = body.settings
      const row: Record<string, any> = { user_id: userId }
      if (s.units !== undefined) row.units = s.units
      if (s.onboarded !== undefined) row.onboarded = s.onboarded
      if (s.currentWeek !== undefined) row.current_week = s.currentWeek
      if (s.roadmapSel !== undefined) row.roadmap_sel = s.roadmapSel
      const { error } = await supabase.from('user_settings').upsert(row, { onConflict: 'user_id' })
      if (error) throw new Error(error.message)
    }

    return json({ ok: true })
  })
}
