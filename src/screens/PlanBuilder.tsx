'use client'

// ============================================================================
// Plan Builder — the editable weekly split, backed by the /api/plan endpoints.
// Day → sections → exercises, all fully editable, with per-exercise image
// uploads to Supabase Storage. This screen talks to the backend directly
// (not the legacy Zustand store).
// ============================================================================
import { useCallback, useEffect, useRef, useState } from 'react'
import { api } from '@/lib/api/client'
import { cacheGet, cacheSet, cacheHas } from '@/lib/cache'
import { Icons } from '@/components/icons'
import {
  Button, Card, Modal, Input, Textarea, Select, Field, Badge, EmptyState, PageHeader, PageSkeleton,
} from '@/components/ui'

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
}
interface Section { id: string; name: string; exercises: Exercise[] }
interface Day { key: string; label: string; title: string; focus: string; isRest: boolean; sections: Section[] }

const DAY_ORDER = ['monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday', 'sunday']
const uid = () =>
  typeof crypto !== 'undefined' && crypto.randomUUID ? crypto.randomUUID() : Math.random().toString(36).slice(2)

const blankExercise = (): Exercise => ({ id: uid(), name: '', metric: 'reps', sets: 3, reps: '', restSeconds: 90 })

export default function PlanBuilder() {
  const [plan, setPlan] = useState<Day[]>(() => cacheGet<Day[]>('plan') ?? [])
  const [active, setActive] = useState<string>('monday')
  const [loading, setLoading] = useState(() => !cacheHas('plan'))
  const [saving, setSaving] = useState(false)
  const [dirty, setDirty] = useState(false)
  const [error, setError] = useState<string | null>(null)

  // exercise editor modal
  const [editor, setEditor] = useState<{ dayKey: string; sectionId: string; draft: Exercise; isNew: boolean } | null>(null)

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
      setActive((cur) => (days.some((d) => d.key === cur) ? cur : days[0]?.key ?? 'monday'))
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

  const addSection = (dayKey: string) =>
    mutateSections(dayKey, (secs) => [...secs, { id: uid(), name: 'New section', exercises: [] }])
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

  if (loading) return <PageSkeleton chips={7} cards={3} columns={1} />

  const day = plan.find((d) => d.key === active)

  return (
    <div className="animate-fade-in pb-24">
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
        {[...plan].sort((a, b) => DAY_ORDER.indexOf(a.key) - DAY_ORDER.indexOf(b.key)).map((d) => (
          <button
            key={d.key}
            onClick={() => setActive(d.key)}
            className={`shrink-0 rounded-xl border px-3.5 py-2 text-xs font-semibold transition ${
              d.key === active
                ? 'border-lime/40 bg-lime/15 text-lime'
                : 'border-line bg-ink-700 text-muted hover:text-white'
            }`}
          >
            {d.label.slice(0, 3)}
            <span className="ml-1.5 text-[10px] opacity-60">{d.sections.reduce((n, s) => n + s.exercises.length, 0)}</span>
          </button>
        ))}
      </div>

      {day && (
        <div className="space-y-4">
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
                action={<Button variant="primary" size="sm" icon="Plus" onClick={() => addSection(day.key)}>Add section</Button>} />
            </Card>
          )}

          {day.sections.map((s, si) => (
            <Card key={s.id} className="overflow-hidden">
              <div className="flex items-center gap-2 border-b border-line px-4 py-3">
                <Icons.Layers size={16} className="shrink-0 text-lime" />
                <input
                  value={s.name}
                  onChange={(e) => renameSection(day.key, s.id, e.target.value)}
                  placeholder="Section name"
                  aria-label="Section name"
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
                    <div className="h-11 w-11 shrink-0 overflow-hidden rounded-lg border border-line bg-ink-600">
                      {ex.imageUrl ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img src={ex.imageUrl} alt="" className="h-full w-full object-cover" />
                      ) : (
                        <span className="flex h-full w-full items-center justify-center text-muted-soft"><Icons.Dumbbell size={16} /></span>
                      )}
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="truncate text-sm font-medium text-white">{ex.name || 'Untitled exercise'}</div>
                      <div className="mt-0.5 flex items-center gap-1.5 text-[11px] text-muted">
                        <span>{ex.sets} × {ex.metric === 'reps' || ex.metric === 'distance' ? (ex.reps || '—') : (ex.holdSeconds || '—')}</span>
                        <span className="text-muted-soft">•</span>
                        <Icons.Clock size={11} /> {ex.restSeconds}s
                        {ex.skillTag && <Badge tone="lime" className="ml-1">{ex.skillTag}</Badge>}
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
            <Button variant="outline" size="md" icon="Plus" onClick={() => addSection(day.key)}>Add section</Button>
          )}
        </div>
      )}

      {editor && (
        <ExerciseEditor
          editor={editor}
          sections={plan.find((d) => d.key === editor.dayKey)?.sections ?? []}
          onChange={(draft) => setEditor((e) => (e ? { ...e, draft } : e))}
          onClose={() => setEditor(null)}
          onSave={commitEditor}
        />
      )}
    </div>
  )
}

// ---------------------------------------------------------------------------
// Exercise editor modal (fields + image upload + section picker)
// ---------------------------------------------------------------------------
function ExerciseEditor({
  editor, sections, onChange, onClose, onSave,
}: {
  editor: { dayKey: string; sectionId: string; draft: Exercise; isNew: boolean }
  sections: Section[]
  onChange: (draft: Exercise) => void
  onClose: () => void
  onSave: (targetSectionId: string) => void
}) {
  const { draft } = editor
  const [targetSection, setTargetSection] = useState(editor.sectionId)
  const [uploading, setUploading] = useState(false)
  const [uploadErr, setUploadErr] = useState<string | null>(null)
  const fileRef = useRef<HTMLInputElement>(null)
  const set = (patch: Partial<Exercise>) => onChange({ ...draft, ...patch })
  const isHold = draft.metric === 'hold' || draft.metric === 'duration'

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
        <Field label="Name">
          <Input value={draft.name} onChange={(e) => set({ name: e.target.value })} placeholder="e.g. Planche leans" autoFocus />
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

        <Field label="Section">
          <Select value={targetSection} onChange={(e) => setTargetSection(e.target.value)}>
            {sections.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
          </Select>
        </Field>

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
