'use client'

import { Suspense, useEffect, useRef, useState } from 'react'
import { useSearchParams } from 'next/navigation'
import { trackingMetric, type Metric } from '@/lib/plan'
import { Card } from '@/components/ui'
import { Icons } from '@/components/icons'

type Review = { id: string; exercise: string; instructions: string; createdAt: string; reps: number; cues: string[]; metrics: Record<string, number> }
type CatalogMovement = { name: string; metric?: Metric; category?: string; instructions?: string; instruction_steps?: string[]; technique_cues?: string[] }
type Point = { x: number; y: number; visibility?: number }
type Frame = { time: number; elbow: number; hip: number; knee: number }
const STORE = 'athlete-os-form-reviews-v1'
const EDGES = [[11,12],[11,13],[13,15],[12,14],[14,16],[11,23],[12,24],[23,24],[23,25],[25,27],[24,26],[26,28],[27,31],[28,32]]

function jointAngle(points: Point[], ids: number[], aspect: number, sides = [0, 1]) {
  for (const side of sides) {
    const [a,b,c] = ids.map(id => points[id + side])
    if (![a,b,c].every(p => p && (p.visibility ?? 1) >= 0.35 && p.x >= 0 && p.x <= 1 && p.y >= 0 && p.y <= 1)) continue
    const ax = (a.x-b.x)*aspect, ay = a.y-b.y
    const cx = (c.x-b.x)*aspect, cy = c.y-b.y
    const length = Math.hypot(ax,ay)*Math.hypot(cx,cy)
    if (length > 0) return Math.acos(Math.max(-1, Math.min(1, (ax*cx+ay*cy)/length))) * 180 / Math.PI
  }
  return NaN
}
function countCycles(frames: Frame[], joint: 'elbow' | 'knee') {
  const angles = frames.map(frame => frame[joint]).filter(Number.isFinite).sort((a,b) => a-b)
  if (angles.length < 4) return 0
  const low = angles[Math.floor((angles.length-1)*0.1)]
  const high = angles[Math.floor((angles.length-1)*0.9)]
  if (high-low < 35) return 0
  const bent = Math.min(115, low + (high-low)*0.25)
  const extended = Math.max(135, high - (high-low)*0.2)
  let phase: 'waiting' | 'extended' | 'bent' = 'waiting'
  let count = 0, previous = -1, bentSamples = 0, extendedSamples = 0, started = 0
  for (const frame of frames) {
    const angle = frame[joint]
    if (!Number.isFinite(angle)) continue
    if (frame.time - previous > 0.5) phase = 'waiting'
    if (frame.time - previous > 0.15) {
      bentSamples = 0
      extendedSamples = 0
    }
    previous = frame.time
    bentSamples = angle <= bent ? bentSamples + 1 : 0
    extendedSamples = angle >= extended ? extendedSamples + 1 : 0
    if (extendedSamples >= 2) {
      if (phase === 'bent' && frame.time - started >= 0.4) count++
      phase = 'extended'
      started = frame.time
    } else if (bentSamples >= 2 && phase === 'extended') {
      phase = 'bent'
    }
  }
  return count
}

function localReviews(): Review[] { try { return JSON.parse(localStorage.getItem(STORE) || '[]') as Review[] } catch { return [] } }
function FormReviewInner() {
  const params = useSearchParams()
  const videoRef = useRef<HTMLVideoElement>(null)
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const [exercise, setExercise] = useState('Push-up')
  const [instructions, setInstructions] = useState('Keep your body in a straight line. Lower under control, then press to full arm extension.')
  const [pickerOpen, setPickerOpen] = useState(false)
  const [query, setQuery] = useState('')
  const [category, setCategory] = useState('')
  const [page, setPage] = useState(0)
  const pickerButton = useRef<HTMLButtonElement>(null)
  const [file, setFile] = useState<File | null>(null)
  const [url, setUrl] = useState('')
  const [analysisPercent, setAnalysisPercent] = useState(0)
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
    if (!movement) { setInstructions(''); return }
    const guide = [movement.instructions, ...(movement.instruction_steps ?? []), ...(movement.technique_cues ?? [])].filter(Boolean).join('\n')
    setInstructions(guide)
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
    setAnalysisPercent(0); setBusy(true); setError(''); setResult(null)
    let detector: { detectForVideo: (video: HTMLVideoElement, time: number) => { landmarks?: Point[][] }; close: () => void } | undefined
    try {
      if (/\.svg$/i.test(file.name) || file.type === 'image/svg+xml') throw new Error('Choose a workout video. SVG drawings cannot be used to review movement.')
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
      const repTracks: Frame[][] = [[], []]
      let lastPoints: Point[] = []
      video.pause()
      const count = Math.ceil(video.duration * 12)
      canvas.width = video.videoWidth; canvas.height = video.videoHeight
      for (let i = 0; i < count; i++) {
        setAnalysisPercent(Math.floor(i * 100 / count))
        const time = Math.min(video.duration - 0.04, (video.duration * i) / count)
        const seekTo = Math.max(0, time)
        if (Math.abs(video.currentTime - seekTo) > 0.015) await new Promise<void>((resolve, reject) => {
          const timer = window.setTimeout(() => { video.removeEventListener('seeked', done); reject(new Error('Video seek timed out.')) }, 5000)
          const done = () => { window.clearTimeout(timer); resolve() }
          video.addEventListener('seeked', done, { once: true }); video.currentTime = seekTo
        })
        const points = detector?.detectForVideo(video, Math.round(time * 1000)).landmarks?.[0]
        if (!points) continue
        const aspect = video.videoWidth / video.videoHeight
        const elbow = jointAngle(points,[11,13,15],aspect)
        const hip = jointAngle(points,[11,23,27],aspect)
        const knee = jointAngle(points,[23,25,27],aspect)
        if ([elbow,hip,knee].some(Number.isFinite)) {
          frames.push({time,elbow,hip,knee})
          for (const side of [0, 1]) {
            repTracks[side].push({time, hip, elbow: jointAngle(points,[11,13,15],aspect,[side]), knee: jointAngle(points,[23,25,27],aspect,[side])})
          }
          lastPoints = points
          ctx.drawImage(video, 0, 0, canvas.width, canvas.height)
        }
      }
      const lower = (s: string) => s.toLowerCase(), name = lower(exercise)
      const isLeg = /squat|lunge|split|step-up|pistol|leg/.test(name)
      const reviewMetric = trackingMetric(exercise, catalog.find(item => item.name.toLowerCase() === name)?.metric ?? 'reps')
      const countable = reviewMetric === 'reps' && /push.?up|pull.?up|chin.?up|dip|row|curl|squat|lunge|step.?up/i.test(name) && !/scapular|negative/i.test(name)
      const frogHold = /frog[ -]?stand/i.test(name)
      if (frogHold && !frames.some(f => Number.isFinite(f.elbow) || Number.isFinite(f.knee))) throw new Error('For frog stand, include one arm from shoulder to wrist or one tucked leg from hip to ankle.')
      if (!frames.length) throw new Error(isLeg ? 'For this review, include one hip, knee and ankle on the same side.' : 'For this review, include a shoulder, elbow and wrist on either side, or show your torso and legs.')
      const joint = isLeg ? 'knee' : 'elbow'
      const coverage = repTracks.map(track => track.filter(f => Number.isFinite(f[joint])).length)
      const repTrack = repTracks[coverage[1] > coverage[0] ? 1 : 0]
      const reps = countable ? countCycles(repTrack, joint) : 0
      const avg = (values: number[]) => Math.round(values.reduce((a,b) => a+b, 0) / values.length)
      const metrics: Record<string,number> = { reps, holdReview: Number(reviewMetric === 'hold'), durationReview: Number(reviewMetric === 'duration'), distanceReview: Number(reviewMetric === 'distance'), repUnsupported: Number(!countable), visibleFrames: frames.length, repFrames: Math.max(...coverage) }
      for (const [key,values] of Object.entries({ elbowAngle: frames.map(f=>f.elbow), torsoLine: frames.map(f=>f.hip), kneeAngle: frames.map(f=>f.knee) })) {
        const measured = values.filter(Number.isFinite)
        if (measured.length) metrics[key] = avg(measured)
      }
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
      if (measurable.has('torso') && metrics.torsoLine != null) cues.push(metrics.torsoLine >= 155 ? 'Torso line stayed fairly straight in the visible frames.' : 'Your hips and shoulders moved out of line; brace your core and keep a straighter body line.')
      if (measurable.has('elbow') && metrics.elbowAngle != null) cues.push(metrics.elbowAngle <= 115 ? 'A clear elbow bend appeared; finish each rep with a controlled extension.' : 'The clip shows limited elbow bend. Check that the camera captures the full range of each rep.')
      if (measurable.has('knee') && metrics.kneeAngle != null) cues.push(metrics.kneeAngle <= 110 ? 'Good knee bend was visible; keep it controlled and aligned with your foot.' : 'Knee bend looked shallow in this side view; review your target depth and keep the knee tracking over the foot.')
      if (reviewMetric !== 'reps') {
        cues.length = 0
        for (const joint of ['elbow', 'knee'] as const) {
          const angles = frames.map(frame => frame[joint]).filter(Number.isFinite)
          if (angles.length) cues.push('Visible ' + joint + ' angle ranged from ' + Math.round(Math.min(...angles)) + String.fromCharCode(176) + ' to ' + Math.round(Math.max(...angles)) + String.fromCharCode(176) + ' across ' + angles.length + ' sampled frames.')
        }
      }
      const unsupported = instructionLines.filter(line => !/back|straight|body line|hips|core|hollow|arch|torso|elbow|arm|lockout|extension|range of motion|knee|squat|lunge/i.test(line)).slice(0, 2)
      for (const line of reviewMetric !== 'reps' ? [] : unsupported) cues.push(`Manual cue: “${line}” is saved, but this camera view does not measure it yet.`)
      if (!cues.length) cues.push('This clip did not include a cue the current landmark checks can measure. Try clearer instructions about torso alignment, elbow range, or knee bend.')
      ctx.strokeStyle = '#c9e500'; ctx.fillStyle = '#c9e500'; ctx.lineWidth = Math.max(2, canvas.width / 220)
      for (const [a,b] of EDGES) { if ((lastPoints[a].visibility ?? 1) < .35 || (lastPoints[b].visibility ?? 1) < .35) continue; ctx.beginPath(); ctx.moveTo(lastPoints[a].x * canvas.width, lastPoints[a].y * canvas.height); ctx.lineTo(lastPoints[b].x * canvas.width, lastPoints[b].y * canvas.height); ctx.stroke() }
      for (const p of lastPoints) { if ((p.visibility ?? 1) < .35) continue; ctx.beginPath(); ctx.arc(p.x * canvas.width, p.y * canvas.height, Math.max(2, canvas.width / 180), 0, Math.PI * 2); ctx.fill() }
      const review: Review = { id: crypto.randomUUID(), exercise: exercise.trim() || 'Exercise', instructions, createdAt: new Date().toISOString(), reps, cues, metrics }
      setResult(review)
      const next = [review, ...localReviews()].slice(0, 30); localStorage.setItem(STORE, JSON.stringify(next)); setReviews(next)
      const response = await fetch('/api/form-reviews', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(review) })
      if (response.ok) { setSaveMessage('Review synced to your account.'); const history = await fetch('/api/form-reviews').then(r => r.ok ? r.json() : null); if (history?.reviews) { setReviews(history.reviews); localStorage.setItem(STORE, JSON.stringify(history.reviews)) } }
      else setSaveMessage('Saved on this device. Apply the form review database migration to sync across devices.')
    } catch (e) { setError(e instanceof Error ? e.message : 'Analysis could not be completed.') }
    finally { detector?.close(); setBusy(false) }
  }

  const search = query.trim().toLowerCase()
  const categories = Array.from(new Set(catalog.map(item => item.category).filter((c): c is string => Boolean(c)))).sort()
  const matches = catalog.filter(item => (!category || item.category === category) && item.name.toLowerCase().includes(search))
    .sort((a,b) => Number(b.name.toLowerCase().startsWith(search)) - Number(a.name.toLowerCase().startsWith(search)) || a.name.localeCompare(b.name))
  const pageSize = 8
  const start = page * pageSize
  const visibleMatches = matches.slice(start, start + pageSize)
  function closePicker() {
    setPickerOpen(false)
    pickerButton.current?.focus()
  }
  function choose(name: string) {
    if (exercise !== name) selectCatalogMovement(name)
    setResult(null)
    setError('')
    closePicker()
  }

  return <div className="mx-auto w-full max-w-5xl pb-20">
    <header className="mb-5"><h1 className="text-2xl font-bold text-white sm:text-3xl">Form Coach</h1><p className="mt-1 text-sm text-muted">Choose an exercise and upload a clip to review your technique.</p></header>
    <div className="grid gap-4 lg:grid-cols-[1.2fr_.8fr]">
      <Card className="space-y-4 p-4 sm:p-5">
        <div onKeyDown={event => { if (pickerOpen && event.key === 'Escape') closePicker() }}
          onBlur={event => { if (!event.currentTarget.contains(event.relatedTarget)) setPickerOpen(false) }}>
          <span className="text-xs font-semibold text-muted">Exercise</span>
          <button type="button" ref={pickerButton} disabled={busy} aria-expanded={pickerOpen} aria-controls="exercise-search"
            onClick={() => { setQuery(''); setCategory(''); setPage(0); setPickerOpen(open => !open) }}
            className="mt-1.5 flex min-h-12 w-full items-center justify-between gap-3 rounded-xl border border-line bg-ink-800 px-4 text-left focus-visible:outline-lime">
            <strong className="text-sm text-white">{exercise}</strong><span className="shrink-0 text-xs text-lime">{pickerOpen ? 'Close library' : catalog.length ? `Browse ${catalog.length} exercises` : 'Browse library'}</span>
          </button>
          {pickerOpen && <div id="exercise-search" className="mt-2 rounded-xl border border-line bg-ink-800 p-2">
            <input autoFocus type="search" aria-label="Search exercises" placeholder="Search exercises" value={query}
              onChange={event => { setQuery(event.target.value); setPage(0) }} className="h-11 w-full rounded-lg border border-line bg-black/30 px-3 text-base text-white" />
            {categories.length > 0 && <select aria-label="Filter exercises by category" value={category}
              onChange={event => { setCategory(event.target.value); setPage(0) }}
              className="mt-2 min-h-11 w-full rounded-lg border border-line bg-ink-800 px-3 text-sm text-white">
              <option value="">All categories</option>
              {categories.map(c => <option key={c} value={c}>{c}</option>)}
            </select>}
            <ul key={start} className="mt-1 max-h-56 overflow-y-auto">{visibleMatches.map(item => <li key={item.name}>
              <button type="button" onClick={() => choose(item.name)} className="flex min-h-11 w-full items-center justify-between rounded-lg px-3 text-left text-sm hover:bg-white/5 focus-visible:outline-lime">
                {item.name}{item.name === exercise && <Icons.Check size={16} className="text-lime" />}
              </button></li>)}</ul>
            <div className="flex items-center justify-between gap-2 border-t border-line px-2">
              <span role="status" className="py-2 text-xs text-muted">{matches.length ? `${start + 1}–${Math.min(start + pageSize, matches.length)} of ${matches.length}` : 'No matching exercises'}</span>
              {matches.length > pageSize && <div className="flex gap-2 text-xs text-lime">
                <button type="button" disabled={!page} className="min-h-11 px-2 disabled:opacity-35" onClick={() => setPage(page - 1)}>Previous</button>
                <button type="button" disabled={start + pageSize >= matches.length} className="min-h-11 px-2 disabled:opacity-35" onClick={() => setPage(page + 1)}>Next</button>
              </div>}
            </div>
            {search && !catalog.some(item => item.name.toLowerCase() === search) && <button type="button" className="min-h-11 px-3 text-left text-sm text-lime" onClick={() => choose(query.trim())}>Use {query.trim()} as a custom exercise</button>}
          </div>}
        </div>
        <details className="rounded-xl border border-line px-4">
          <summary className="cursor-pointer py-3 text-sm text-white">Technique cues</summary>
          <textarea aria-label="Edit technique cues" value={instructions} onChange={e => setInstructions(e.target.value)} rows={4} placeholder="Add a cue to focus on" className="mb-3 w-full resize-y rounded-lg border border-line bg-black/20 p-3 text-base leading-relaxed text-white" />
        </details>
        <label className="flex cursor-pointer items-center gap-3 rounded-xl border border-dashed border-white/15 bg-white/[.025] p-3 text-sm text-white hover:border-lime/40"><Icons.Upload size={18} className="text-lime"/><span className="min-w-0 flex-1 truncate">{file ? file.name : 'Choose a side-view workout video'}</span><span className="text-[11px] text-muted">MP4, WebM · max 150 MB</span><input type="file" accept="video/mp4,video/webm,video/quicktime" className="sr-only" onChange={e => { setFile(e.target.files?.[0] ?? null); setResult(null) }} /></label>
        {url && <div className="relative overflow-hidden rounded-2xl border border-white/10 bg-black"><video ref={videoRef} src={url} controls playsInline className="max-h-[420px] w-full object-contain"/><canvas ref={canvasRef} className={`pointer-events-none absolute inset-0 h-full w-full object-contain ${result ? 'block' : 'hidden'}`} /></div>}
        <button onClick={() => void analyze()} disabled={!file || busy} className="inline-flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-b from-lime-300 to-lime-500 text-sm font-bold text-ink-900 disabled:cursor-not-allowed disabled:opacity-50">{busy ? <><Icons.Activity size={17} className="animate-pulse"/>Analyzing {analysisPercent}%</> : <><Icons.Sparkles size={17}/>Analyze form</>}</button>
        {error && <p role="alert" className="rounded-xl border border-red-500/25 bg-red-500/10 p-3 text-sm text-red-200">{error}</p>}
        {result && <section className="rounded-xl border border-lime/20 bg-lime/[.06] p-4"><div className="flex items-center justify-between gap-3"><h2 className="font-bold text-white">{result.exercise} review</h2><span className="rounded-full bg-lime/10 px-2.5 py-1 text-xs font-semibold text-lime">{result.metrics.holdReview ? 'Hold review' : result.metrics.durationReview ? 'Timed exercise' : result.metrics.distanceReview ? 'Distance exercise' : result.metrics.repUnsupported || result.metrics.repFrames < 3 ? 'Rep count unavailable' : result.reps + ' reps detected'}</span></div><ul className="mt-3 space-y-2">{result.cues.map(c => <li key={c} className="flex gap-2 text-sm leading-relaxed text-[#DDE0E1]"><Icons.CheckCircle2 size={16} className="mt-0.5 shrink-0 text-lime"/>{c}</li>)}</ul><p className="mt-3 text-[11px] text-muted">{Object.entries({Elbow: result.metrics.elbowAngle, Torso: result.metrics.torsoLine, Knee: result.metrics.kneeAngle}).filter(([,v]) => v != null).map(([label,v]) => label + ' ' + v + String.fromCharCode(176)).join(' / ')} / {result.metrics.visibleFrames} measured frames</p>{saveMessage && <p className="mt-2 text-[11px] text-muted">{saveMessage}</p>}</section>}
      </Card>
      <Card className="p-4 sm:p-5"><div className="mb-4 flex items-center gap-2"><Icons.History size={17} className="text-lime"/><h2 className="font-bold text-white">Recent reviews</h2></div>{reviews.length ? <div className="space-y-2">{reviews.slice(0,8).map(r => <article key={r.id} className="rounded-xl border border-white/[.07] bg-white/[.025] p-3"><div className="flex items-center justify-between gap-3"><b className="truncate text-sm text-white">{r.exercise}</b><span className="shrink-0 text-[10px] text-muted">{new Date(r.createdAt).toLocaleDateString()}</span></div><p className="mt-1 text-xs text-muted">{r.metrics.holdReview ? 'Hold review' : r.metrics.durationReview ? 'Timed exercise' : r.metrics.distanceReview ? 'Distance exercise' : r.metrics.repUnsupported || r.metrics.repFrames < 3 ? 'Rep count unavailable' : r.reps + ' reps detected'} · {r.metrics.visibleFrames ?? 0} clear frames</p><p className="mt-2 line-clamp-2 text-xs leading-relaxed text-[#C8CCCE]">{r.cues[0]}</p></article>)}</div> : <p className="rounded-xl border border-dashed border-white/10 p-6 text-center text-sm text-muted">Completed reviews will show here.</p>}<p className="mt-4 text-[11px] leading-relaxed text-muted">Your video is analyzed locally and is not uploaded. Review history stores exercise, instructions, cues, and summary measurements.</p></Card>
    </div>
  </div>
}

export default function FormReview() { return <Suspense fallback={null}><FormReviewInner /></Suspense> }
