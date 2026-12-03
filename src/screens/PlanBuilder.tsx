'use client'

// ============================================================================
// Plan Builder — the editable weekly split, backed by the /api/plan endpoints.
// Day → sections → exercises, all fully editable, with per-exercise image
// uploads to Supabase Storage. This screen talks to the backend directly
// (not the legacy Zustand store).
// ============================================================================
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { api } from '@/lib/api/client'
import { cacheGet, cacheSet, cacheHas } from '@/lib/cache'
import { Icons } from '@/components/icons'
import { ExerciseMedia } from '@/components/ExerciseMedia'
import {
  Button, Card, Modal, Input, Textarea, Select, Field, Badge, EmptyState, PageHeader,
} from '@/components/ui'
import { Stagger } from '@/components/motion'
import { PlanSkeleton } from '@/components/skeletons'
import { SKILL_LIBRARY } from '@/data/skillLibrary'
import { orderDays, dayOrderIndex, planExerciseVisualMedia, type PlanVisualMedia } from '@/lib/plan'

type Metric = 'reps' | 'hold' | 'duration' | 'distance'

interface Exercise {
  id: string
  name: string
  metric: Metric
  sets: number
  reps?: string
  holdSeconds?: string
  restSeconds: number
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
interface Section { id: string; name: string; exercises: Exercise[] }
interface Day { key: string; label: string; title: string; focus: string; isRest: boolean; sections: Section[] }

// A catalog exercise suggestion (from /api/catalog → exercise_catalog rows).
interface CatalogExercise {
  id: string
  name: string
  metric: Metric
  default_sets?: number | null
  default_reps?: string | null
  default_hold?: string | null
  rest_seconds?: number | null
  notes?: string | null
  skill_tag?: string | null
  skill_tags?: string[] | null
  category?: string | null
  categories?: string[] | null
  difficulty?: string | null
  equipment?: string[] | null
  primary_muscles?: string[] | null
}

// Trackable benchmark movements (aligned with the metric catalog) offered at
// the top of the exercise library so they map cleanly to the Progress tracker.
const BENCHMARK_EXERCISES: CatalogExercise[] = [
  { id: 'bm-pullups', name: 'Pull-ups', metric: 'reps', default_sets: 3, default_reps: 'max', rest_seconds: 120 },
  { id: 'bm-dips', name: 'Dips', metric: 'reps', default_sets: 3, default_reps: 'max', rest_seconds: 120 },
  { id: 'bm-pushups', name: 'Push-ups', metric: 'reps', default_sets: 3, default_reps: 'max', rest_seconds: 90 },
  { id: 'bm-squats', name: 'Squats', metric: 'reps', default_sets: 3, default_reps: 'max', rest_seconds: 90 },
  { id: 'bm-planche', name: 'Planche hold', metric: 'hold', default_sets: 4, default_hold: '10', rest_seconds: 90, skill_tag: 'planche' },
  { id: 'bm-frontlever', name: 'Front lever hold', metric: 'hold', default_sets: 4, default_hold: '5', rest_seconds: 90, skill_tag: 'frontlever' },
  { id: 'bm-backlever', name: 'Back lever hold', metric: 'hold', default_sets: 3, default_hold: '5', rest_seconds: 90, skill_tag: 'backlever' },
  { id: 'bm-lsit', name: 'L-sit', metric: 'hold', default_sets: 4, default_hold: '15', rest_seconds: 75 },
  { id: 'bm-flag', name: 'Human flag hold', metric: 'hold', default_sets: 3, default_hold: '5', rest_seconds: 90 },
  { id: 'bm-handstand', name: 'Wall handstand', metric: 'hold', default_sets: 3, default_hold: '30', rest_seconds: 90, skill_tag: 'handstand' },
  { id: 'bm-run1k', name: '1 km run', metric: 'distance', default_sets: 1, default_reps: '1', rest_seconds: 0 },
  { id: 'bm-run5k', name: '5 km run', metric: 'distance', default_sets: 1, default_reps: '5', rest_seconds: 0 },
  { id: 'bm-run10k', name: '10 km run', metric: 'distance', default_sets: 1, default_reps: '10', rest_seconds: 0 },
  { id: 'bm-skip', name: 'Skipping', metric: 'reps', default_sets: 3, default_reps: '100', rest_seconds: 60 },
]

// Common section names offered as suggestions (alongside the user's own).
const SECTION_SUGGESTIONS = [
  'Warm-up', 'Mobility', 'Skill', 'Static Skills', 'Strength', 'Push Strength',
  'Pull Strength', 'Core', 'Core Control', 'Conditioning', 'Cardio', 'Endurance',
  'Accessory', 'Finisher', 'Cool-down', 'Stretching',
]

const uid = () =>
  typeof crypto !== 'undefined' && crypto.randomUUID ? crypto.randomUUID() : Math.random().toString(36).slice(2)

const blankExercise = (): Exercise => ({ id: uid(), name: '', metric: 'reps', sets: 3, reps: '', restSeconds: 90 })

export default function PlanBuilder() {
  const [plan, setPlan] = useState<Day[]>(() => cacheGet<Day[]>('plan') ?? [])
  const [active, setActive] = useState<string>('')
  const [loading, setLoading] = useState(() => !cacheHas('plan'))
  const [saving, setSaving] = useState(false)
  const [dirty, setDirty] = useState(false)
  const [error, setError] = useState<string | null>(null)

  // exercise editor modal
  const [editor, setEditor] = useState<{ dayKey: string; sectionId: string; draft: Exercise; isNew: boolean } | null>(null)

  // catalog exercise suggestions (for the "add exercise" library picker)
  const [catalog, setCatalog] = useState<CatalogExercise[]>(() => cacheGet<CatalogExercise[]>('catalog-ex') ?? [])
  useEffect(() => {
    if (cacheHas('catalog-ex')) return
    api.catalog()
      .then((c) => { const ex = (c.exercises ?? []) as CatalogExercise[]; setCatalog(ex); cacheSet('catalog-ex', ex) })
      .catch(() => { /* suggestions are optional */ })
  }, [])

  // section-name suggestions = curated defaults + names already used in the plan
  const sectionSuggestions = useMemo(() => {
    const seen = new Set<string>()
    const out: string[] = []
    for (const name of [...SECTION_SUGGESTIONS, ...plan.flatMap((d) => d.sections.map((s) => s.name))]) {
      const n = name.trim()
      if (n && !seen.has(n.toLowerCase())) { seen.add(n.toLowerCase()); out.push(n) }
    }
    return out
  }, [plan])

  const load = useCallback(async () => {
    setError(null)
    try {
      let res = await api.getPlan()
      if (!res.plan || res.plan.length === 0) {
        await api.provision() // first visit on a fresh account — seed from templates
        res = await api.getPlan()
      }
      const days: Day[] = (res.plan as Day[]).map((d) => ({
        ...d,
        sections: (d.sections ?? []).map((s) => ({
          id: s.id ?? uid(),
          name: s.name,
          exercises: (s.exercises ?? []).map((e) => ({ ...e, id: e.id ?? uid() })),
        })),
      }))
      setPlan(days)
      cacheSet('plan', days)
      setActive((cur) => (days.some((d) => d.key === cur) ? cur : orderDays(days)[0]?.key ?? ''))
      setDirty(false)
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to load plan.')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    void load()
  }, [load])

  useEffect(() => {
    const refreshMedia = () => {
      void api.refreshCatalog().then(async (result) => {
        const exercises = (result.exercises ?? []) as CatalogExercise[]
        setCatalog(exercises)
        cacheSet('catalog-ex', exercises)
        await load()
      }).catch(() => undefined)
    }
    window.addEventListener('exercise-media-updated', refreshMedia)
    return () => window.removeEventListener('exercise-media-updated', refreshMedia)
  }, [load])

  const save = async () => {
    setSaving(true)
    setError(null)
    try {
      await api.savePlan(plan)
      setDirty(false)
      cacheSet('plan', plan)
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to save plan.')
    } finally {
      setSaving(false)
    }
  }

  // ---- immutable updaters -------------------------------------------------
  const mutateDay = (dayKey: string, fn: (d: Day) => Day) => {
    setPlan((p) => p.map((d) => (d.key === dayKey ? fn(d) : d)))
    setDirty(true)
  }
  const mutateSections = (dayKey: string, fn: (s: Section[]) => Section[]) =>
    mutateDay(dayKey, (d) => ({ ...d, sections: fn(d.sections) }))
  const mutateSection = (dayKey: string, sectionId: string, fn: (s: Section) => Section) =>
    mutateSections(dayKey, (secs) => secs.map((s) => (s.id === sectionId ? fn(s) : s)))

  const addSection = (dayKey: string, name = '') =>
    mutateSections(dayKey, (secs) => [...secs, { id: uid(), name, exercises: [] }])
  const renameSection = (dayKey: string, id: string, name: string) =>
    mutateSection(dayKey, id, (s) => ({ ...s, name }))
  const deleteSection = (dayKey: string, id: string) =>
    mutateSections(dayKey, (secs) => secs.filter((s) => s.id !== id))
  const moveSection = (dayKey: string, id: string, dir: -1 | 1) =>
    mutateSections(dayKey, (secs) => {
      const i = secs.indexOf(secs.find((s) => s.id === id)!)
      const j = i + dir
      if (i < 0 || j < 0 || j >= secs.length) return secs
      const copy = [...secs]
      ;[copy[i], copy[j]] = [copy[j], copy[i]]
      return copy
    })

  const deleteExercise = (dayKey: string, sectionId: string, exId: string) =>
    mutateSection(dayKey, sectionId, (s) => ({ ...s, exercises: s.exercises.filter((e) => e.id !== exId) }))
  const moveExercise = (dayKey: string, sectionId: string, exId: string, dir: -1 | 1) =>
    mutateSection(dayKey, sectionId, (s) => {
      const i = s.exercises.findIndex((e) => e.id === exId)
      const j = i + dir
      if (i < 0 || j < 0 || j >= s.exercises.length) return s
      const copy = [...s.exercises]
      ;[copy[i], copy[j]] = [copy[j], copy[i]]
      return { ...s, exercises: copy }
    })

  // commit the editor modal (handles move-between-sections)
  const commitEditor = (targetSectionId: string) => {
    if (!editor) return
    const { dayKey, draft, isNew } = editor
    setPlan((p) =>
      p.map((d) => {
        if (d.key !== dayKey) return d
        let sections = d.sections.map((s) => ({
          ...s,
          exercises: isNew ? s.exercises : s.exercises.filter((e) => e.id !== draft.id),
        }))
        sections = sections.map((s) => (s.id === targetSectionId ? { ...s, exercises: [...s.exercises, draft] } : s))
        return { ...d, sections }
      }),
    )
    setDirty(true)
    setEditor(null)
  }

  if (loading) return <PlanSkeleton />

  const day = plan.find((d) => d.key === active)

  return (
    <Stagger className="pb-24">
      <PageHeader
        title="Plan Builder"
        subtitle="Build your week: add sections, exercises, and images. Saved to your account."
        action={
          <div className="flex items-center gap-2">
            {dirty && <Badge tone="amber">Unsaved changes</Badge>}
            <Button variant="ghost" size="sm" icon="RotateCcw" onClick={() => void load()} disabled={saving}>Reload</Button>
            <Button variant="primary" size="md" icon="Save" onClick={() => void save()} disabled={saving || !dirty}>
              {saving ? 'Saving…' : 'Save'}
            </Button>
          </div>
        }
      />

      {error && (
        <div className="mb-4 rounded-xl border border-red-500/30 bg-red-500/10 px-4 py-2.5 text-sm text-red-300">{error}</div>
      )}

      {/* Day tabs */}
      <div className="mb-5 flex gap-1.5 overflow-x-auto pb-1">
        {orderDays(plan).map((d) => {
          const count = d.sections.reduce((n, s) => n + s.exercises.length, 0)
          return (
            <button
              key={d.key}
              onClick={() => setActive(d.key)}
              className={`flex shrink-0 flex-col items-center rounded-xl px-3.5 py-2 transition ${
                d.key === active
                  ? 'border border-lime/40 bg-lime/15 text-lime'
                  : 'glass-chip text-muted hover:text-white'
              }`}
            >
              <span className="text-xs font-semibold leading-tight">{/^day-/.test(d.key) ? `Day ${dayOrderIndex(d.key)}` : d.label.slice(0, 3)}</span>
              <span className="mt-0.5 text-[10px] leading-tight opacity-55">{d.isRest || count === 0 ? 'Rest' : `${count} exercises`}</span>
            </button>
          )
        })}
      </div>

      {day && (
        <Stagger className="space-y-4">
          {/* Day header (editable title/focus) */}
          <Card className="p-5">
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label="Day title">
                <Input value={day.title} onChange={(e) => mutateDay(day.key, (d) => ({ ...d, title: e.target.value }))} placeholder="e.g. Planche + Push" />
              </Field>
              <Field label="Focus">
                <Input value={day.focus} onChange={(e) => mutateDay(day.key, (d) => ({ ...d, focus: e.target.value }))} placeholder="What this day trains" />
              </Field>
            </div>
          </Card>

          {/* Sections */}
          {day.sections.length === 0 && (
            <Card className="p-8">
              <EmptyState icon="Layers" title="No sections yet" description="Add a section like Warm-up, Skill or Core to start building this day."
                action={
                  <div className="flex flex-col items-center gap-3">
                    <Button variant="primary" size="sm" icon="Plus" onClick={() => addSection(day.key)}>Add section</Button>
                    <div className="flex flex-wrap items-center justify-center gap-1.5">
                      {SECTION_SUGGESTIONS.slice(0, 6).map((n) => (
                        <button key={n} onClick={() => addSection(day.key, n)}
                          className="rounded-full border border-line-strong bg-ink-700 px-2.5 py-1 text-xs text-muted transition hover:border-lime/40 hover:text-lime">
                          + {n}
                        </button>
                      ))}
                    </div>
                  </div>
                } />
            </Card>
          )}

          {day.sections.map((s, si) => (
            <Card key={s.id} className="overflow-hidden">
              <div className="flex items-center gap-2 border-b border-line px-4 py-3">
                <Icons.Layers size={16} className="shrink-0 text-lime" />
                <input
                  value={s.name}
                  onChange={(e) => renameSection(day.key, s.id, e.target.value)}
                  placeholder="Section name — pick or type"
                  aria-label="Section name"
                  list="plan-section-names"
                  autoComplete="off"
                  className="min-w-0 flex-1 rounded-md border border-transparent bg-transparent px-2 py-1 text-sm font-semibold text-white outline-none transition placeholder:text-muted-soft hover:border-line-strong hover:bg-ink-600 focus:border-lime/50 focus:bg-ink-600"
                />
                <Icons.Pencil size={13} className="shrink-0 text-muted-soft" />
                <span className="text-[11px] text-muted-soft">{s.exercises.length} ex</span>
                <button title="Move up" disabled={si === 0} onClick={() => moveSection(day.key, s.id, -1)} className="rounded p-1 text-muted hover:text-white disabled:opacity-25"><Icons.ChevronUp size={16} /></button>
                <button title="Move down" disabled={si === day.sections.length - 1} onClick={() => moveSection(day.key, s.id, 1)} className="rounded p-1 text-muted hover:text-white disabled:opacity-25"><Icons.ChevronDown size={16} /></button>
                <button title="Delete section" onClick={() => deleteSection(day.key, s.id)} className="rounded p-1 text-muted hover:text-red-300"><Icons.Trash2 size={16} /></button>
              </div>

              <div className="divide-y divide-line">
                {s.exercises.map((ex, ei) => (
                  <div key={ex.id} className="flex items-center gap-3 px-4 py-2.5">
                    <ExerciseMedia media={planExerciseVisualMedia(ex)} title={ex.name || 'Exercise'} movementPattern={ex.movementPattern} compact className="h-11 w-11 shrink-0 rounded-lg border border-line" />
                    <div className="min-w-0 flex-1">
                      <div className="truncate text-sm font-medium text-white">{ex.name || 'Untitled exercise'}</div>
                      <div className="mt-0.5 flex items-center gap-1.5 text-[11px] text-muted">
                        <span>{ex.sets} × {ex.metric === 'reps' || ex.metric === 'distance' ? (ex.reps || '—') : (ex.holdSeconds || '—')}</span>
                        <span className="text-muted-soft">•</span>
                        <Icons.Clock size={11} /> {ex.restSeconds}s
                        {ex.skillTag && <Badge tone="lime" className="ml-1">{SKILL_LIBRARY.find((s) => s.id === ex.skillTag)?.name ?? ex.skillTag}</Badge>}
                      </div>
                    </div>
                    <button title="Move up" disabled={ei === 0} onClick={() => moveExercise(day.key, s.id, ex.id, -1)} className="rounded p-1 text-muted hover:text-white disabled:opacity-25"><Icons.ChevronUp size={15} /></button>
                    <button title="Move down" disabled={ei === s.exercises.length - 1} onClick={() => moveExercise(day.key, s.id, ex.id, 1)} className="rounded p-1 text-muted hover:text-white disabled:opacity-25"><Icons.ChevronDown size={15} /></button>
                    <button title="Edit" onClick={() => setEditor({ dayKey: day.key, sectionId: s.id, draft: { ...ex }, isNew: false })} className="rounded p-1 text-muted hover:text-lime"><Icons.Pencil size={15} /></button>
                    <button title="Delete" onClick={() => deleteExercise(day.key, s.id, ex.id)} className="rounded p-1 text-muted hover:text-red-300"><Icons.Trash2 size={15} /></button>
                  </div>
                ))}
                {s.exercises.length === 0 && (
                  <div className="px-4 py-3 text-xs text-muted-soft">No exercises in this section yet.</div>
                )}
              </div>

              <div className="border-t border-line px-4 py-2.5">
                <Button variant="ghost" size="sm" icon="Plus"
                  onClick={() => setEditor({ dayKey: day.key, sectionId: s.id, draft: blankExercise(), isNew: true })}>
                  Add exercise
                </Button>
              </div>
            </Card>
          ))}

          {day.sections.length > 0 && (
            <div className="space-y-2.5">
              <Button variant="outline" size="md" icon="Plus" onClick={() => addSection(day.key)}>Add section</Button>
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="text-[11px] font-medium uppercase tracking-wide text-muted-soft">Quick add:</span>
                {SECTION_SUGGESTIONS.filter((n) => !day.sections.some((s) => s.name.toLowerCase() === n.toLowerCase())).slice(0, 7).map((n) => (
                  <button key={n} onClick={() => addSection(day.key, n)}
                    className="rounded-full border border-line-strong bg-ink-700 px-2.5 py-1 text-xs text-muted transition hover:border-lime/40 hover:text-lime">
                    + {n}
                  </button>
                ))}
              </div>
            </div>
          )}
        </Stagger>
      )}

      {/* Shared suggestion list for every section-name input */}
      <datalist id="plan-section-names">
        {sectionSuggestions.map((n) => <option key={n} value={n} />)}
      </datalist>

      {editor && (
        <ExerciseEditor
          editor={editor}
          sections={plan.find((d) => d.key === editor.dayKey)?.sections ?? []}
          catalog={catalog}
          onChange={(draft) => setEditor((e) => (e ? { ...e, draft } : e))}
          onClose={() => setEditor(null)}
          onSave={commitEditor}
        />
      )}
    </Stagger>
  )
}

// ---------------------------------------------------------------------------
// Exercise editor modal (fields + image upload + section picker)
// ---------------------------------------------------------------------------
const METRIC_LABEL: Record<Metric, string> = { reps: 'Reps', hold: 'Hold', duration: 'Duration', distance: 'Distance' }

function ExerciseEditor({
  editor, sections, catalog, onChange, onClose, onSave,
}: {
  editor: { dayKey: string; sectionId: string; draft: Exercise; isNew: boolean }
  sections: Section[]
  catalog: CatalogExercise[]
  onChange: (draft: Exercise) => void
  onClose: () => void
  onSave: (targetSectionId: string) => void
}) {
  const { draft } = editor
  const [targetSection, setTargetSection] = useState(editor.sectionId)
  const [uploading, setUploading] = useState(false)
  const [uploadErr, setUploadErr] = useState<string | null>(null)
  const [sugOpen, setSugOpen] = useState(false)
  const fileRef = useRef<HTMLInputElement>(null)
  const set = (patch: Partial<Exercise>) => onChange({ ...draft, ...patch })
  const isHold = draft.metric === 'hold' || draft.metric === 'duration'

  // Library = trackable benchmarks first, then the catalog (deduped by name).
  const pool = useMemo(() => {
    const seen = new Set<string>()
    const out: CatalogExercise[] = []
    for (const c of [...BENCHMARK_EXERCISES, ...catalog]) {
      const k = c.name.trim().toLowerCase()
      if (k && !seen.has(k)) { seen.add(k); out.push(c) }
    }
    return out
  }, [catalog])
  const q = draft.name.trim().toLowerCase()
  const matches = (q ? pool.filter((c) => [
    c.name, c.category ?? '', ...(c.categories ?? []), c.difficulty ?? '',
    ...(c.equipment ?? []), ...(c.primary_muscles ?? []), ...(c.skill_tags ?? []),
  ].some((value) => value.toLowerCase().includes(q))) : pool).slice(0, 14)

  // Picking a library exercise fills the name AND sensible defaults, so it maps
  // cleanly during the workout + progress tracking.
  const pickCatalog = (c: CatalogExercise) => {
    const m = c.metric
    onChange({
      ...draft,
      name: c.name,
      metric: m,
      sets: c.default_sets || draft.sets || 3,
      reps: m === 'reps' || m === 'distance' ? (c.default_reps ?? '') : draft.reps,
      holdSeconds: m === 'hold' || m === 'duration' ? (c.default_hold ?? '') : draft.holdSeconds,
      restSeconds: c.rest_seconds ?? draft.restSeconds,
      notes: c.notes ?? draft.notes,
      skillTag: c.skill_tag ?? c.skill_tags?.[0] ?? draft.skillTag,
    })
    setSugOpen(false)
  }

  const onFile = async (file: File) => {
    setUploading(true)
    setUploadErr(null)
    try {
      const { url } = await api.uploadExerciseImage(file)
      set({ imageUrl: url })
    } catch (e) {
      setUploadErr(e instanceof Error ? e.message : 'Upload failed.')
    } finally {
      setUploading(false)
    }
  }

  return (
    <Modal
      open
      onClose={onClose}
      title={editor.isNew ? 'Add exercise' : 'Edit exercise'}
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>Cancel</Button>
          <Button variant="primary" icon="Check" disabled={!draft.name.trim()} onClick={() => onSave(targetSection)}>Save exercise</Button>
        </>
      }
    >
      <div className="space-y-3">
        <Field label="Name" hint="Pick from the library to auto-fill the details, or just type your own.">
          <div className="relative">
            <Input
              value={draft.name}
              onChange={(e) => { set({ name: e.target.value }); setSugOpen(true) }}
              onFocus={() => setSugOpen(true)}
              onBlur={() => setTimeout(() => setSugOpen(false), 150)}
              placeholder="e.g. Pull-ups, Dips, Running…"
              autoComplete="off"
              autoFocus
            />
            {sugOpen && matches.length > 0 && (
              <div className="absolute left-0 right-0 top-full z-20 mt-1 max-h-60 overflow-y-auto rounded-xl border border-line-strong bg-ink-700 shadow-card">
                <div className="sticky top-0 border-b border-line bg-ink-700 px-3 py-1.5 text-[10px] font-semibold uppercase tracking-wide text-muted-soft">
                  Exercise library
                </div>
                {matches.map((c) => {
                  const target = c.metric === 'hold' || c.metric === 'duration' ? (c.default_hold ? `${c.default_hold}s` : '') : (c.default_reps ?? '')
                  return (
                    <button
                      key={c.id}
                      type="button"
                      onMouseDown={(e) => e.preventDefault()}
                      onClick={() => pickCatalog(c)}
                      className="flex w-full items-center gap-2 px-3 py-2 text-left text-sm text-white transition hover:bg-ink-600"
                    >
                      <Icons.Dumbbell size={14} className="shrink-0 text-lime" />
                      <span className="min-w-0 flex-1 truncate">
                        <span className="block truncate">{c.name}</span>
                        {(c.categories?.[0] ?? c.category ?? c.difficulty) && <span className="mt-0.5 block truncate text-[10px] text-muted-soft">{c.categories?.[0] ?? c.category}{c.difficulty ? ` · ${c.difficulty}` : ''}</span>}
                      </span>
                      <span className="shrink-0 text-[11px] text-muted-soft">{METRIC_LABEL[c.metric]}{target ? ` · ${target}` : ''}</span>
                    </button>
                  )
                })}
              </div>
            )}
          </div>
        </Field>

        <div className="grid grid-cols-2 gap-3">
          <Field label="Type">
            <Select value={draft.metric} onChange={(e) => set({ metric: e.target.value as Metric })}>
              <option value="reps">Reps</option>
              <option value="hold">Hold (sec)</option>
              <option value="duration">Duration (sec)</option>
              <option value="distance">Distance</option>
            </Select>
          </Field>
          <Field label="Sets">
            <Input type="number" min={1} value={draft.sets} onChange={(e) => set({ sets: Number(e.target.value) || 1 })} />
          </Field>
        </div>

        <div className="grid grid-cols-2 gap-3">
          {isHold ? (
            <Field label="Hold / duration (sec)">
              <Input value={draft.holdSeconds ?? ''} onChange={(e) => set({ holdSeconds: e.target.value })} placeholder="e.g. 12-20" />
            </Field>
          ) : (
            <Field label={draft.metric === 'distance' ? 'Distance' : 'Reps'}>
              <Input value={draft.reps ?? ''} onChange={(e) => set({ reps: e.target.value })} placeholder="e.g. 6-8" />
            </Field>
          )}
          <Field label="Rest (sec)">
            <Input type="number" min={0} value={draft.restSeconds} onChange={(e) => set({ restSeconds: Number(e.target.value) || 0 })} />
          </Field>
        </div>

        <div className="grid grid-cols-2 gap-3">
          <Field label="Section">
            <Select value={targetSection} onChange={(e) => setTargetSection(e.target.value)}>
              {sections.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
            </Select>
          </Field>
          <Field label="Develops skill" hint="Links this exercise to a Skills Lab skill">
            <Select value={draft.skillTag ?? ''} onChange={(e) => set({ skillTag: e.target.value || undefined })}>
              <option value="">None</option>
              {draft.skillTag && !SKILL_LIBRARY.some((s) => s.id === draft.skillTag) && <option value={draft.skillTag}>{draft.skillTag}</option>}
              {SKILL_LIBRARY.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
            </Select>
          </Field>
        </div>

        <Field label="Notes" hint="Optional cue or instruction">
          <Textarea value={draft.notes ?? ''} onChange={(e) => set({ notes: e.target.value })} placeholder="Keep hips level, protract…" />
        </Field>

        {/* Image upload */}
        <Field label="Image" hint="JPG, PNG, WebP or GIF · up to 5 MB">
          <div className="flex items-center gap-3">
            <div className="h-16 w-16 shrink-0 overflow-hidden rounded-xl border border-line bg-ink-600">
              {draft.imageUrl ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={draft.imageUrl} alt="" className="h-full w-full object-cover" />
              ) : (
                <span className="flex h-full w-full items-center justify-center text-muted-soft"><Icons.Dumbbell size={20} /></span>
              )}
            </div>
            <div className="flex flex-col gap-2">
              <input ref={fileRef} type="file" accept="image/*" className="hidden"
                onChange={(e) => { const f = e.target.files?.[0]; if (f) void onFile(f); e.target.value = '' }} />
              <Button variant="secondary" size="sm" icon="Upload" disabled={uploading} onClick={() => fileRef.current?.click()}>
                {uploading ? 'Uploading…' : draft.imageUrl ? 'Replace image' : 'Upload image'}
              </Button>
              {draft.imageUrl && (
                <button onClick={() => set({ imageUrl: undefined })} className="text-left text-[11px] text-muted hover:text-red-300">Remove image</button>
              )}
            </div>
          </div>
          {uploadErr && <div className="mt-1 text-[11px] text-red-300">{uploadErr}</div>}
        </Field>
      </div>
    </Modal>
  )
}
