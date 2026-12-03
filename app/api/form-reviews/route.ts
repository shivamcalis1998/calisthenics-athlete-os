import { withUser, json, readJson, must } from '@/lib/api/http'

export const dynamic = 'force-dynamic'

export async function GET() {
  return withUser(async ({ supabase, userId }) => {
    const { data, error } = await supabase.from('form_reviews').select('*').eq('user_id', userId).order('created_at', { ascending: false }).limit(30)
    return json({ reviews: (must({ data, error }) as any[]).map((r) => ({ id: r.id, exercise: r.exercise, instructions: r.instructions ?? '', createdAt: r.created_at, reps: r.reps, cues: r.cues ?? [], metrics: r.metrics ?? {} })) })
  })
}

export async function POST(req: Request) {
  return withUser(async ({ supabase, userId }) => {
    const body = await readJson<any>(req)
    if (!body.id || typeof body.exercise !== 'string' || !body.exercise.trim() || !Array.isArray(body.cues) || !body.metrics) throw new Error('A completed exercise review is required.')
    const { data, error } = await supabase.from('form_reviews').insert({ user_id: userId, id: body.id, exercise: body.exercise.slice(0, 100), instructions: String(body.instructions ?? '').slice(0, 1200), reps: Math.max(0, Number(body.reps) || 0), cues: body.cues.slice(0, 4), metrics: body.metrics }).select('id,created_at').single()
    return json(must({ data, error }))
  })
}
