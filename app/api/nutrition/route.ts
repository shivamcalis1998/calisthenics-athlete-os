// ============================================================================
// GET    /api/nutrition                    — targets + custom foods + meals + water
// PUT    /api/nutrition { targets }         — update daily macro/water targets
// PUT    /api/nutrition { water:{date,ml} } — upsert a day's water total
// POST   /api/nutrition { food }            — add a custom food
// POST   /api/nutrition { meal }            — log a meal (macros snapshotted)
// DELETE /api/nutrition?meal=<id> | ?food=<id>
// (Baseline food database comes from /api/catalog.)
// ============================================================================
import { withUser, json, readJson, must } from '@/lib/api/http'

export const dynamic = 'force-dynamic'

export async function GET() {
  return withUser(async ({ supabase, userId }) => {
    const [t, foods, meals, water] = await Promise.all([
      supabase.from('nutrition_targets').select('*').eq('user_id', userId).maybeSingle(),
      supabase.from('user_foods').select('*').eq('user_id', userId),
      supabase.from('meals').select('*').eq('user_id', userId).order('date', { ascending: false }),
      supabase.from('water_entries').select('*').eq('user_id', userId),
    ])
    const tr = must(t) as any
    return json({
      targets: tr ? { calories: Number(tr.calories), proteinG: Number(tr.protein_g), carbsG: Number(tr.carbs_g), fatG: Number(tr.fat_g), waterMl: Number(tr.water_ml) } : null,
      foods: (must(foods) as any[]).map((f) => ({ id: f.id, name: f.name, category: f.category, serving: f.serving, calories: Number(f.calories), proteinG: Number(f.protein_g), carbsG: Number(f.carbs_g), fatG: Number(f.fat_g), custom: true })),
      meals: (must(meals) as any[]).map((m) => ({ id: m.id, date: m.date, meal: m.meal, foodId: m.food_id, foodName: m.food_name, quantity: Number(m.quantity), calories: Number(m.calories), proteinG: Number(m.protein_g), carbsG: Number(m.carbs_g), fatG: Number(m.fat_g) })),
      water: (must(water) as any[]).map((w) => ({ date: w.date, ml: Number(w.ml) })),
    })
  })
}

export async function PUT(req: Request) {
  return withUser(async ({ supabase, userId }) => {
    const b = await readJson<any>(req)
    if (b.targets) {
      const t = b.targets
      const { error } = await supabase.from('nutrition_targets').upsert({
        user_id: userId, calories: t.calories, protein_g: t.proteinG, carbs_g: t.carbsG, fat_g: t.fatG, water_ml: t.waterMl,
      }, { onConflict: 'user_id' })
      if (error) throw new Error(error.message)
    }
    if (b.water) {
      const date = b.water.date ?? new Date().toISOString().slice(0, 10)
      const { error } = await supabase.from('water_entries').upsert(
        { user_id: userId, date, ml: b.water.ml ?? 0 }, { onConflict: 'user_id,date' })
      if (error) throw new Error(error.message)
    }
    return json({ ok: true })
  })
}

export async function POST(req: Request) {
  return withUser(async ({ supabase, userId }) => {
    const b = await readJson<any>(req)
    if (b.food) {
      const f = b.food
      const row: Record<string, any> = {
        user_id: userId, name: f.name, category: f.category, serving: f.serving ?? '1 serving',
        calories: f.calories ?? 0, protein_g: f.proteinG ?? 0, carbs_g: f.carbsG ?? 0, fat_g: f.fatG ?? 0,
      }
      if (f.id) row.id = f.id
      const { data, error } = await supabase.from('user_foods').insert(row).select('id').single()
      if (error) throw new Error(error.message)
      return json({ id: data.id })
    }
    if (b.meal) {
      const m = b.meal
      const row: Record<string, any> = {
        user_id: userId, meal: m.meal, food_id: m.foodId ?? null, food_name: m.foodName,
        quantity: m.quantity ?? 1, calories: m.calories ?? 0, protein_g: m.proteinG ?? 0,
        carbs_g: m.carbsG ?? 0, fat_g: m.fatG ?? 0,
      }
      if (m.id) row.id = m.id
      if (m.date) row.date = m.date
      const { data, error } = await supabase.from('meals').insert(row).select('id').single()
      if (error) throw new Error(error.message)
      return json({ id: data.id })
    }
    throw new Error('Provide a `food` or `meal` object.')
  })
}

export async function DELETE(req: Request) {
  return withUser(async ({ supabase, userId }) => {
    const u = new URL(req.url).searchParams
    const mealId = u.get('meal'); const foodId = u.get('food')
    if (mealId) {
      const { error } = await supabase.from('meals').delete().eq('user_id', userId).eq('id', mealId)
      if (error) throw new Error(error.message)
    } else if (foodId) {
      const { error } = await supabase.from('user_foods').delete().eq('user_id', userId).eq('id', foodId)
      if (error) throw new Error(error.message)
    } else {
      throw new Error('Provide a `meal` or `food` id.')
    }
    return json({ ok: true })
  })
}
