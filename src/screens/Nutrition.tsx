'use client'

import { useMemo, useState } from 'react'
import { Icons } from '@/components/icons'
import { useStore } from '@/store/useStore'
import { Card, CardHeader, Button, Badge, Input, Select, Field, PageHeader, Modal, RingProgress } from '@/components/ui'
import { toast } from '@/components/Toast'
import { nutritionForDate, waterForDate } from '@/lib/selectors'
import { avg, daysAgoISO, round, todayISO } from '@/lib/utils'
import type { Food, MealType } from '@/store/types'

const MEALS: { key: MealType; label: string; icon: keyof typeof Icons }[] = [
  { key: 'breakfast', label: 'Breakfast', icon: 'Sunrise' },
  { key: 'midmorning', label: 'Mid-morning', icon: 'Coffee' },
  { key: 'lunch', label: 'Lunch', icon: 'Soup' },
  { key: 'preworkout', label: 'Pre-workout', icon: 'Zap' },
  { key: 'postworkout', label: 'Post-workout', icon: 'Dumbbell' },
  { key: 'dinner', label: 'Dinner', icon: 'Moon' },
  { key: 'snack', label: 'Snack', icon: 'Cookie' },
]

const SAMPLE_PLAN: { meal: string; items: string }[] = [
  { meal: 'Breakfast', items: 'Eggs or paneer/tofu · Oats + milk · Banana' },
  { meal: 'Mid-morning', items: 'Curd · Fruit · Roasted chana' },
  { meal: 'Lunch', items: 'Dal / rajma / chole · Rice or roti · Vegetables · Curd' },
  { meal: 'Pre-workout', items: 'Banana · Milk or curd · Toast' },
  { meal: 'Post-workout', items: 'Protein-rich food or whey · Fruit' },
  { meal: 'Dinner', items: 'Paneer / chicken / eggs / soy / tofu · Roti or rice · Vegetables' },
]

export default function Nutrition() {
  const state = useStore()
  const { deleteMeal, setWater } = useStore()
  const [date, setDate] = useState(todayISO())
  const [addFor, setAddFor] = useState<MealType | null>(null)
  const [showFoods, setShowFoods] = useState(false)
  const [showTargets, setShowTargets] = useState(false)

  const totals = nutritionForDate(state, date)
  const t = state.nutritionTargets
  const water = waterForDate(state, date)
  const dayMeals = state.meals.filter((m) => m.date === date)

  const weekAvg = useMemo(() => {
    const cutoff = daysAgoISO(6)
    const days: Record<string, { cal: number }> = {}
    for (const m of state.meals) {
      if (m.date < cutoff) continue
      days[m.date] = days[m.date] || { cal: 0 }
      days[m.date].cal += m.calories
    }
    const vals = Object.values(days).map((d) => d.cal)
    return { avgCal: round(avg(vals)), loggedDays: vals.length }
  }, [state.meals])

  return (
    <div className="animate-fade-in space-y-6">
      <PageHeader
        title="Nutrition"
        subtitle="Fuel the work. Targets are editable; totals reflect only logged food."
        action={
          <div className="flex gap-2">
            <Button variant="outline" icon="Database" onClick={() => setShowFoods(true)}>Foods</Button>
            <Button variant="outline" icon="Target" onClick={() => setShowTargets(true)}>Targets</Button>
          </div>
        }
      />

      <div className="flex items-center gap-3">
        <Field label="Date">
          <Input type="date" value={date} max={todayISO()} onChange={(e) => setDate(e.target.value)} className="w-auto" />
        </Field>
      </div>

      {/* Rings */}
      <Card className="p-6">
        <div className="flex flex-col items-center gap-6 lg:flex-row lg:justify-around">
          <RingProgress value={totals.calories} max={t.calories} size={150} stroke={12} color="#80F02A" label={`${Math.round(totals.calories)}`} sublabel={`/ ${t.calories} kcal`} />
          <div className="grid grid-cols-3 gap-5">
            <MacroRing label="Protein" value={totals.proteinG} target={t.proteinG} color="#6D7EE8" />
            <MacroRing label="Carbs" value={totals.carbsG} target={t.carbsG} color="#3B8CF5" />
            <MacroRing label="Fat" value={totals.fatG} target={t.fatG} color="#80F02A" />
          </div>
        </div>
      </Card>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        {/* Meals */}
        <div className="space-y-3 lg:col-span-2">
          {MEALS.map((meal) => {
            const items = dayMeals.filter((m) => m.meal === meal.key)
            const mealCal = items.reduce((a, m) => a + m.calories, 0)
            const Icon = Icons[meal.icon] as React.ElementType
            return (
              <Card key={meal.key} className="p-4">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2.5">
                    <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-ink-500 text-lime"><Icon size={15} /></span>
                    <span className="text-sm font-semibold text-white">{meal.label}</span>
                    {mealCal > 0 && <Badge tone="muted">{Math.round(mealCal)} kcal</Badge>}
                  </div>
                  <Button size="sm" variant="ghost" icon="Plus" onClick={() => setAddFor(meal.key)}>Add</Button>
                </div>
                {items.length > 0 && (
                  <div className="mt-2 space-y-1">
                    {items.map((m) => (
                      <div key={m.id} className="flex items-center gap-2 rounded-lg bg-ink-800/40 px-3 py-2 text-xs">
                        <span className="flex-1 truncate text-white">{m.foodName} <span className="text-muted">× {m.quantity}</span></span>
                        <span className="font-mono text-muted">{Math.round(m.calories)}kcal · {m.proteinG}P</span>
                        <button onClick={() => deleteMeal(m.id)} className="text-muted hover:text-red-300"><Icons.X size={13} /></button>
                      </div>
                    ))}
                  </div>
                )}
              </Card>
            )
          })}
        </div>

        {/* Water + summary + plan */}
        <div className="space-y-6">
          <Card>
            <CardHeader title="Water" icon="Droplet" subtitle={`Target ${(t.waterMl / 1000).toFixed(1)} L`} />
            <div className="px-5 pb-5 pt-4">
              <div className="mb-3 flex items-baseline gap-1">
                <span className="stat-value text-3xl text-sky-300">{(water / 1000).toFixed(2)}</span>
                <span className="text-sm text-muted">/ {(t.waterMl / 1000).toFixed(1)} L</span>
              </div>
              <div className="h-2.5 w-full overflow-hidden rounded-full bg-ink-500">
                <div className="h-full rounded-full bg-sky-400 transition-all" style={{ width: `${Math.min(100, (water / t.waterMl) * 100)}%` }} />
              </div>
              <div className="mt-3 flex gap-2">
                {[250, 500].map((ml) => (
                  <Button key={ml} size="sm" variant="secondary" icon="Plus" onClick={() => setWater(date, water + ml)}>{ml}ml</Button>
                ))}
                <Button size="sm" variant="ghost" onClick={() => setWater(date, Math.max(0, water - 250))}>−250</Button>
              </div>
            </div>
          </Card>

          <Card>
            <CardHeader title="Day summary" icon="ClipboardCheck" />
            <div className="space-y-2 px-5 pb-5 pt-4 text-sm">
              <Row label="Calories" value={`${Math.round(totals.calories)} / ${t.calories}`} />
              <Row label="Protein" value={`${round(totals.proteinG, 1)} / ${t.proteinG} g`} />
              <Row label="Carbs" value={`${round(totals.carbsG, 1)} / ${t.carbsG} g`} />
              <Row label="Fat" value={`${round(totals.fatG, 1)} / ${t.fatG} g`} />
              <div className="border-t border-line pt-2">
                <Row label="7-day avg kcal" value={weekAvg.loggedDays ? `${weekAvg.avgCal}` : '—'} />
                <div className="mt-0.5 text-[11px] text-muted-soft">{weekAvg.loggedDays} day(s) logged this week</div>
              </div>
            </div>
          </Card>
        </div>
      </div>

      {/* Sample plan */}
      <Card>
        <CardHeader title="Sample meal plan" icon="BookOpen" subtitle="Baseline template — tap a meal's Add to log real food" />
        <div className="grid grid-cols-1 gap-2 px-5 pb-5 pt-4 sm:grid-cols-2">
          {SAMPLE_PLAN.map((p) => (
            <div key={p.meal} className="rounded-xl border border-line bg-ink-800/40 p-3">
              <div className="text-xs font-semibold text-lime">{p.meal}</div>
              <div className="mt-0.5 text-xs text-muted">{p.items}</div>
            </div>
          ))}
        </div>
      </Card>

      {addFor && <AddMealModal meal={addFor} date={date} onClose={() => setAddFor(null)} />}
      {showFoods && <FoodDatabaseModal onClose={() => setShowFoods(false)} />}
      {showTargets && <TargetsModal onClose={() => setShowTargets(false)} />}
    </div>
  )
}

function MacroRing({ label, value, target, color }: { label: string; value: number; target: number; color: string }) {
  return (
    <div className="text-center">
      <RingProgress value={value} max={target} size={80} stroke={8} color={color} label={`${Math.round(value)}`} />
      <div className="mt-1 text-[11px] font-medium text-muted">{label}</div>
    </div>
  )
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-center justify-between">
      <span className="text-muted">{label}</span>
      <span className="font-mono text-white">{value}</span>
    </div>
  )
}

function AddMealModal({ meal, date, onClose }: { meal: MealType; date: string; onClose: () => void }) {
  const foods = useStore((s) => s.foods)
  const addMeal = useStore((s) => s.addMeal)
  const [foodId, setFoodId] = useState(foods[0]?.id ?? '')
  const [qty, setQty] = useState('1')
  const [search, setSearch] = useState('')
  const food = foods.find((f) => f.id === foodId)
  const filtered = foods.filter((f) => f.name.toLowerCase().includes(search.toLowerCase()))

  const submit = () => {
    const q = Number(qty)
    if (!foodId || !q || q <= 0) return toast.error('Pick a food and quantity')
    addMeal({ date, meal, foodId, quantity: q })
    toast.success('Food logged')
    onClose()
  }

  return (
    <Modal open onClose={onClose} title={`Add to ${meal}`} footer={<><Button variant="ghost" onClick={onClose}>Cancel</Button><Button variant="primary" icon="Plus" onClick={submit}>Add</Button></>}>
      <div className="space-y-3">
        <Field label="Search food">
          <Input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Type to filter…" autoFocus />
        </Field>
        <Field label="Food">
          <Select value={foodId} onChange={(e) => setFoodId(e.target.value)}>
            {filtered.map((f) => <option key={f.id} value={f.id}>{f.name} — {f.serving}</option>)}
          </Select>
        </Field>
        <Field label="Quantity (× serving)" hint={food ? `1 serving = ${food.calories} kcal · ${food.proteinG}g protein` : undefined}>
          <Input type="number" step="0.5" min={0} value={qty} onChange={(e) => setQty(e.target.value)} />
        </Field>
        {food && (
          <div className="grid grid-cols-4 gap-2 rounded-xl border border-line bg-ink-800/50 p-3 text-center">
            {([['kcal', food.calories], ['P', food.proteinG], ['C', food.carbsG], ['F', food.fatG]] as const).map(([k, v]) => (
              <div key={k}><div className="stat-value text-sm text-lime">{round(v * Number(qty || 0), 1)}</div><div className="text-[10px] text-muted">{k}</div></div>
            ))}
          </div>
        )}
      </div>
    </Modal>
  )
}

function FoodDatabaseModal({ onClose }: { onClose: () => void }) {
  const foods = useStore((s) => s.foods)
  const { addFood, deleteFood } = useStore()
  const [form, setForm] = useState<Omit<Food, 'id' | 'custom'>>({ name: '', category: 'protein', serving: '100 g', calories: 0, proteinG: 0, carbsG: 0, fatG: 0 })

  const submit = () => {
    if (!form.name.trim()) return toast.error('Name required')
    addFood(form)
    setForm({ name: '', category: 'protein', serving: '100 g', calories: 0, proteinG: 0, carbsG: 0, fatG: 0 })
    toast.success('Food added')
  }

  return (
    <Modal open onClose={onClose} title="Food database" size="lg">
      <div className="mb-4 rounded-xl border border-line bg-ink-800/50 p-3">
        <div className="label mb-2">Add custom food</div>
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
          <Input placeholder="Name" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} className="col-span-2" />
          <Select value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value as Food['category'] })}>
            <option value="protein">Protein</option><option value="carb">Carb</option><option value="fat">Fat</option><option value="veg">Veg</option><option value="other">Other</option>
          </Select>
          <Input placeholder="Serving" value={form.serving} onChange={(e) => setForm({ ...form, serving: e.target.value })} />
          <Input type="number" placeholder="kcal" value={form.calories || ''} onChange={(e) => setForm({ ...form, calories: Number(e.target.value) })} />
          <Input type="number" placeholder="Protein g" value={form.proteinG || ''} onChange={(e) => setForm({ ...form, proteinG: Number(e.target.value) })} />
          <Input type="number" placeholder="Carbs g" value={form.carbsG || ''} onChange={(e) => setForm({ ...form, carbsG: Number(e.target.value) })} />
          <Input type="number" placeholder="Fat g" value={form.fatG || ''} onChange={(e) => setForm({ ...form, fatG: Number(e.target.value) })} />
        </div>
        <Button size="sm" variant="primary" icon="Plus" className="mt-2" onClick={submit}>Add food</Button>
      </div>
      <div className="scroll-area max-h-80 space-y-1 overflow-y-auto">
        {foods.map((f) => (
          <div key={f.id} className="flex items-center gap-2 rounded-lg border border-line bg-ink-800/40 px-3 py-2 text-xs">
            <Badge tone="muted">{f.category}</Badge>
            <span className="flex-1 truncate text-white">{f.name} <span className="text-muted">— {f.serving}</span></span>
            <span className="font-mono text-muted">{f.calories}k · {f.proteinG}P</span>
            {f.custom && <button onClick={() => deleteFood(f.id)} className="text-muted hover:text-red-300"><Icons.Trash2 size={13} /></button>}
          </div>
        ))}
      </div>
    </Modal>
  )
}

function TargetsModal({ onClose }: { onClose: () => void }) {
  const t = useStore((s) => s.nutritionTargets)
  const update = useStore((s) => s.updateNutritionTargets)
  return (
    <Modal open onClose={onClose} title="Nutrition targets" footer={<Button variant="primary" onClick={onClose}>Done</Button>}>
      <div className="grid grid-cols-2 gap-3">
        <Field label="Calories (kcal)"><Input type="number" value={t.calories} onChange={(e) => update({ calories: Number(e.target.value) })} /></Field>
        <Field label="Protein (g)"><Input type="number" value={t.proteinG} onChange={(e) => update({ proteinG: Number(e.target.value) })} /></Field>
        <Field label="Carbs (g)"><Input type="number" value={t.carbsG} onChange={(e) => update({ carbsG: Number(e.target.value) })} /></Field>
        <Field label="Fat (g)"><Input type="number" value={t.fatG} onChange={(e) => update({ fatG: Number(e.target.value) })} /></Field>
        <Field label="Water (ml)" className="col-span-2"><Input type="number" value={t.waterMl} onChange={(e) => update({ waterMl: Number(e.target.value) })} /></Field>
      </div>
      <p className="mt-3 text-[11px] text-muted-soft">Baseline for 70 kg: protein 112–140 g, fat 50–70 g, carbs ~210–350 g. Adjust using your weight and performance trends.</p>
    </Modal>
  )
}