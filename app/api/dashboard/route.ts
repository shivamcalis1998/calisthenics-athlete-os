// Compact dashboard payload: preserve all displayed totals/trends while
// avoiding the full workout, meal, metric, and recovery histories.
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
    const today = new Date().toISOString().slice(0, 10)
    const metricIds = ['m-weight', 'm-pullups', 'm-dips', 'm-pushups', 'm-lsit', 'm-wallhs']
    const [settings, profile, days, exercises, logs, programmeProgress, programmeDays, metrics, skills, targets, meals, recovery, runs, skips, milestones] = await Promise.all([
      supabase.from('user_settings').select('onboarded,current_week,units').eq('user_id', userId).maybeSingle(),
      supabase.from('athlete_profile').select('*').eq('user_id', userId).maybeSingle(),
      supabase.from('user_plan_days').select('key,label,title,focus,is_rest,sort').eq('user_id', userId).order('sort'),
      supabase.from('user_plan_exercises').select('*').eq('user_id', userId).order('day_key').order('sort'),
      supabase.from('workout_logs').select('date').eq('user_id', userId).order('date', { ascending: false }),
      supabase.from('user_programme_progress').select('week,notes').eq('user_id', userId).order('week'),
      supabase.from('user_programme_days').select('week,day_key,status').eq('user_id', userId),
      supabase.from('metric_entries').select('id,metric_id,date,value,note').eq('user_id', userId).in('metric_id', metricIds).order('date'),
      supabase.from('user_skills').select('skill_id,name,pct,cur_step').eq('user_id', userId),
      supabase.from('nutrition_targets').select('*').eq('user_id', userId).maybeSingle(),
      supabase.from('meals').select('id,date,meal,food_id,food_name,quantity,calories,protein_g,carbs_g,fat_g').eq('user_id', userId).eq('date', today),
      supabase.from('recovery_entries').select('date,sleep_min,energy,fatigue,soreness,readiness').eq('user_id', userId).order('date', { ascending: false }).limit(14),
      supabase.from('runs').select('id,date,distance_km,duration_min').eq('user_id', userId).order('date', { ascending: false }).limit(1),
      supabase.from('skips').select('id,date,skips,duration_min').eq('user_id', userId).order('date', { ascending: false }).limit(1),
      supabase.from('user_milestones').select('milestone_id,title,phase,achieved,achieved_on,note').eq('user_id', userId).order('sort'),
    ])

    const planExercises = must(exercises) as any[]
    const exercisesByDay = groupBy(planExercises, (row) => row.day_key)
    const plan = (must(days) as any[]).map((day) => ({
      key: day.key, label: day.label, title: day.title, focus: day.focus, isRest: day.is_rest,
      exercises: (exercisesByDay.get(day.key) ?? []).map((exercise) => ({
        id: exercise.id, name: exercise.name, metric: exercise.metric, sets: exercise.sets,
        reps: exercise.reps ?? undefined, holdSeconds: exercise.hold_seconds ?? undefined,
        restSeconds: exercise.rest_seconds, weightKg: exercise.weight_kg ?? undefined,
        notes: exercise.notes ?? undefined, skillTag: exercise.skill_tag ?? undefined,
      })),
    }))

    const daysByWeek = groupBy(must(programmeDays) as any[], (row) => String(row.week))
    const programme = (must(programmeProgress) as any[]).map((week) => {
      const completedDays: Record<string, boolean> = {}
      const missedDays: Record<string, boolean> = {}
      for (const day of daysByWeek.get(String(week.week)) ?? []) {
        if (day.status === 'completed') completedDays[day.day_key] = true
        else missedDays[day.day_key] = true
      }
      return { week: week.week, notes: week.notes, completedDays, missedDays }
    })

    const p = must(profile) as any
    const t = must(targets) as any
    return json({
      onboarded: (must(settings) as any)?.onboarded ?? false,
      currentWeek: (must(settings) as any)?.current_week ?? 1,
      units: (must(settings) as any)?.units ?? 'metric',
      profile: p ? {
        name: p.name, age: p.age ?? undefined, heightCm: Number(p.height_cm), weightKg: Number(p.weight_kg),
        trainingDaysPerWeek: p.training_days_per_week, sessionMinutes: p.session_minutes, restDay: p.rest_day,
        equipment: p.equipment ?? [], objectives: p.objectives ?? [], startDate: p.start_date,
        baselines: {
          pullUps: p.bl_pull_ups ?? '', dips: p.bl_dips ?? '', pushUps: p.bl_push_ups ?? '',
          totalPushUps: p.bl_total_push_ups ?? '', lSitSeconds: p.bl_l_sit_seconds ?? 0,
          wallHandstandSeconds: p.bl_wall_handstand_seconds ?? 0, running: p.bl_running ?? '', injuries: p.bl_injuries ?? '',
        },
      } : null,
      plan,
      workoutLogs: (must(logs) as any[]).map((row) => ({ date: row.date })),
      programme,
      metricEntries: (must(metrics) as any[]).map((row) => ({ id: row.id, metricId: row.metric_id, date: row.date, value: Number(row.value), note: row.note ?? undefined })),
      skills: (must(skills) as any[]).map((row) => ({ id: row.skill_id, name: row.name, pct: row.pct, cur: row.cur_step })),
      nutritionTargets: t ? { calories: Number(t.calories), proteinG: Number(t.protein_g), carbsG: Number(t.carbs_g), fatG: Number(t.fat_g), waterMl: Number(t.water_ml) } : null,
      meals: (must(meals) as any[]).map((row) => ({ id: row.id, date: row.date, meal: row.meal, foodId: row.food_id, foodName: row.food_name, quantity: Number(row.quantity), calories: Number(row.calories), proteinG: Number(row.protein_g), carbsG: Number(row.carbs_g), fatG: Number(row.fat_g) })),
      recoveryEntries: (must(recovery) as any[]).map((row) => ({ date: row.date, sleep: row.sleep_min, energy: Number(row.energy), fatigue: Number(row.fatigue), soreness: row.soreness, readiness: Number(row.readiness) })),
      runs: (must(runs) as any[]).map((row) => ({ date: row.date, distanceKm: Number(row.distance_km), durationMin: Number(row.duration_min) })),
      skips: (must(skips) as any[]).map((row) => ({ date: row.date, skips: row.skips, durationMin: Number(row.duration_min) })),
      milestones: (must(milestones) as any[]).map((row) => ({ id: row.milestone_id, title: row.title, phase: row.phase, achieved: row.achieved, date: row.achieved_on ?? undefined, note: row.note ?? undefined })),
    })
  })
}
