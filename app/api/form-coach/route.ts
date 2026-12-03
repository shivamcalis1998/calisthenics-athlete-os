import { config, review } from '@/lib/api/ai-provider'
import { apiError, json, readJson, withUser } from '@/lib/api/http'

export const dynamic = 'force-dynamic'

export async function GET() {
  return withUser(async ({supabase}) => { const {provider,key} = await config(supabase); return json({provider,configured:Boolean(key)}) })
}

export async function POST(req: Request) {
  return withUser(async ({supabase}) => {
    const {provider,key} = await config(supabase)
    if (!key) return apiError('Ask an admin to configure the workout coach in Settings.', 503)
    const { exercise, instructions, frames, image, landmarks, coverage } = await readJson<{ exercise?: string; instructions?: string; frames?: Array<{ image: string; landmarks: Array<{ x: number; y: number; visibility: number }> }>; image?: string; landmarks?: Array<{ x: number; y: number; visibility: number }>; coverage?: { visible: number; total: number; parts: string[] } }>(req)
    const samples = Array.isArray(frames) ? frames.slice(-3) : image ? [{ image, landmarks: landmarks ?? [] }] : []
    if (!exercise?.trim() || !samples.length || samples.some((frame) => !frame?.image || !/^[A-Za-z0-9+/]+=*$/.test(frame.image) || frame.image.length > 1_500_000)) return apiError('A movement name and recent camera frames are required.', 400)
    const poses = samples.map((frame) => Array.isArray(frame.landmarks) ? frame.landmarks.slice(0, 33).map((point) => ({ x: Number(point?.x) || 0, y: Number(point?.y) || 0, visibility: Math.max(0, Math.min(1, Number(point?.visibility) || 0)) })) : [])
    const visibleJoints = poses.map((pose) => pose.filter((point) => point.visibility >= 0.45).length)
    const visibleParts = Array.isArray(coverage?.parts) ? coverage.parts.filter((part): part is string => typeof part === 'string').slice(0, 12) : []

    const prompt = [
      'You are a concise calisthenics form coach analyzing a short sequence of recent frames from a live workout camera.',
      `Movement being performed: ${exercise.slice(0, 120)}.`,
      `The athlete’s exercise instructions and technique cues: ${(instructions ?? '').slice(0, 2500) || 'Use standard controlled technique for this named movement.'}`,
      `The following ${samples.length} images and pose landmark sets are ordered oldest to newest. Visible MediaPipe joint counts: ${visibleJoints.join(', ')} of 33. Landmark order follows the 33-point Pose Landmarker layout; visibility is 0–1. Landmark data by frame: ${JSON.stringify(poses)}.`,
      'Compare the frames to identify how the visible body is moving and score the latest movement sample. Use only what images and visible landmarks show. Do not guess hidden body positions, count reps, or diagnose injuries.',
      'Check that the observed setup matches the named exercise. For dead hangs and scapular hangs, both hands must be visibly overhead and the body must be suspended; a seated pose or arms down is not a hang and must receive a low score with a concise correction. Do not award a high score from shoulder symmetry alone.',
      `The exercise-specific landmark check sees ${Number(coverage?.visible) || 0} of ${Number(coverage?.total) || 0} relevant joints: ${visibleParts.join(', ') || 'none'}.`,
      'Coach what is visible. If some exercise parts are out of frame but a relevant part is visible, score only the visible technique cues and say which visible part the cue is about. Do not reject the whole frame or give a generic “body is not visible” message.',
      'Do not penalize unseen movement components. Give score null only when no relevant technique can be judged from the visible body. Never invent a default or neutral score.',
      'Make the score responsive to the latest frames: change it when visible position or control changes. Do not anchor it to a generic middle score.',
      'A numeric 0–100 score is a rough estimate of how well the visible technique cues are met; it is not a calibrated accuracy measurement. Return null rather than a made-up value if no relevant part is judgeable.',
      'Return JSON only with keys feedback (one short actionable cue, ideally under 14 words), score (integer 0–100 or null), status (one of: "good", "adjust", "unclear"), and confidence ("low", "medium", or "high"). Give one cue at most.',
    ].join('\n')

    const {status: upstream, text: raw} = await review(provider,key,prompt,samples.map(s => s.image))
    if (upstream !== 200 || !raw) return apiError(provider + ' could not complete the review (HTTP ' + upstream + ').', upstream === 429 ? 429 : 502)
    try {
      const parsed = JSON.parse(raw)
      const status = ['good', 'adjust', 'unclear'].includes(parsed.status) ? parsed.status : 'unclear'
      const confidence = ['low', 'medium', 'high'].includes(parsed.confidence) ? parsed.confidence : 'low'
      const candidateScore = parsed.score == null ? null : Number(parsed.score)
      const score = status !== 'unclear' && Number(coverage?.visible) >= 2 && Number.isFinite(candidateScore) ? Math.max(0, Math.min(100, Math.round(candidateScore as number))) : null
      return json({ feedback: String(parsed.feedback || 'Keep the movement controlled.'), score, status, confidence, coverage: { visible: Number(coverage?.visible) || 0, total: Number(coverage?.total) || 0, parts: visibleParts } })
    } catch {
      return json({ feedback: raw.slice(0, 300), score: null, status: 'unclear', confidence: 'low' })
    }
  })
}
