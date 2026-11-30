'use client'

// ============================================================================
// Nutrition — backend-driven (/api/nutrition + /api/catalog). Calories ring,
// macro bars, hydration, today's meals, a log-food form and quick-add chips.
// Targets edited via a modal. Changes persist to the backend.
// ============================================================================
import { useCallback, useEffect, useMemo, useState } from 'react'
import { api } from '@/lib/api/client'
import { cacheGet, cacheSet, cacheHas } from '@/lib/cache'
import { Icons } from '@/components/icons'
import {
  Card, CardHeader, Button, Input, Select, Field, Badge, Modal, EmptyState,
  RingProgress, ProgressBar, PageHeader,
} from '@/components/ui'
import { Stagger } from '@/components/motion'
import { NutritionSkeleton } from '@/components/skeletons'
import { toast } from '@/components/Toast'
import { todayISO } from '@/lib/utils'

const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1)
const MEALS = [
  { v: 'breakfast', l: 'Breakfast' }, { v: 'midmorning', l: 'Mid-morning' }, { v: 'lunch', l: 'Lunch' },
  { v: 'preworkout', l: 'Pre-workout' }, { v: 'postworkout', l: 'Post-workout' }, { v: 'dinner', l: 'Dinner' }, { v: 'snack', l: 'Snack' },
]

interface Targets { calories: number; proteinG: number; carbsG: number; fatG: number; waterMl: number }
interface Meal { id: string; date: string; meal: string; foodId?: string; foodName: string; quantity: number; calories: number; proteinG: number; carbsG: number; fatG: number }
interface QFood { id: string; name: string; calories: number; protein_g: number; carbs_g: number; fat_g: number; is_quick: boolean }

export default function Nutrition() {
  const today = todayISO()
  const nc = cacheGet<{ targets: Targets; meals: Meal[]; water: number; quick: QFood[] }>('nutrition')
  const [targets, setTargets] = useState<Targets | null>(nc?.targets ?? null)
  const [meals, setMeals] = useState<Meal[]>(nc?.meals ?? [])
  const [water, setWaterMl] = useState(nc?.water ?? 0)
  const [quick, setQuick] = useState<QFood[]>(nc?.quick ?? [])
  const [loading, setLoading] = useState(!cacheHas('nutrition'))
  const [editOpen, setEditOpen] = useState(false)
  const [draft, setDraft] = useState<Targets>({ calories: 2800, proteinG: 140, carbsG: 350, fatG: 70, waterMl: 3000 })
  const [form, setForm] = useState({ meal: 'breakfast', name: '', k: '', p: '', c: '', f: '' })

  const load = useCallback(async () => {
    try {
      const [n, cat] = await Promise.all([api.getNutrition(), api.catalog()])
      const t = (n.targets as Targets) ?? { calories: 2800, proteinG: 140, carbsG: 350, fatG: 70, waterMl: 3000 }
      const mealsArr = (n.meals ?? []) as Meal[]
      const waterMl = ((n.water ?? []) as { date: string; ml: number }[]).find((w) => w.date === today)?.ml ?? 0
      const quickArr = ((cat.foods ?? []) as QFood[]).filter((f) => f.is_quick)
      setTargets(t); setDraft(t); setMeals(mealsArr); setWaterMl(waterMl); setQuick(quickArr)
      cacheSet('nutrition', { targets: t, meals: mealsArr, water: waterMl, quick: quickArr })
    } catch (e) { toast.error(e instanceof Error ? e.message : 'Failed to load nutrition') }
    finally { setLoading(false) }
  }, [today])
  useEffect(() => { void load() }, [load])

  const todayMeals = useMemo(() => meals.filter((m) => m.date === today), [meals, today])
  const tot = todayMeals.reduce((a, m) => ({ k: a.k + m.calories, p: a.p + m.proteinG, c: a.c + m.carbsG, f: a.f + m.fatG }), { k: 0, p: 0, c: 0, f: 0 })

  if (loading || !targets) return <NutritionSkeleton />

  const T = targets
  const pct = Math.min(100, Math.round((tot.k / (T.calories || 1)) * 100))
  const left = Math.max(0, Math.round(T.calories - tot.k))
  const glasses = Math.max(1, Math.round(T.waterMl / 250))
  const filled = Math.round(water / 250)
  const macros: [string, number, number, 'blue' | 'lime' | 'amber'][] = [
    ['Protein', Math.round(tot.p), T.proteinG, 'amber'],
    ['Carbs', Math.round(tot.c), T.carbsG, 'blue'],
    ['Fats', Math.round(tot.f), T.fatG, 'lime'],
  ]

  const addMeal = async (payload: Omit<Meal, 'id' | 'date' | 'quantity'> & { quantity?: number }) => {
    const optimistic: Meal = { id: `tmp-${Date.now()}`, date: today, quantity: 1, ...payload }
    setMeals((m) => [optimistic, ...m])
    try {
      const res = await api.addMeal({ ...payload, date: today, quantity: payload.quantity ?? 1 })
      setMeals((m) => m.map((x) => (x.id === optimistic.id ? { ...x, id: res.id } : x)))
    } catch (e) { setMeals((m) => m.filter((x) => x.id !== optimistic.id)); toast.error(e instanceof Error ? e.message : 'Add failed') }
  }
  const removeMeal = async (id: string) => {
    const prev = meals
    setMeals((m) => m.filter((x) => x.id !== id))
    try { await api.deleteMeal(id) } catch { setMeals(prev); toast.error('Delete failed') }
  }
  const setWater = async (ml: number) => {
    setWaterMl(ml)
    try { await api.saveWater({ date: today, ml }) } catch { toast.error('Could not save water') }
  }
  const saveTargets = async () => {
    setTargets(draft); setEditOpen(false)
    try { await api.saveTargets(draft); toast.success('Targets updated') } catch { toast.error('Could not save targets') }
  }

  const submit = (e: React.FormEvent) => {
    e.preventDefault()
    if (!form.name.trim()) return toast.error('Enter a food name')
    void addMeal({ meal: form.meal, foodName: form.name.trim(), calories: Number(form.k) || 0, proteinG: Number(form.p) || 0, carbsG: Number(form.c) || 0, fatG: Number(form.f) || 0 })
    setForm({ meal: form.meal, name: '', k: '', p: '', c: '', f: '' })
    toast.success('Meal added')
  }

  return (
    <Stagger className="pb-16">
      <PageHeader title="Nutrition" subtitle="Log meals, track macros and water." action={<Button variant="outline" size="sm" icon="Pencil" onClick={() => { setDraft(T); setEditOpen(true) }}>Edit targets</Button>} />

      {/* top row */}
      <div className="grid gap-4 lg:grid-cols-3">
        <Card className="flex flex-col items-center p-5 text-center">
          <CardHeader title="Calories today" icon="Flame" className="w-full px-0 pt-0" />
          <div className="my-3"><RingProgress value={tot.k} max={T.calories} size={150} stroke={12} label={Math.round(tot.k).toLocaleString()} sublabel={`of ${T.calories.toLocaleString()}`} /></div>
          <p className="text-sm text-muted"><b className="text-white">{left.toLocaleString()} kcal</b> remaining · {pct >= 85 ? 'on track' : 'keep eating'}</p>
        </Card>

        <Card className="p-5">
          <CardHeader title="Macros" icon="Soup" className="px-0 pt-0" />
          <div className="mt-4 space-y-3.5">
            {macros.map(([label, val, tgt, tone]) => (
              <div key={label}>
                <div className="mb-1 flex items-center justify-between text-xs">
                  <span className="font-medium text-white">{label}</span>
                  <span className="text-muted">{val} / {tgt} g</span>
                </div>
                <ProgressBar value={val} max={tgt} tone={tone} />
              </div>
            ))}
          </div>
        </Card>

        <Card className="p-5">
          <CardHeader title="Hydration" subtitle={`${(water / 1000).toFixed(1)} / ${(T.waterMl / 1000).toFixed(1)} L`} icon="Droplet" className="px-0 pt-0" />
          <div className="mt-4 flex flex-wrap gap-2">
            {Array.from({ length: glasses }).map((_, i) => (
              <button key={i} onClick={() => setWater(water === (i + 1) * 250 ? i * 250 : (i + 1) * 250)} aria-label={`Set water to ${(i + 1) * 250} ml`}
                className={`flex h-9 w-9 items-center justify-center rounded-lg border transition ${i < filled ? 'border-sky-500/50 bg-sky-500/20 text-sky-300' : 'border-line bg-ink-600 text-muted-soft hover:border-sky-500/40'}`}>
                <Icons.Droplet size={16} />
              </button>
            ))}
          </div>
          <p className="mt-3 text-[11px] text-muted-soft">Each drop = 250 ml. Tap to set.</p>
        </Card>
      </div>

      {/* bottom */}
      <div className="mt-4 grid gap-4 lg:grid-cols-2">
        <Card className="p-5">
          <CardHeader title="Today's meals" subtitle={`${todayMeals.length} logged`} icon="ClipboardList" className="px-0 pt-0" />
          {todayMeals.length === 0 ? (
            <div className="mt-2"><EmptyState icon="Soup" title="Nothing logged yet" description="Add a meal or use a quick-add below." /></div>
          ) : (
            <ul className="mt-4 space-y-1.5">
              {todayMeals.map((m) => (
                <li key={m.id} className="flex items-center gap-3 rounded-xl border border-line px-3 py-2.5">
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2">
                      <Badge tone="muted">{cap(m.meal)}</Badge>
                      <span className="truncate text-sm font-medium text-white">{m.foodName}</span>
                    </div>
                    <div className="mt-1 flex gap-3 text-[11px] text-muted">
                      <span>{Math.round(m.calories)} kcal</span><span>P {m.proteinG}</span><span>C {m.carbsG}</span><span>F {m.fatG}</span>
                    </div>
                  </div>
                  <button onClick={() => removeMeal(m.id)} aria-label="Delete meal" className="rounded-lg p-1.5 text-muted hover:text-red-300"><Icons.Trash2 size={16} /></button>
                </li>
              ))}
            </ul>
          )}
        </Card>

        <Card className="p-5">
          <CardHeader title="Log food" icon="Plus" className="px-0 pt-0" />
          <form onSubmit={submit} className="mt-4 grid grid-cols-2 gap-3">
            <Field label="Meal"><Select value={form.meal} onChange={(e) => setForm({ ...form, meal: e.target.value })}>{MEALS.map((m) => <option key={m.v} value={m.v}>{m.l}</option>)}</Select></Field>
            <Field label="Food"><Input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder="e.g. Rajma chawal" /></Field>
            <Field label="Calories"><Input type="number" min={0} value={form.k} onChange={(e) => setForm({ ...form, k: e.target.value })} placeholder="0" /></Field>
            <Field label="Protein (g)"><Input type="number" min={0} value={form.p} onChange={(e) => setForm({ ...form, p: e.target.value })} placeholder="0" /></Field>
            <Field label="Carbs (g)"><Input type="number" min={0} value={form.c} onChange={(e) => setForm({ ...form, c: e.target.value })} placeholder="0" /></Field>
            <Field label="Fats (g)"><Input type="number" min={0} value={form.f} onChange={(e) => setForm({ ...form, f: e.target.value })} placeholder="0" /></Field>
            <Button type="submit" variant="primary" icon="Plus" className="col-span-2">Add meal</Button>
          </form>

          <h4 className="mt-5 mb-2 text-xs font-semibold uppercase tracking-wide text-muted">Quick add</h4>
          <div className="flex flex-wrap gap-2">
            {quick.map((f) => (
              <button key={f.id} onClick={() => { void addMeal({ meal: 'snack', foodId: f.id, foodName: f.name, calories: f.calories, proteinG: f.protein_g, carbsG: f.carbs_g, fatG: f.fat_g }); toast.success('Added ' + f.name) }}
                className="inline-flex items-center gap-1.5 rounded-full border border-line bg-ink-600 px-3 py-1.5 text-xs font-medium text-white transition hover:border-lime/40 hover:text-lime">
                <Icons.Plus size={13} /> {f.name}
              </button>
            ))}
          </div>
        </Card>
      </div>

      <Modal open={editOpen} onClose={() => setEditOpen(false)} title="Edit daily targets"
        footer={<><Button variant="ghost" onClick={() => setEditOpen(false)}>Cancel</Button><Button variant="primary" icon="Check" onClick={() => void saveTargets()}>Save targets</Button></>}>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Calories (kcal)"><Input type="number" min={0} value={draft.calories} onChange={(e) => setDraft({ ...draft, calories: Number(e.target.value) || 0 })} /></Field>
          <Field label="Water (ml)"><Input type="number" min={0} value={draft.waterMl} onChange={(e) => setDraft({ ...draft, waterMl: Number(e.target.value) || 0 })} /></Field>
          <Field label="Protein (g)"><Input type="number" min={0} value={draft.proteinG} onChange={(e) => setDraft({ ...draft, proteinG: Number(e.target.value) || 0 })} /></Field>
          <Field label="Carbs (g)"><Input type="number" min={0} value={draft.carbsG} onChange={(e) => setDraft({ ...draft, carbsG: Number(e.target.value) || 0 })} /></Field>
          <Field label="Fats (g)"><Input type="number" min={0} value={draft.fatG} onChange={(e) => setDraft({ ...draft, fatG: Number(e.target.value) || 0 })} /></Field>
        </div>
      </Modal>
    </Stagger>
  )
}
