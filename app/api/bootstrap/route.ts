// ============================================================================
// GET  /api/bootstrap — assemble the signed-in user's full state from every
//                        per-user table (replaces the old loadCloudState blob).
// POST /api/bootstrap — provision a new user from the catalog (onboarding):
//                        runs the seed_user_defaults(uid) DB function.
// Shapes mirror src/store/types.ts (camelCase) for a drop-in store rewire.
// ============================================================================
import { withUser, json, must } from '@/lib/api/http'
import { syncPendingSkillHistory } from '@/lib/api/skill-sync'

export const dynamic = 'force-dynamic'

function readTargetSetMetadata(notes: unknown): { targetSets?: number; notes?: string } {
  if (typeof notes !== 'string') return {}
  const marker = /\[\[target-sets:(\d+)\]\]/.exec(notes)
  const cleanNotes = notes.replace(/\s*\[\[target-sets:\d+\]\]\s*/g, ' ').trim()
  return { targetSets: marker ? Number(marker[1]) : undefined, notes: cleanNotes || undefined }
}

type Row = Record<string, any>

function groupBy(rows: Row[], key: string) {
  const groups = new Map<unknown, Row[]>()
  for (const row of rows) {
    const group = groups.get(row[key])
    if (group) group.push(row)
    else groups.set(row[key], [row])
  }
  return groups
}

export async function GET() {
  return withUser(async ({ supabase, userId }) => {
    const skillSync = await syncPendingSkillHistory(supabase, userId)
    const q = (table: string) => supabase.from(table).select('*')

    const [
      settings, profile,
      planDays, planExercises, dayDone,
      logs, loggedEx, loggedSets,
      activeSess, activeEx, activeSets,
      skills, skillSteps, skillHist,
      metricDefs, metricEntries,
      targets, userFoods, meals, water,
      runs, skips,
      recEntries, recMob,
      progProgress, progDays,
      milestones,
      acadPlan, acadEquip, acadLevels, acadMs,
    ] = await Promise.all([
      q('user_settings').eq('user_id', userId).maybeSingle(),
      q('athlete_profile').eq('user_id', userId).maybeSingle(),
      q('user_plan_days').eq('user_id', userId).order('sort'),
      q('user_plan_exercises').eq('user_id', userId).order('day_key').order('sort'),
      q('day_completions').eq('user_id', userId),
      q('workout_logs').eq('user_id', userId).order('date', { ascending: false }),
      q('logged_exercises').eq('user_id', userId).order('sort'),
      q('logged_sets').eq('user_id', userId).order('set_index'),
      q('active_sessions').eq('user_id', userId).maybeSingle(),
      q('active_session_exercises').eq('user_id', userId).order('sort'),
      q('active_session_sets').eq('user_id', userId).order('set_index'),
      q('user_skills').eq('user_id', userId),
      q('user_skill_steps').eq('user_id', userId).order('skill_id').order('step_index'),
      q('skill_history').eq('user_id', userId).order('date'),
      q('user_metric_defs').eq('user_id', userId),
      q('metric_entries').eq('user_id', userId).order('date'),
      q('nutrition_targets').eq('user_id', userId).maybeSingle(),
      q('user_foods').eq('user_id', userId),
      q('meals').eq('user_id', userId).order('date', { ascending: false }),
      q('water_entries').eq('user_id', userId),
      q('runs').eq('user_id', userId).order('date', { ascending: false }),
      q('skips').eq('user_id', userId).order('date', { ascending: false }),
      q('recovery_entries').eq('user_id', userId).order('date', { ascending: false }),
      q('recovery_mobility').eq('user_id', userId),
      q('user_programme_progress').eq('user_id', userId).order('week'),
      q('user_programme_days').eq('user_id', userId),
      q('user_milestones').eq('user_id', userId).order('sort'),
      q('academy_plan').eq('user_id', userId).maybeSingle(),
      q('academy_equipment').eq('user_id', userId).order('sort'),
      q('academy_levels').eq('user_id', userId).order('sort'),
      q('academy_milestones').eq('user_id', userId).order('sort'),
    ])

    const s = (must(settings) as Row) ?? {}
    const p = must(profile) as Row | null

    // ---- plan ----
    const pexs = must(planExercises) as Row[]
    const planExercisesByDay = groupBy(pexs, 'day_key')
    const plan = (must(planDays) as Row[]).map((d) => ({
      key: d.key, label: d.label, title: d.title, focus: d.focus, isRest: d.is_rest,
      exercises: (planExercisesByDay.get(d.key) ?? []).map(mapPlanExercise),
    }))

    // ---- dayDone ----
    const dd: Record<string, string[]> = {}
    for (const r of must(dayDone) as Row[]) (dd[r.date] ??= []).push(r.exercise_id)

    // ---- workout logs ----
    const lex = must(loggedEx) as Row[]
    const lsets = must(loggedSets) as Row[]
    const exercisesByLog = groupBy(lex, 'log_id')
    const setsByExercise = groupBy(lsets, 'logged_exercise_id')
    const workoutLogs = (must(logs) as Row[]).map((l) => ({
      id: l.id, date: l.date, startedAt: l.started_at, finishedAt: l.finished_at,
      dayKey: l.day_key, title: l.title, durationSeconds: l.duration_seconds,
      totalSets: l.total_sets, totalReps: l.total_reps, totalVolumeKg: Number(l.total_volume_kg),
      prs: l.prs ?? [], notes: l.notes ?? undefined,
      exercises: (exercisesByLog.get(l.id) ?? []).map((e) => {
        const note = readTargetSetMetadata(e.notes)
        return {
          exerciseId: e.exercise_id, name: e.name, metric: e.metric,
          targetSets: e.target_sets ?? note.targetSets,
          targetReps: e.target_reps ?? undefined, targetHold: e.target_hold ?? undefined,
          notes: note.notes, skipped: e.skipped,
          sets: (setsByExercise.get(e.id) ?? []).map(mapSet),
        }
      }),
    }))

    // ---- active session ----
    const asRow = must(activeSess) as Row | null
    const aex = must(activeEx) as Row[]
    const asets = must(activeSets) as Row[]
    const activeSetsByExercise = groupBy(asets, 'active_session_exercise_id')
    const activeSession = asRow
      ? {
          id: asRow.id, dayKey: asRow.day_key, title: asRow.title,
          startedAt: asRow.started_at, currentIndex: asRow.current_index,
          exercises: aex.map((e) => ({
            exerciseId: e.exercise_id, name: e.name, metric: e.metric,
            targetReps: e.target_reps ?? undefined, targetHold: e.target_hold ?? undefined,
            notes: e.notes ?? undefined, skipped: e.skipped,
            sets: (activeSetsByExercise.get(e.id) ?? []).map(mapSet),
          })),
        }
      : null

    // ---- skills ----
    const steps = must(skillSteps) as Row[]
    const hist = must(skillHist) as Row[]
    const stepsBySkill = groupBy(steps, 'skill_id')
    const historyBySkill = groupBy(hist, 'skill_id')
    const skillsOut = (must(skills) as Row[]).map((sk) => ({
      id: sk.skill_id, name: sk.name, vis: sk.vis, pct: sk.pct, cur: sk.cur_step,
      pr: sk.pr, note: sk.note,
      steps: (stepsBySkill.get(sk.skill_id) ?? []).map((x) => x.label),
      stepExerciseIds: (stepsBySkill.get(sk.skill_id) ?? []).map((x) => x.exercise_id ?? null),
      completedSteps: (stepsBySkill.get(sk.skill_id) ?? []).map((x) => !!x.completed),
      hist: (historyBySkill.get(sk.skill_id) ?? []).map((x) => ({
        d: x.date, t: x.text, sourceSessionId: x.source_session_id ?? undefined,
        sourceExerciseId: x.source_exercise_id ?? undefined,
      })),
    }))

    // ---- metrics ----
    const metrics = (must(metricDefs) as Row[]).map((m) => ({
      id: m.id, label: m.label, unit: m.unit, category: m.category, higherIsBetter: m.higher_is_better,
    }))
    const metricEntriesOut = (must(metricEntries) as Row[]).map((e) => ({
      id: e.id, metricId: e.metric_id, date: e.date, value: Number(e.value), note: e.note ?? undefined,
    }))

    // ---- nutrition ----
    const t = must(targets) as Row | null
    const nutritionTargets = t
      ? { calories: Number(t.calories), proteinG: Number(t.protein_g), carbsG: Number(t.carbs_g), fatG: Number(t.fat_g), waterMl: Number(t.water_ml) }
      : null
    const foods = (must(userFoods) as Row[]).map((f) => ({
      id: f.id, name: f.name, category: f.category, serving: f.serving,
      calories: Number(f.calories), proteinG: Number(f.protein_g), carbsG: Number(f.carbs_g), fatG: Number(f.fat_g), custom: true,
    }))
    const mealsOut = (must(meals) as Row[]).map((m) => ({
      id: m.id, date: m.date, meal: m.meal, foodId: m.food_id, foodName: m.food_name,
      quantity: Number(m.quantity), calories: Number(m.calories), proteinG: Number(m.protein_g),
      carbsG: Number(m.carbs_g), fatG: Number(m.fat_g),
    }))
    const waterOut = (must(water) as Row[]).map((w) => ({ date: w.date, ml: Number(w.ml) }))

    // ---- cardio ----
    const runsOut = (must(runs) as Row[]).map((r) => ({
      id: r.id, date: r.date, distanceKm: Number(r.distance_km), durationMin: Number(r.duration_min),
      rpe: r.rpe ?? undefined, routeNotes: r.route_notes ?? undefined,
    }))
    const skipsOut = (must(skips) as Row[]).map((r) => ({
      id: r.id, date: r.date, skips: r.skips, durationMin: Number(r.duration_min), rounds: r.rounds, restSeconds: r.rest_seconds,
    }))

    // ---- recovery (latest entry) ----
    const recRows = must(recEntries) as Row[]
    const latestRec = recRows[0]
    const mob = (must(recMob) as Row[])
    const rec = latestRec
      ? {
          sleep: latestRec.sleep_min, energy: Number(latestRec.energy), fatigue: Number(latestRec.fatigue),
          soreness: latestRec.soreness, readiness: Number(latestRec.readiness),
          mob: mob.filter((x) => x.date === latestRec.date).map((x) => x.item),
        }
      : null

    // ---- programme ----
    const pdays = must(progDays) as Row[]
    const programmeDaysByWeek = groupBy(pdays, 'week')
    const programme = (must(progProgress) as Row[]).map((w) => {
      const completedDays: Record<string, boolean> = {}
      const missedDays: Record<string, boolean> = {}
      for (const d of programmeDaysByWeek.get(w.week) ?? []) {
        if (d.status === 'completed') completedDays[d.day_key] = true
        else missedDays[d.day_key] = true
      }
      return { week: w.week, notes: w.notes, completedDays, missedDays }
    })

    // ---- roadmap ----
    const milestonesOut = (must(milestones) as Row[]).map((m) => ({
      id: m.milestone_id, title: m.title, phase: m.phase, achieved: m.achieved,
      date: m.achieved_on ?? undefined, note: m.note ?? undefined,
    }))

    // ---- academy ----
    const ap = must(acadPlan) as Row | null
    const acad = ap
      ? {
          rent: Number(ap.rent), instr: Number(ap.instr), util: Number(ap.util), mkt: Number(ap.mkt),
          ins: Number(ap.ins), misc: Number(ap.misc), setup: Number(ap.setup),
          eq: (must(acadEquip) as Row[]).map((e) => [e.name, Number(e.qty), Number(e.unit_cost), e.included ? 1 : 0]),
          lv: Object.fromEntries((must(acadLevels) as Row[]).map((l) => [l.level, [l.members, Number(l.monthly_fee)]])),
          ms: (must(acadMs) as Row[]).map((m) => [m.label, m.done ? 1 : 0]),
        }
      : null

    return json({
      units: s.units ?? 'metric',
      onboarded: s.onboarded ?? false,
      currentWeek: s.current_week ?? 1,
      roadmapSel: s.roadmap_sel ?? 0,
      version: s.schema_version ?? 6,
      profile: p ? mapProfile(p) : null,
      plan, dayDone: dd, workoutLogs, activeSession,
      skills: skillsOut, metrics, metricEntries: metricEntriesOut,
      nutritionTargets, foods, meals: mealsOut, water: waterOut,
      runs: runsOut, skips: skipsOut, rec,
      programme, milestones: milestonesOut, acad,
      skillSyncPending: skillSync.pending,
      skillSyncWarning: skillSync.warning,
    })
  })
}

export async function POST() {
  return withUser(async ({ supabase, userId }) => {
    const { error } = await supabase.rpc('seed_user_defaults', { uid: userId })
    if (error) throw new Error(error.message)
    return json({ ok: true })
  })
}

// ---- mappers --------------------------------------------------------------
function mapPlanExercise(e: Row) {
  return {
    id: e.id, name: e.name, metric: e.metric, sets: e.sets,
    reps: e.reps ?? undefined, holdSeconds: e.hold_seconds ?? undefined,
    restSeconds: e.rest_seconds, weightKg: e.weight_kg ?? undefined,
    notes: e.notes ?? undefined, skillTag: e.skill_tag ?? undefined,
  }
}
function mapSet(st: Row) {
  return {
    reps: st.reps ?? undefined, weightKg: st.weight_kg ?? undefined,
    holdSeconds: st.hold_seconds ?? undefined, rpe: st.rpe ?? undefined, done: st.done,
  }
}
function mapProfile(p: Row) {
  return {
    name: p.name, age: p.age ?? undefined, heightCm: Number(p.height_cm), weightKg: Number(p.weight_kg),
    trainingDaysPerWeek: p.training_days_per_week, sessionMinutes: p.session_minutes, restDay: p.rest_day,
    equipment: p.equipment ?? [], objectives: p.objectives ?? [], startDate: p.start_date,
    baselines: {
      pullUps: p.bl_pull_ups ?? '', dips: p.bl_dips ?? '', pushUps: p.bl_push_ups ?? '',
      totalPushUps: p.bl_total_push_ups ?? '', lSitSeconds: p.bl_l_sit_seconds ?? 0,
      wallHandstandSeconds: p.bl_wall_handstand_seconds ?? 0, running: p.bl_running ?? '', injuries: p.bl_injuries ?? '',
    },
  }
}
