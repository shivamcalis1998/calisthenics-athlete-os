// Complete Progress screen payload without loading unrelated app history.
import { combineForm, type FormTotals } from '@/lib/formHistory'
import { withUser, json, must } from '@/lib/api/http'

export const dynamic = 'force-dynamic'

function groupBy<T>(rows: T[], keyOf: (row: T) => string) {
  const groups = new Map<string, T[]>()
  for (const row of rows) {
    const key = keyOf(row)
    const group = groups.get(key)
    if (group) group.push(row)
    else groups.set(key, [row])
  }
  return groups
}

export async function GET() {
  return withUser(async ({ supabase, userId }) => {
    const [metricDefs, customDefs, entries, days, exercises, settings, programme, programmeDays, runs, skips, practice] = await Promise.all([
      supabase.from('metric_catalog').select('id,label,unit,sort').order('sort'),
      supabase.from('user_metric_defs').select('id,label,unit').eq('user_id', userId),
      supabase.from('metric_entries').select('id,metric_id,date,value').eq('user_id', userId).order('date'),
      supabase.from('user_plan_days').select('key,is_rest,sort').eq('user_id', userId).order('sort'),
      supabase.from('user_plan_exercises').select('day_key,sets').eq('user_id', userId),
      supabase.from('user_settings').select('current_week').eq('user_id', userId).maybeSingle(),
      supabase.from('user_programme_progress').select('week').eq('user_id', userId),
      supabase.from('user_programme_days').select('week,day_key,status').eq('user_id', userId),
      supabase.from('runs').select('id,date,distance_km,duration_min').eq('user_id', userId).order('date', { ascending: false }),
      supabase.from('skips').select('id,date,skips,duration_min').eq('user_id', userId).order('date', { ascending: false }),
      supabase.from('logged_exercises').select('form_summary').eq('user_id', userId).not('form_summary', 'is', null),
    ])
    const currentWeek = (must(settings) as any)?.current_week ?? 1
    const daysByWeek = groupBy(must(programmeDays) as any[], (row) => String(row.week))
    const week = (must(programme) as any[]).find((row) => row.week === currentWeek)
    const completedDays: Record<string, boolean> = {}
    for (const row of daysByWeek.get(String(currentWeek)) ?? []) {
      if (row.status === 'completed') completedDays[row.day_key] = true
    }
    const exercisesByDay = groupBy(must(exercises) as any[], (row) => row.day_key)
    return json({
      form: combineForm((practice.data ?? []).map(row => row.form_summary as FormTotals)),
      metricDefs: must(metricDefs), customMetricDefs: must(customDefs),
      entries: (must(entries) as any[]).map((row) => ({ id: row.id, metricId: row.metric_id, date: row.date, value: Number(row.value) })),
      days: (must(days) as any[]).map((row) => ({
        key: row.key, isRest: row.is_rest,
        sets: (exercisesByDay.get(row.key) ?? []).reduce((sum, exercise) => sum + (exercise.sets || 0), 0),
      })),
      week: week ? { completedDays } : { completedDays: {} },
      runs: (must(runs) as any[]).map((row) => ({ id: row.id, date: row.date, distanceKm: Number(row.distance_km), durationMin: Number(row.duration_min) })),
      skips: (must(skips) as any[]).map((row) => ({ id: row.id, date: row.date, skips: row.skips, durationMin: Number(row.duration_min) })),
    })
  })
}
