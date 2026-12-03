'use client'

import { Suspense, useEffect, useRef, useState } from 'react'
import { useSearchParams } from 'next/navigation'
import { Card } from '@/components/ui'
import { Icons } from '@/components/icons'

type Review = { id: string; exercise: string; instructions: string; createdAt: string; reps: number; cues: string[]; metrics: Record<string, number> }
type CatalogMovement = { name: string; instructions?: string; instruction_steps?: string[]; technique_cues?: string[] }
type Point = { x: number; y: number; visibility?: number }
type Frame = { points: Point[]; elbow: number; hip: number; knee: number }
const STORE = 'athlete-os-form-reviews-v1'
const EDGES = [[11,12],[11,13],[13,15],[12,14],[14,16],[11,23],[12,24],[23,24],[23,25],[25,27],[24,26],[26,28],[27,31],[28,32]]

function angle(a: Point, b: Point, c: Point) {
  const ab = Math.atan2(a.y - b.y, a.x - b.x), cb = Math.atan2(c.y - b.y, c.x - b.x)
  return Math.abs(((ab - cb) * 180 / Math.PI + 360) % 360 - 180)
}
function localReviews(): Review[] { try { return JSON.parse(localStorage.getItem(STORE) || '[]') as Review[] } catch { return [] } }
function FormReviewInner() {
  const params = useSearchParams()
  const videoRef = useRef<HTMLVideoElement>(null)
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const [exercise, setExercise] = useState('Push-up')
  const [instructions, setInstructions] = useState('Keep your body in a straight line. Lower under control, then press to full arm extension.')
  const [file, setFile] = useState<File | null>(null)
  const [url, setUrl] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [result, setResult] = useState<Review | null>(null)
  const [reviews, setReviews] = useState<Review[]>([])
  const [catalog, setCatalog] = useState<CatalogMovement[]>([])
  const [saveMessage, setSaveMessage] = useState('')

  useEffect(() => {
    const name = params.get('exercise'), notes = params.get('instructions')
    if (name) setExercise(name)
    if (notes) setInstructions(notes)
  }, [params])
  useEffect(() => {
    fetch('/api/catalog').then(async r => r.ok ? (await r.json()).exercises as CatalogMovement[] : []).then(setCatalog).catch(() => undefined)
    setReviews(localReviews())
    fetch('/api/form-reviews').then(async r => r.ok ? (await r.json()).reviews as Review[] : null)
      .then(cloud => { if (cloud) { setReviews(cloud); localStorage.setItem(STORE, JSON.stringify(cloud)) } }).catch(() => undefined)
  }, [])
  function selectCatalogMovement(name: string) {
    setExercise(name)
    const movement = catalog.find(item => item.name.toLowerCase() === name.trim().toLowerCase())
    if (!movement) return
    const guide = [movement.instructions, ...(movement.instruction_steps ?? []), ...(movement.technique_cues ?? [])].filter(Boolean).join('\n')
    if (guide) setInstructions(guide)
  }
  useEffect(() => {
    const name = params.get('exercise')
    if (!name || !catalog.length) return
    const movement = catalog.find(item => item.name.toLowerCase() === name.trim().toLowerCase())
    if (!movement) return
    const guide = [movement.instructions, ...(movement.instruction_steps ?? []), ...(movement.technique_cues ?? [])].filter(Boolean).join('\n')
    if (guide) setInstructions(current => params.get('instructions') || current !== 'Keep your body in a straight line. Lower under control, then press to full arm extension.' ? current : guide)
  }, [catalog, params])
  useEffect(() => { if (!file) { setUrl(''); return }; const next = URL.createObjectURL(file); setUrl(next); return () => URL.revokeObjectURL(next) }, [file])

  async function analyze() {
    const video = videoRef.current, canvas = canvasRef.current
    if (!video || !canvas || !file) return
    setBusy(true); setError(''); setResult(null)
    let detector: { detectForVideo: (video: HTMLVideoElement, time: number) => { landmarks?: Point[][] }; close: () => void } | undefined
    try {
      if (file.size > 150 * 1024 * 1024) throw new Error('Choose a video under 150 MB.')
      await new Promise<void>((resolve, reject) => { if (video.readyState >= 1) resolve(); else { video.onloadedmetadata = () => resolve(); video.onerror = () => reject(new Error('This video could not be opened.')) } })
      if (!Number.isFinite(video.duration) || video.duration < 1) throw new Error('Choose a video at least one second long.')
      const importModule = new Function('url', 'return import(url)') as (url: string) => Promise<any>
      const { FilesetResolver, PoseLandmarker } = await importModule('https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@latest/vision_bundle.mjs')
      const fileset = await FilesetResolver.forVisionTasks('https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@latest/wasm')
      const options = { baseOptions: { modelAssetPath: 'https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_lite/float16/1/pose_landmarker_lite.task' }, runningMode: 'VIDEO' as const, numPoses: 1 }
      try { detector = await PoseLandmarker.createFromOptions(fileset, { ...options, baseOptions: { ...options.baseOptions, delegate: 'GPU' } }) }
      catch { detector = await PoseLandmarker.createFromOptions(fileset, { ...options, baseOptions: { ...options.baseOptions, delegate: 'CPU' } }) }
      const frames: Frame[] = [], ctx = canvas.getContext('2d')!
      const count = Math.min(24, Math.max(8, Math.ceil(video.duration * 3)))
      canvas.width = video.videoWidth; canvas.height = video.videoHeight
      for (let i = 0; i < count; i++) {
        const time = Math.min(video.duration - 0.04, (video.duration * i) / count)
        const seekTo = Math.max(0, time)
        if (Math.abs(video.currentTime - seekTo) > 0.015) await new Promise<void>((resolve, reject) => {
          const timer = window.setTimeout(() => { video.removeEventListener('seeked', done); reject(new Error('Video seek timed out.')) }, 5000)
          const done = () => { window.clearTimeout(timer); resolve() }
          video.addEventListener('seeked', done, { once: true }); video.currentTime = seekTo
        })
        const points = detector?.detectForVideo(video, Math.round(time * 1000)).landmarks?.[0]
        if (!points || points.length < 29 || [11,13,15,23,25,27].some(id => (points[id].visibility ?? 1) < 0.35)) continue
        frames.push({ points, elbow: angle(points[11], points[13], points[15]), hip: angle(points[11], points[23], points[27]), knee: angle(points[23], points[25], points[27]) })
      }
      if (frames.length < 3) throw new Error('I could not see a full body clearly. Place the camera farther back and keep your body in frame.')
      const lower = (s: string) => s.toLowerCase(), name = lower(exercise)
      const isLeg = /squat|lunge|split|step-up|pistol|leg/.test(name), primary = isLeg ? frames.map(f => f.knee) : frames.map(f => f.elbow)
      let reps = 0, low = false
      for (const value of primary) { if (value < 105) low = true; if (low && value > 150) { reps++; low = false } }
      const avg = (values: number[]) => Math.round(values.reduce((a,b) => a+b, 0) / values.length)
      const metrics = { reps, elbowAngle: avg(frames.map(f => f.elbow)), torsoLine: avg(frames.map(f => f.hip)), kneeAngle: avg(frames.map(f => f.knee)), visibleFrames: frames.length }
      const instructionLines = instructions.split(/[\n.!?]+/).map(line => line.trim()).filter(line => line.length > 12)
      const measurable = new Set<string>()
      for (const line of instructionLines) {
        if (/back|straight|body line|hips|core|hollow|arch|torso/.test(line.toLowerCase())) measurable.add('torso')
        if (/elbow|arm|lockout|extension|range of motion/.test(line.toLowerCase())) measurable.add('elbow')
        if (/knee|squat|lunge/.test(line.toLowerCase())) measurable.add('knee')
      }
      if (!measurable.size) {
        if (/plank|push.?up|burpee|mountain climber/.test(name)) measurable.add('torso')
        if (/push.?up|pull.?up|dip|row|press/.test(name)) measurable.add('elbow')
        if (isLeg) measurable.add('knee')
      }
      const cues: string[] = []
      if (measurable.has('torso')) cues.push(metrics.torsoLine >= 155 ? 'Torso line stayed fairly straight in the visible frames.' : 'Your hips and shoulders moved out of line; brace your core and keep a straighter body line.')
      if (measurable.has('elbow')) cues.push(metrics.elbowAngle <= 115 ? 'A clear elbow bend appeared; finish each rep with a controlled extension.' : 'The clip shows limited elbow bend. Check that the camera captures the full range of each rep.')
      if (measurable.has('knee')) cues.push(metrics.kneeAngle <= 110 ? 'Good knee bend was visible; keep it controlled and aligned with your foot.' : 'Knee bend looked shallow in this side view; review your target depth and keep the knee tracking over the foot.')
      const unsupported = instructionLines.filter(line => !/back|straight|body line|hips|core|hollow|arch|torso|elbow|arm|lockout|extension|range of motion|knee|squat|lunge/i.test(line)).slice(0, 2)
      for (const line of unsupported) cues.push(`Manual cue: “${line}” is saved, but this camera view does not measure it yet.`)
      if (!cues.length) cues.push('This clip did not include a cue the current landmark checks can measure. Try clearer instructions about torso alignment, elbow range, or knee bend.')
      const f = frames[frames.length - 1]
      ctx.drawImage(video, 0, 0, canvas.width, canvas.height); ctx.strokeStyle = '#c9e500'; ctx.fillStyle = '#c9e500'; ctx.lineWidth = Math.max(2, canvas.width / 220)
      for (const [a,b] of EDGES) { if ((f.points[a].visibility ?? 1) < .35 || (f.points[b].visibility ?? 1) < .35) continue; ctx.beginPath(); ctx.moveTo(f.points[a].x * canvas.width, f.points[a].y * canvas.height); ctx.lineTo(f.points[b].x * canvas.width, f.points[b].y * canvas.height); ctx.stroke() }
      for (const p of f.points) { if ((p.visibility ?? 1) < .35) continue; ctx.beginPath(); ctx.arc(p.x * canvas.width, p.y * canvas.height, Math.max(2, canvas.width / 180), 0, Math.PI * 2); ctx.fill() }
      const review: Review = { id: crypto.randomUUID(), exercise: exercise.trim() || 'Exercise', instructions, createdAt: new Date().toISOString(), reps, cues, metrics }
      setResult(review)
      const next = [review, ...localReviews()].slice(0, 30); localStorage.setItem(STORE, JSON.stringify(next)); setReviews(next)
      const response = await fetch('/api/form-reviews', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(review) })
      if (response.ok) { setSaveMessage('Review synced to your account.'); const history = await fetch('/api/form-reviews').then(r => r.ok ? r.json() : null); if (history?.reviews) { setReviews(history.reviews); localStorage.setItem(STORE, JSON.stringify(history.reviews)) } }
      else setSaveMessage('Saved on this device. Apply the form review database migration to sync across devices.')
    } catch (e) { setError(e instanceof Error ? e.message : 'Analysis could not be completed.') }
    finally { detector?.close(); setBusy(false) }
  }

  return <div className="mx-auto w-full max-w-5xl pb-20">
    <div className="mb-5"><p className="text-xs font-bold uppercase tracking-[.16em] text-lime">Movement intelligence</p><h1 className="mt-1 text-2xl font-bold text-white sm:text-3xl">Form Coach</h1><p className="mt-2 max-w-2xl text-sm leading-relaxed text-muted">Review a clip for any exercise in your plan. Pose landmarks are checked against the exercise name and your technique instructions. Feedback is a training aid, not a definitive form or injury assessment.</p></div>
    <div className="grid gap-4 lg:grid-cols-[1.2fr_.8fr]">
      <Card className="space-y-4 p-4 sm:p-5">
        <label className="block text-xs font-semibold text-muted">Exercise from your library<input list="form-coach-exercises" value={exercise} onChange={e => selectCatalogMovement(e.target.value)} placeholder="Search all exercises or enter a custom movement" className="mt-1.5 h-11 w-full rounded-xl border border-line bg-black/20 px-3 text-sm text-white outline-none focus:border-lime/50" /><datalist id="form-coach-exercises">{catalog.map(item => <option key={item.name} value={item.name} />)}</datalist><span className="mt-1 block text-[10px] text-muted">{catalog.length ? `${catalog.length} library movements available; custom plan exercises work too.` : 'Loading exercise library…'}</span></label>
        <label className="block text-xs font-semibold text-muted">Technique instructions<textarea value={instructions} onChange={e => setInstructions(e.target.value)} rows={3} placeholder="What should the athlete focus on? Add cues from your plan." className="mt-1.5 w-full resize-y rounded-xl border border-line bg-black/20 p-3 text-sm leading-relaxed text-white outline-none focus:border-lime/50" /></label>
        <label className="flex cursor-pointer items-center gap-3 rounded-xl border border-dashed border-white/15 bg-white/[.025] p-3 text-sm text-white hover:border-lime/40"><Icons.Upload size={18} className="text-lime"/><span className="min-w-0 flex-1 truncate">{file ? file.name : 'Choose a side-view workout video'}</span><span className="text-[11px] text-muted">MP4, WebM · max 150 MB</span><input type="file" accept="video/mp4,video/webm,video/quicktime" className="sr-only" onChange={e => { setFile(e.target.files?.[0] ?? null); setResult(null) }} /></label>
        {url && <div className="relative overflow-hidden rounded-2xl border border-white/10 bg-black"><video ref={videoRef} src={url} controls playsInline className="max-h-[420px] w-full object-contain"/><canvas ref={canvasRef} className={`pointer-events-none absolute inset-0 h-full w-full object-contain ${result ? 'block' : 'hidden'}`} /></div>}
        <button onClick={() => void analyze()} disabled={!file || busy} className="inline-flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-b from-lime-300 to-lime-500 text-sm font-bold text-ink-900 disabled:cursor-not-allowed disabled:opacity-50">{busy ? <><Icons.Activity size={17} className="animate-pulse"/>Analyzing body position…</> : <><Icons.Sparkles size={17}/>Analyze form</>}</button>
        {error && <p role="alert" className="rounded-xl border border-red-500/25 bg-red-500/10 p-3 text-sm text-red-200">{error}</p>}
        {result && <section className="rounded-xl border border-lime/20 bg-lime/[.06] p-4"><div className="flex items-center justify-between gap-3"><h2 className="font-bold text-white">{result.exercise} review</h2><span className="rounded-full bg-lime/10 px-2.5 py-1 text-xs font-semibold text-lime">{result.reps} reps detected</span></div><ul className="mt-3 space-y-2">{result.cues.map(c => <li key={c} className="flex gap-2 text-sm leading-relaxed text-[#DDE0E1]"><Icons.CheckCircle2 size={16} className="mt-0.5 shrink-0 text-lime"/>{c}</li>)}</ul><p className="mt-3 text-[11px] text-muted">Average elbow angle {result.metrics.elbowAngle}° · torso line {result.metrics.torsoLine}° · {result.metrics.visibleFrames} clear frames</p>{saveMessage && <p className="mt-2 text-[11px] text-muted">{saveMessage}</p>}</section>}
      </Card>
      <Card className="p-4 sm:p-5"><div className="mb-4 flex items-center gap-2"><Icons.History size={17} className="text-lime"/><h2 className="font-bold text-white">Recent reviews</h2></div>{reviews.length ? <div className="space-y-2">{reviews.slice(0,8).map(r => <article key={r.id} className="rounded-xl border border-white/[.07] bg-white/[.025] p-3"><div className="flex items-center justify-between gap-3"><b className="truncate text-sm text-white">{r.exercise}</b><span className="shrink-0 text-[10px] text-muted">{new Date(r.createdAt).toLocaleDateString()}</span></div><p className="mt-1 text-xs text-muted">{r.reps} reps detected · {r.metrics.visibleFrames ?? 0} clear frames</p><p className="mt-2 line-clamp-2 text-xs leading-relaxed text-[#C8CCCE]">{r.cues[0]}</p></article>)}</div> : <p className="rounded-xl border border-dashed border-white/10 p-6 text-center text-sm text-muted">Completed reviews will show here.</p>}<p className="mt-4 text-[11px] leading-relaxed text-muted">Your video is analyzed locally and is not uploaded. Review history stores exercise, instructions, cues, and summary measurements.</p></Card>
    </div>
  </div>
}

export default function FormReview() { return <Suspense fallback={null}><FormReviewInner /></Suspense> }
