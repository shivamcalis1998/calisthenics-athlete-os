// ============================================================================
// Shared plan types + helpers for the backend-driven plan (day → sections →
// exercises). Used by the Plan Builder, Today's Workout and the trainer.
// ============================================================================
export type Metric = 'reps' | 'hold' | 'duration' | 'distance'

export function trackingMetric(name: string, metric: Metric): Metric {
  const n = name.trim().toLowerCase()
  if (metric === 'distance' || /\+|\b(amrap|emom|timed|intervals?)\b|\d\s*(sec|min)/.test(n)) return metric
  if (/\bholds?\b|\bisometric\b/.test(n)) return 'hold'
  if (/\b(push[- ]?ups?|pull[- ]?ups?|chin[- ]?ups?|muscle[- ]?ups?|dips?|rows?|squats?|lunges?|raises?|shrugs?|taps?|shifts?|kick[- ]?ups?|negatives?|pulls?|turns?|bail|transitions?|wipers?|circles?|pulses?|dislocates?|cat-cow|lifts?|rocks?|crunch(es)?|curls?|swings?|step[- ]?ups?|jumps?|deadlifts?|thrusts?|kick(s)?|sit[- ]?ups?|walkouts?|toes-to-bar|skin the cat)\b/.test(n)) return 'reps'
  if (/walking|jogging|running|sprinting|mobility|foam rolling|breathing|recovery|skipping|endurance|routine/.test(n)) return 'duration'
  if (/\b(planche|maltese|victorian|lever|flag|handstand|stand|balance|plank|hang|support|lean|pose|stretch|manna|l-sit|v-sit|wall sit|pole grip)\b/.test(n) && !/360| to /.test(n)) return 'hold'
  return metric
}

export interface PlanVisualMedia {
  image_url?: string | null
  gif_url?: string | null
  video_url?: string | null
  video_poster_url?: string | null
  media_source_url?: string | null
  media_license?: string | null
  user_uploaded_media?: boolean
}

export interface PlanExercise {
  id: string
  name: string
  metric: Metric
  sets: number
  reps?: string
  holdSeconds?: string
  restSeconds: number
  weightKg?: number
  notes?: string
  skillTag?: string
  imageUrl?: string
  gifUrl?: string
  videoUrl?: string
  videoPosterUrl?: string
  movementPattern?: string
  userUploadedMedia?: boolean
  libraryMedia?: PlanVisualMedia
}
export interface PlanSection { id: string; name: string; exercises: PlanExercise[] }
export interface PlanDay { key: string; label: string; title: string; focus: string; isRest: boolean; sections: PlanSection[] }

export function planExerciseVisualMedia(exercise: PlanExercise): PlanVisualMedia {
  const library = exercise.libraryMedia
  if (library && (library.image_url || library.gif_url || library.video_url)) return library
  return {
    image_url: exercise.imageUrl, gif_url: exercise.gifUrl, video_url: exercise.videoUrl,
    video_poster_url: exercise.videoPosterUrl, user_uploaded_media: exercise.userUploadedMedia,
  }
}

export const DAY_ORDER = ['monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday', 'sunday']

// ---------------------------------------------------------------------------
// Rotating cycle helpers. The plan is a rotating cycle of N days (keys like
// `day-01`..`day-10`), decoupled from the calendar weekday. Legacy weekday-keyed
// plans still order correctly via DAY_ORDER. "Today's" cycle day advances by the
// calendar date modulo the cycle length — completions are keyed by date, so this
// only chooses the default day; you can pick any day from the strip.
// ---------------------------------------------------------------------------

/** Position of a day in the cycle. `day-03` → 3; weekday keys → 1..7; else last. */
export function dayOrderIndex(key: string): number {
  const m = /^day-0*(\d+)$/.exec(key)
  if (m) return Number(m[1])
  const i = DAY_ORDER.indexOf(key)
  return i === -1 ? 900 : i + 1
}

/** Days sorted into cycle order. */
export function orderDays<T extends { key: string }>(days: T[]): T[] {
  return [...days].sort((a, b) => dayOrderIndex(a.key) - dayOrderIndex(b.key))
}

/** The cycle day that is "today" = calendar day modulo cycle length. */
export function cycleTodayKey(days: { key: string }[]): string {
  const ordered = orderDays(days)
  if (!ordered.length) return ''
  const epochDay = Math.floor(new Date().setHours(0, 0, 0, 0) / 86400000)
  const idx = ((epochDay % ordered.length) + ordered.length) % ordered.length
  return ordered[idx].key
}

/** Short chip label for a cycle day ("Pull", "Push", "Recovery", "Rest"…). */
export function cycleShortLabel(day: { key: string; title?: string; isRest?: boolean }): string {
  if (day.isRest) return 'Rest'
  const t = day.title ?? ''
  if (/recovery/i.test(t)) return 'Recovery'
  if (/condition/i.test(t)) return 'Cardio'
  const first = t.split(/[ +/]/)[0]
  return first || `D${dayOrderIndex(day.key)}`
}

export interface FlatExercise extends PlanExercise { sectionName: string }

/** All exercises of a day in order, each tagged with its section name. */
export function flattenExercises(day: PlanDay): FlatExercise[] {
  return day.sections.flatMap((s) => s.exercises.map((e) => {
    const metric = trackingMetric(e.name, e.metric)
    if (metric === e.metric) return { ...e, sectionName: s.name }
    return { ...e, metric, reps: metric === 'reps' ? e.reps || '6-10' : undefined, holdSeconds: metric === 'hold' || metric === 'duration' ? e.holdSeconds || '10-20' : undefined, sectionName: s.name }
  }))
}

/** First integer in a hold/duration string like "12-20" → 12 (seconds). 0 if none. */
export function parseHold(s?: string): number {
  if (!s) return 0
  const m = /(\d+)/.exec(s)
  return m ? Number(m[1]) : 0
}

/** Short target label for an exercise ("6-8 reps", "12-20s", "30-40 min"). */
export function targetLabel(e: PlanExercise): string {
  if (e.metric === 'reps') return e.reps ? `${e.reps} reps` : '—'
  if (e.metric === 'distance') return e.reps || '—'
  if (e.metric === 'duration') return e.holdSeconds ? `${e.holdSeconds} sec` : '—'
  return e.holdSeconds ? `${e.holdSeconds} sec` : '—'
}

export const dayCount = (day: PlanDay) => day.sections.reduce((n, s) => n + s.exercises.length, 0)

/** First integer in a reps string like "6-8" → 6. */
export function firstNum(s?: string): number {
  if (!s) return 0
  const m = /(\d+)/.exec(s)
  return m ? Number(m[1]) : 0
}

/**
 * Map an exercise to a progress-tracker metric (so a workout PR updates the
 * Progress chart + Dashboard tiles). `kind` says whether the value is reps or
 * seconds. Returns null when the movement has no tracked metric.
 */
export function exerciseMetric(e: { name: string; metric: Metric }): { id: string; kind: 'reps' | 'sec' } | null {
  const n = e.name.toLowerCase()
  const has = (s: string) => n.includes(s)
  // seconds-based holds
  if (has('planche') && e.metric === 'hold') return { id: 'm-planche', kind: 'sec' }
  if (has('front lever')) return { id: 'm-frontlever', kind: 'sec' }
  if (has('back lever')) return { id: 'm-backlever', kind: 'sec' }
  if (has('l-sit') || has('lsit') || has('l sit')) return { id: 'm-lsit', kind: 'sec' }
  if (has('human flag') || (has('flag') && e.metric === 'hold')) return { id: 'm-flag', kind: 'sec' }
  if (has('handstand') && e.metric === 'hold') return { id: 'm-wallhs', kind: 'sec' }
  // reps-based strength
  if (has('dip')) return { id: 'm-dips', kind: 'reps' }
  if (has('pull-up') || has('pullup') || has('pull up') || has('chin')) return { id: 'm-pullups', kind: 'reps' }
  if (has('push-up') || has('pushup') || has('push up')) return { id: 'm-pushups', kind: 'reps' }
  if (has('squat')) return { id: 'm-squats', kind: 'reps' }
  if (has('skip') || has('jump rope') || has('rope')) return { id: 'm-skip', kind: 'reps' }
  return null
}

export interface GenericMetric {
  id: string
  label: string
  unit: string
  category: 'strength' | 'static' | 'balance' | 'endurance' | 'body'
  higherIsBetter: boolean
  kind: 'reps' | 'sec'
}

/**
 * A per-exercise progress metric for ANY exercise the user adds — so beating
 * your best on a custom movement (or a run / skip count) is tracked and shows
 * in the Progress tracker even when it isn't one of the built-in catalog
 * metrics. The id is a stable slug of the name, so the same exercise always
 * maps to the same metric across sessions.
 */
export function genericMetric(e: { name: string; metric: Metric }): GenericMetric {
  const slug = e.name.toLowerCase().trim().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '') || 'exercise'
  const id = `mx-${slug}`
  const label = e.name.trim() || 'Exercise'
  if (e.metric === 'hold') return { id, label, unit: 'sec', category: 'static', higherIsBetter: true, kind: 'sec' }
  if (e.metric === 'duration') return { id, label, unit: 'sec', category: 'endurance', higherIsBetter: true, kind: 'sec' }
  if (e.metric === 'distance') return { id, label, unit: 'km', category: 'endurance', higherIsBetter: true, kind: 'reps' }
  return { id, label, unit: 'reps', category: 'strength', higherIsBetter: true, kind: 'reps' }
}
