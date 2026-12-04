import { config, review } from '@/lib/api/ai-provider'
import { parseAlignment } from '@/lib/formAlignment'
import { apiError, json, readJson, withUser } from '@/lib/api/http'

export const dynamic = 'force-dynamic'

export async function GET() {
  return withUser(async ({supabase}) => { const {provider,key} = await config(supabase); return json({provider,configured:Boolean(key)}) })
}

export async function POST(req: Request) {
  return withUser(async ({supabase}) => {
    const {provider,key} = await config(supabase)
    if (!key) return apiError('Set the workout coach provider and API key in Settings.', 503)
    const { exercise, instructions, frames, image, landmarks, coverage } = await readJson<{ exercise?: string; instructions?: string; frames?: Array<{ image: string; landmarks: Array<{ x: number; y: number; visibility: number }> }>; image?: string; landmarks?: Array<{ x: number; y: number; visibility: number }>; coverage?: { visible: number; total: number; parts: string[] } }>(req)
    const samples = Array.isArray(frames) ? frames.slice(-3) : image ? [{ image, landmarks: landmarks ?? [] }] : []
    if (!exercise?.trim() || !samples.length || samples.some((frame) => !frame?.image || !/^[A-Za-z0-9+/]+=*$/.test(frame.image) || frame.image.length > 1_500_000)) return apiError('A movement name and recent camera frames are required.', 400)
    const poses = samples.map((frame) => Array.isArray(frame.landmarks) ? frame.landmarks.slice(0, 33).map((point) => ({ x: Number(point?.x) || 0, y: Number(point?.y) || 0, visibility: Math.max(0, Math.min(1, Number(point?.visibility) || 0)) })) : [])
    const visibleJoints = poses.map((pose) => pose.filter((point) => point.visibility >= 0.45).length)
    const visibleParts = Array.isArray(coverage?.parts) ? coverage.parts.filter((part): part is string => typeof part === 'string').slice(0, 33) : []

    const prompt = [
      'You are a concise calisthenics form coach analyzing a short sequence of recent frames from a live workout camera.',
      `Planned exercise: ${exercise.slice(0, 120)}. Check what the athlete is actually doing in the visible portion of the movement.`,
      `The athlete’s exercise instructions and technique cues: ${(instructions ?? '').slice(0, 2500) || 'Use standard controlled technique for this named movement.'}`,
      `The ${samples.length} images are ordered oldest to newest. Visible MediaPipe joint counts per frame: ${visibleJoints.join(', ')} of 33.`,
      'Compare the frames. Give one brief correction for the latest visible position, or name the specific movement cue the athlete is doing well. Use only what the images show. Do not guess hidden body positions, count reps, or diagnose injuries.',
      'Base every score and cue on a visible human posture or movement from the instructions. Ignore equipment and background. If only equipment is visible, return unclear with a null score. If the visible posture conflicts with the planned exercise, describe the specific correction.',
      'For a cropped hang, judge the visible overhead reach or elbow position. Leave legs, grip, and suspension unassessed when hidden. Apply this same visible-cue rule to other exercises. Never use the fraction of joints visible as a form score. Include scope, a short label identifying the observed technique, such as Visible elbow position.',
      `Visible body landmarks: ${visibleParts.join(', ') || 'none'}. Choose the relevant ones using the exercise instructions.`,
      'Coach what is visible. If some exercise parts are out of frame but a relevant part is visible, score only the visible technique cues and say which visible part the cue is about. Do not reject the whole frame or give a generic “body is not visible” message.',
      'Use the exact named variation, its technique steps and the current movement phase. For any exercise, select at most one visible joint whose angle should stay within the same broad range throughout this movement according to those instructions. Only select it when the camera view shows the plane of motion. Do not use a target for a moving joint or infer a target for breathing, tempo or balance. Return alignment null when unsuitable.',
      'Return JSON with feedback (one short cue), scope (visible technique), score (0–100 or null when unjudgeable), status (good, adjust, unclear), confidence (high, medium, low), and alignment (null or {joint,side,min,max}). Joint is elbow, knee, hip, shoulder, ankle or wrist; side is anatomical left or right. Min/max are internal joint angles in degrees, with 180 straight.',
    ].join('\n')

    const {status: upstream, text: raw, retryAfter} = await review(provider,key,prompt,samples.map(s => s.image))
    if (upstream === 429) return json({error:'The AI provider has reached a usage limit. Camera tracking is still available.', retryAfter},429)
    if (upstream !== 200 || !raw) return apiError(provider + ' could not complete the review (HTTP ' + upstream + ').', upstream === 429 ? 429 : 502)
    try {
      const parsed = JSON.parse(raw)
      const status = ['good', 'adjust', 'unclear'].includes(parsed.status) ? parsed.status : 'unclear'
      const confidence = ['low', 'medium', 'high'].includes(parsed.confidence) ? parsed.confidence : 'low'
      const supplied = parsed.score
      const numeric = typeof supplied === 'number' ? supplied : typeof supplied === 'string' && /^\d+(?:\.\d+)?%?$/.test(supplied.trim()) ? parseFloat(supplied) : NaN
      const directScore = Number.isFinite(numeric) && numeric >= 0 && numeric <= 100 ? Math.round(numeric) : null
      const score = status !== 'unclear' && Number(coverage?.visible) >= 2 ? directScore : null
      const scope = typeof parsed.scope === 'string' ? parsed.scope.trim().slice(0, 60) : ''
      const alignment = score != null && confidence !== 'low' ? parseAlignment(parsed.alignment) : null
      return json({ feedback: String(parsed.feedback || 'Keep the movement controlled.'), score, scope, alignment, status, confidence, coverage: { visible: Number(coverage?.visible) || 0, total: Number(coverage?.total) || 0, parts: visibleParts } })
    } catch {
      return json({ feedback: 'The coach could not interpret this sample. Try the movement again.', score: null, status: 'unclear', confidence: 'low' })
    }
  })
}
