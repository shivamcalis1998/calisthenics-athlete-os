'use client'

// ============================================================================
// WorkoutMode — full-screen guided trainer, backend-driven.
// Records ACTUAL performance per set (reps / weight / hold seconds), saves a
// workout log to /api/sessions on finish, and logs a metric PR when you beat
// your best (dips, pull-ups, holds…) so the Dashboard + Progress update.
// Exactly one viewport tall; controls always visible.
// ============================================================================
import { combineForm } from '@/lib/formHistory'
import { useEffect, useReducer, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { Icons } from '@/components/icons'
import { ExerciseMedia } from '@/components/ExerciseMedia'
import { cacheSet } from '@/lib/cache'
import { api } from '@/lib/api/client'
import { flattenExercises, firstNum, parseHold, targetLabel, exerciseMetric, genericMetric, planExerciseVisualMedia, type PlanDay, type FlatExercise } from '@/lib/plan'
import { exerciseHowToSteps, type ExerciseLibraryItem } from '@/lib/exerciseCatalog'

const fmt = (s: number) => {
  s = Math.max(0, Math.round(s))
  return ('0' + Math.floor(s / 60)).slice(-2) + ':' + ('0' + (s % 60)).slice(-2)
}
const POSE_PART_NAMES = ['nose','left inner eye','left eye','left outer eye','right inner eye','right eye','right outer eye','left ear','right ear','left mouth','right mouth','left shoulder','right shoulder','left elbow','right elbow','left wrist','right wrist','left pinky','right pinky','left index finger','right index finger','left thumb','right thumb','left hip','right hip','left knee','right knee','left ankle','right ankle','left heel','right heel','left foot','right foot']
function exerciseLandmarkIds(name: string) {
  const n = name.toLowerCase()
  if (/squat|lunge|step.?up|pistol|calf|jump|leg extension|leg curl/.test(n)) return [23,24,25,26,27,28]
  if (/dead hang|scap|pull.?up|chin.?up|muscle.?up|front lever|back lever/.test(n)) return [11,12,13,14,15,16,23,24]
  if (/push.?up|plank|planche|burpee|dip|press|handstand/.test(n)) return [11,12,13,14,15,16,23,24,27,28]
  return [11,12,13,14,15,16,23,24,25,26,27,28]
}
type PosePoint = { x: number; y: number; visibility: number }
function localPoseFormScore(name: string, points: PosePoint[] | null) {
  if (!points) return null
  const n = name.toLowerCase()
  const visible = (id: number) => (points[id]?.visibility ?? 0) >= 0.45
  const angle = (a: number, b: number, c: number) => {
    const v1 = { x: points[a].x - points[b].x, y: points[a].y - points[b].y }
    const v2 = { x: points[c].x - points[b].x, y: points[c].y - points[b].y }
    const dot = v1.x * v2.x + v1.y * v2.y
    const mag = Math.hypot(v1.x, v1.y) * Math.hypot(v2.x, v2.y)
    return mag ? Math.acos(Math.max(-1, Math.min(1, dot / mag))) * 180 / Math.PI : null
  }
  const scores: number[] = []
  const pairedAngle = (left: [number, number, number], right: [number, number, number]) => {
    if (left.every(visible) && right.every(visible)) {
      const a = angle(...left), b = angle(...right)
      if (a != null && b != null) scores.push(Math.max(0, 100 - Math.abs(a - b) * 0.8))
    }
  }
  const levelScore = (left: number, right: number) => {
    if (visible(left) && visible(right)) scores.push(Math.max(0, 100 - Math.abs(points[left].y - points[right].y) * 350))
  }
  if (/squat|lunge|step.?up|pistol|calf|jump|leg extension|leg curl/.test(n)) {
    pairedAngle([23,25,27], [24,26,28]); levelScore(23, 24)
  } else if (/dead hang|scap|pull.?up|chin.?up|muscle.?up|front lever|back lever/.test(n)) {
    const hanging = /dead hang|scap/.test(n)
    if (hanging) {
      // A hang requires both hands overhead; shoulder symmetry alone must never
      // make a seated or cropped pose look like a good dead hang.
      if (![11,12,13,14,15,16,23,24].every(visible)) return null
      const torsoLength = Math.max(0.08, Math.hypot((points[11].x + points[12].x - points[23].x - points[24].x) / 2, (points[11].y + points[12].y - points[23].y - points[24].y) / 2))
      for (const [shoulder, elbow, wrist] of [[11,13,15], [12,14,16]] as const) {
        const overheadRatio = (points[shoulder].y - points[wrist].y) / torsoLength
        scores.push(Math.max(0, Math.min(100, overheadRatio / 0.4 * 100)))
        if (/dead hang/.test(n)) {
          const elbowAngle = angle(shoulder, elbow, wrist)
          if (elbowAngle != null) scores.push(Math.max(0, Math.min(100, (elbowAngle - 105) / 0.65)))
        }
      }
      pairedAngle([11,13,15], [12,14,16]); levelScore(11, 12)
    } else {
      pairedAngle([11,13,15], [12,14,16]); levelScore(11, 12)
    }
  } else if (/push.?up|plank|planche|burpee|dip|press|handstand/.test(n)) {
    pairedAngle([11,13,15], [12,14,16]); levelScore(11, 12)
    if ([11,23,27].every(visible)) { const bodyLine = angle(11, 23, 27); if (bodyLine != null) scores.push(Math.max(0, 100 - Math.abs(180 - bodyLine) * 1.4)) }
    if ([12,24,28].every(visible)) { const bodyLine = angle(12, 24, 28); if (bodyLine != null) scores.push(Math.max(0, 100 - Math.abs(180 - bodyLine) * 1.4)) }
  } else {
    pairedAngle([11,13,15], [12,14,16]); pairedAngle([23,25,27], [24,26,28])
    levelScore(11, 12); levelScore(23, 24)
  }
  return scores.length ? Math.round(scores.reduce((sum, value) => sum + value, 0) / scores.length) : null
}
const todayIso = () => new Date().toISOString().slice(0, 10)

function beep(f: number, ms: number) {
  try {
    const Ctx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext
    const ctx = new Ctx(); const o = ctx.createOscillator(), g = ctx.createGain()
    o.frequency.value = f; g.gain.value = 0.05; o.connect(g); g.connect(ctx.destination); o.start()
    setTimeout(() => { o.stop(); ctx.close() }, ms)
  } catch { /* no audio */ }
}

interface FormTotals { ms: number; weighted: number; observed: number; good: number }
interface SetRecord { set: number; reps?: number; weightKg?: number; holdSeconds?: number; form?: FormTotals }

function repJoint(name: string) {
  if (/scap|hold|negative|pulse|jump|\+| to /i.test(name)) return null
  if (/squat/i.test(name)) return [23, 25, 27]
  if (/push.?up|pull.?up|chin.?up|\bdips?\b/i.test(name)) return [11, 13, 15]
  return null
}

function repAngle(points: PosePoint[], joints: number[], aspect: number) {
  for (const side of [0, 1]) {
    const [a, b, c] = joints.map(i => points[i + side])
    if (![a,b,c].every(p => p && p.visibility >= 0.6 && p.x >= 0 && p.x <= 1 && p.y >= 0 && p.y <= 1)) continue
    const ax = (a.x-b.x)*aspect, ay = a.y-b.y, cx = (c.x-b.x)*aspect, cy = c.y-b.y
    const scale = Math.hypot(ax, ay)*Math.hypot(cx, cy)
    if (scale > 0) return Math.acos(Math.max(-1, Math.min(1, (ax*cx+ay*cy)/scale))) * 180 / Math.PI
  }
  return null
}
interface WState {
  i: number; set: number; phase: 'work' | 'rest'; rest: number; restTotal: number
  sw: { running: boolean; remaining: number; endAt: number; targetSeconds: number; pausedByWorkout: boolean }
  records: Record<string, SetRecord[]>; setsDone: Record<string, number>; done: string[]
  t0: number; paused: boolean; pausedAt: number; pausedTotal: number
  fin: boolean; saving: boolean; saved: boolean; prs: string[]; saveErr?: string
  skillAdvances: string[]; skillSyncWarning?: string
  notice?: string
  summary?: { secs: number; ex: number; total: number; sets: number }
}

export default function WorkoutMode({
  day, startId, initialDone = [], currentWeek, onPersistDone, onClose,
}: {
  day: PlanDay
  startId?: string
  initialDone?: string[]
  currentWeek?: number
  onPersistDone: (ids: string[]) => void
  onClose: () => void
}) {
  const list: FlatExercise[] = flattenExercises(day)
  const [, force] = useReducer((x) => x + 1, 0)
  const [showList, setShowList] = useState(false)
  // editable actuals for the current set
  const [actReps, setActReps] = useState('')
  const [actWeight, setActWeight] = useState('')
  const [actHold, setActHold] = useState('')
  const [coachCameraOn, setCoachCameraOn] = useState(false)
  const [coachInstructions, setCoachInstructions] = useState('')
  const [coachFeedback, setCoachFeedback] = useState<{ feedback: string; score: number | null; status: string; confidence: string; coverage?: { visible: number; total: number; parts: string[] } } | null>(null)
  const coachTargetScoreRef = useRef(0)
  const formBySet = useRef(new Map<string, FormTotals>())
  const aiCoachScoreRef = useRef<number | null>(null)
  const [displayCoachScore, setDisplayCoachScore] = useState<number | null>(null)
  const [coachVoiceOn, setCoachVoiceOn] = useState(false)
  const [coachBusy, setCoachBusy] = useState(false)
  const [coachError, setCoachError] = useState('')
  const [poseStatus, setPoseStatus] = useState<'off' | 'loading' | 'searching' | 'tracking' | 'unavailable'>('off')
  const [poseError, setPoseError] = useState('')
  const coachVideoRef = useRef<HTMLVideoElement>(null)
  const coachCaptureRef = useRef<HTMLCanvasElement>(null)
  const coachOverlayRef = useRef<HTMLCanvasElement>(null)
  const poseLandmarksRef = useRef<Array<{ x: number; y: number; visibility: number }> | null>(null)
  const activeMovementNameRef = useRef<string | undefined>(undefined)
  const coachFrameBufferRef = useRef<Array<{ image: string; landmarks: Array<{ x: number; y: number; visibility: number }> }>>([])
  const coachStreamRef = useRef<MediaStream | null>(null)
  const coachRequestRef = useRef(false)
  const spokenCueRef = useRef({ text: '', at: 0 })
  const lastT = useRef(0)

  const startIdx = startId ? Math.max(0, list.findIndex((e) => e.id === startId)) : 0
  const W = useRef<WState>({
    i: startIdx, set: 1, phase: 'work', rest: 0, restTotal: 0,
    sw: { running: false, remaining: 0, endAt: 0, targetSeconds: 0, pausedByWorkout: false },
    records: {}, setsDone: {}, done: [...initialDone.filter((id) => list.some((e) => e.id === id))],
    t0: Date.now(), paused: false, pausedAt: 0, pausedTotal: 0,
    fin: false, saving: false, saved: false, prs: [], skillAdvances: [],
  })
  const savedRef = useRef(false)
  const closeRef = useRef<() => void>(() => onClose())
  const activeMovement = list[W.current.i]
  const activeMovementId = activeMovement?.id
  const activeMovementName = activeMovement?.name
  activeMovementNameRef.current = activeMovementName

  useEffect(() => {
    let cancelled = false
    setCoachInstructions(activeMovement?.notes ?? '')
    void api.catalog().then((catalog) => {
      const movement = (catalog.exercises ?? []).find((item: any) => item.name?.toLowerCase() === activeMovementName?.toLowerCase())
      if (cancelled || !movement) return
      const guide = [
        movement.movement_pattern ? `Movement pattern: ${movement.movement_pattern}` : '',
        'How to perform:', movement.instructions,
        ...(movement.instruction_steps?.length ? movement.instruction_steps : exerciseHowToSteps(movement as ExerciseLibraryItem)),
        movement.technique_cues?.length ? `Technique cues: ${movement.technique_cues.join('; ')}` : '',
        movement.common_mistakes?.length ? `Common mistakes to check: ${movement.common_mistakes.join('; ')}` : '',
        movement.safety_notes ? `Safety: ${movement.safety_notes}` : '',
      ].filter(Boolean).join('\n')
      setCoachInstructions([activeMovement?.notes, guide].filter(Boolean).join('\n'))
    }).catch(() => undefined)
    return () => { cancelled = true }
    // Load the library instructions for the movement currently shown in the trainer.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeMovementId])

  useEffect(() => {
    if (!coachCameraOn) return
    let disposed = false
    if (!navigator.mediaDevices?.getUserMedia) {
      setCoachError('Camera access needs a supported browser and a secure HTTPS connection.')
      setCoachCameraOn(false)
      return
    }
    void fetch('/api/form-coach').then(async (response) => {
      const body = await response.json()
      if (!response.ok) throw new Error(body.error || 'Could not check AI coach settings.')
      if (!body.configured) throw new Error('Ask an admin to configure the workout coach in Settings.')
      if (disposed) return null
      return navigator.mediaDevices.getUserMedia({ video: { facingMode: 'user', width: { ideal: 1280 }, height: { ideal: 720 }, aspectRatio: { ideal: 16 / 9 } }, audio: false })
    })
      .then((stream) => {
        if (!stream) return
        if (disposed) { stream.getTracks().forEach((track) => track.stop()); return }
        coachStreamRef.current = stream
        if (coachVideoRef.current) { coachVideoRef.current.srcObject = stream; void coachVideoRef.current.play().catch(() => undefined) }
      })
      .catch((error: unknown) => {
        if (disposed) return
        setCoachError(error instanceof Error ? error.message : 'Camera access was blocked.')
        setCoachCameraOn(false)
      })
    return () => {
      disposed = true
      coachStreamRef.current?.getTracks().forEach((track) => track.stop())
      coachStreamRef.current = null
      if (coachVideoRef.current) coachVideoRef.current.srcObject = null
    }
  }, [coachCameraOn])

  useEffect(() => {
    if (!coachCameraOn) { setPoseStatus('off'); return }
    let cancelled = false
    let raf = 0
    let detector: { detectForVideo: (video: HTMLVideoElement, timestamp: number) => { landmarks?: Array<Array<{ x: number; y: number; visibility?: number }>> }; close: () => void } | undefined
    let lastProcessed = -1
    let lastLocalScoreAt = 0
    let lastKey = '', lastAt = 0, phase: 'start' | 'extended' | 'bent' = 'start', repMin = 100
    let shownStatus: 'searching' | 'tracking' = 'searching'
    setPoseError('')
    setPoseStatus('loading')
    const edges = [[0,1],[1,2],[2,3],[3,7],[0,4],[4,5],[5,6],[6,8],[9,10],[0,11],[0,12],[11,12],[11,13],[13,15],[15,17],[15,19],[15,21],[17,19],[12,14],[14,16],[16,18],[16,20],[16,22],[18,20],[11,23],[12,24],[23,24],[23,25],[25,27],[27,29],[27,31],[29,31],[24,26],[26,28],[28,30],[28,32],[30,32]]
    async function start() {
      try {
        const importModule = new Function('url', 'return import(url)') as (url: string) => Promise<any>
        const { FilesetResolver, PoseLandmarker } = await importModule('https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@latest/vision_bundle.mjs')
        const files = await FilesetResolver.forVisionTasks('https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@latest/wasm')
        const baseOptions = { modelAssetPath: 'https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_lite/float16/1/pose_landmarker_lite.task' }
        try { detector = await PoseLandmarker.createFromOptions(files, { baseOptions: { ...baseOptions, delegate: 'GPU' }, runningMode: 'VIDEO', numPoses: 1 }) }
        catch { detector = await PoseLandmarker.createFromOptions(files, { baseOptions: { ...baseOptions, delegate: 'CPU' }, runningMode: 'VIDEO', numPoses: 1 }) }
        if (cancelled) { detector?.close(); return }
        const draw = () => {
          if (cancelled) return
          const video = coachVideoRef.current, canvas = coachOverlayRef.current
          if (video && canvas && video.readyState >= 2 && video.videoWidth && video.currentTime !== lastProcessed) {
            lastProcessed = video.currentTime
            if (canvas.width !== video.videoWidth || canvas.height !== video.videoHeight) { canvas.width = video.videoWidth; canvas.height = video.videoHeight }
            const ctx = canvas.getContext('2d')
            if (ctx) {
              ctx.clearRect(0, 0, canvas.width, canvas.height)
              let points: Array<{ x: number; y: number; visibility?: number }> | undefined
              try { points = detector?.detectForVideo(video, performance.now()).landmarks?.[0] }
              catch (error) {
                const message = error instanceof Error ? error.message : 'Pose tracking failed.'
                setPoseError(message.slice(0, 180)); setPoseStatus('unavailable'); return
              }
              poseLandmarksRef.current = points && points.length >= 33 ? points.slice(0, 33).map(point => ({ x: point.x, y: point.y, visibility: point.visibility ?? 0 })) : null
              if (performance.now() - lastLocalScoreAt >= 180) {
                lastLocalScoreAt = performance.now()
                const measured = localPoseFormScore(activeMovementNameRef.current ?? '', poseLandmarksRef.current)
                const localScore = measured ?? 0
                const aiScore = aiCoachScoreRef.current
                const isHang = /dead hang|scap/.test(activeMovementNameRef.current ?? '')
                const hangHint = 'Hang score needs both arms overhead, with elbows, wrists and hips in frame.'
                if (isHang && localScore < 55) setCoachError(previous => previous === hangHint ? previous : hangHint)
                else setCoachError(previous => previous === hangHint ? '' : previous)
                const nextScore = aiScore == null || (isHang && localScore < 60) ? localScore : Math.round(localScore * 0.65 + aiScore * 0.35)
                coachTargetScoreRef.current = nextScore
                const w = W.current, ex = list[w.i]
                const timed = ex?.metric === 'hold' || ex?.metric === 'duration'
                if (!ex || measured == null || w.fin || w.paused || w.phase === 'rest' || (timed && !w.sw.running)) {
                  lastAt = 0
                  phase = 'start'
                } else {
                  const key = JSON.stringify([ex.id, w.set])
                  const now = performance.now()
                  const dt = key === lastKey && lastAt && now - lastAt < 750 ? now - lastAt : 0
                  if (!dt) phase = 'start'
                  lastKey = key
                  lastAt = now
                  const totals = formBySet.current.get(key) ?? { ms: 0, weighted: 0, observed: 0, good: 0 }
                  totals.ms += dt
                  totals.weighted += dt * nextScore
                  formBySet.current.set(key, totals)
                  const joints = ex.metric === 'reps' && repJoint(ex.name)
                  const angle = joints && poseLandmarksRef.current ? repAngle(poseLandmarksRef.current, joints, video.videoWidth/video.videoHeight) : null
                  if (angle == null) phase = 'start'
                  else {
                    repMin = Math.min(repMin, nextScore)
                    if (angle >= 155) {
                      if (phase === 'bent') {
                        totals.observed++
                        if (repMin >= 80) totals.good++
                      }
                      phase = 'extended'
                      repMin = nextScore
                    } else if (angle <= 100 && phase === 'extended') phase = 'bent'
                  }
                }
              }
              const visible = Boolean(points && points.length >= 33 && [11,12,13,14,15,16,23,24].some(index => (points?.[index]?.visibility ?? 0) > 0.35))
              const nextStatus = visible ? 'tracking' : 'searching'
              if (shownStatus !== nextStatus) { shownStatus = nextStatus; setPoseStatus(nextStatus) }
              if (visible && points) {
                ctx.lineCap = 'round'; ctx.lineJoin = 'round'; ctx.lineWidth = Math.max(3, canvas.width * 0.006); ctx.strokeStyle = 'rgba(201,229,0,.92)'
                for (const [a,b] of edges) {
                  if ((points[a].visibility ?? 1) < 0.35 || (points[b].visibility ?? 1) < 0.35) continue
                  ctx.beginPath(); ctx.moveTo(points[a].x * canvas.width, points[a].y * canvas.height); ctx.lineTo(points[b].x * canvas.width, points[b].y * canvas.height); ctx.stroke()
                }
                for (let index = 0; index < 33; index++) {
                  const p = points[index]
                  if ((p.visibility ?? 1) < 0.35) continue
                  const rightSide = [12,14,16,24,26,28,30,32].includes(index)
                  ctx.beginPath(); ctx.arc(p.x * canvas.width, p.y * canvas.height, Math.max(4, canvas.width * 0.009), 0, Math.PI * 2)
                  ctx.fillStyle = rightSide ? '#59a8ff' : '#35d5bd'; ctx.fill()
                  ctx.lineWidth = Math.max(1.5, canvas.width * 0.003); ctx.strokeStyle = '#101414'; ctx.stroke()
                }
              }
            }
          }
          raf = window.requestAnimationFrame(draw)
        }
        raf = window.requestAnimationFrame(draw)
      } catch (error) {
        if (!cancelled) {
          const message = error instanceof Error ? error.message : 'Pose model could not load.'
          setPoseError(message.slice(0, 180)); setPoseStatus('unavailable')
          console.error('Live pose tracking failed to initialize:', error)
        }
      }
    }
    void start()
    return () => {
      cancelled = true
      window.cancelAnimationFrame(raf)
      detector?.close()
      const ctx = coachOverlayRef.current?.getContext('2d')
      if (ctx && coachOverlayRef.current) ctx.clearRect(0, 0, coachOverlayRef.current.width, coachOverlayRef.current.height)
    }
  }, [coachCameraOn])

  useEffect(() => {
    if (!coachCameraOn) return
    setCoachFeedback(null); setDisplayCoachScore(0); coachTargetScoreRef.current = 0; setCoachError(''); poseLandmarksRef.current = null; coachFrameBufferRef.current = []; aiCoachScoreRef.current = null
    let lastRequestAt = 0
    const timer = window.setInterval(() => {
      const video = coachVideoRef.current, canvas = coachCaptureRef.current
      if (!video || !canvas || video.readyState < 2 || !video.videoWidth) return
      const points = poseLandmarksRef.current
      const required = exerciseLandmarkIds(activeMovementName ?? '')
      const visibleIds = required.filter(index => (points?.[index]?.visibility ?? 0) >= 0.45)
      if (!points || visibleIds.length < 2) {
        coachFrameBufferRef.current = []
        coachTargetScoreRef.current = 0
        setCoachFeedback(null)
        setCoachError('Body not tracked — move back into frame to resume form scoring.')
        return
      }
      canvas.width = 512; canvas.height = Math.round(512 * video.videoHeight / video.videoWidth)
      const context = canvas.getContext('2d')
      if (!context) return
      context.drawImage(video, 0, 0, canvas.width, canvas.height)
      const image = canvas.toDataURL('image/jpeg', 0.62).split(',')[1]
      coachFrameBufferRef.current = [...coachFrameBufferRef.current, { image, landmarks: points }].slice(-3)
      const now = Date.now()
      if (coachFrameBufferRef.current.length < 3 || coachRequestRef.current || now - lastRequestAt < 4000) return
      coachRequestRef.current = true; lastRequestAt = now
      setCoachBusy(true)
      const coverage = { visible: visibleIds.length, total: required.length, parts: visibleIds.map(index => POSE_PART_NAMES[index]) }
      const frames = coachFrameBufferRef.current
      void fetch('/api/form-coach', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ exercise: activeMovementName, instructions: coachInstructions, frames, coverage }) })
        .then(async (response) => {
          const body = await response.json()
          if (!response.ok) throw new Error(body.error || 'Live coaching request failed.')
          const latestPoints = poseLandmarksRef.current
          const latestVisible = required.filter(index => (latestPoints?.[index]?.visibility ?? 0) >= 0.45).length
          if (!latestPoints || latestVisible < 2) {
            setCoachFeedback(null)
            setCoachError('Body not tracked — move back into frame to resume form scoring.')
            return
          }
          setCoachError(''); setCoachFeedback(body)
          if (Number.isFinite(body.score)) aiCoachScoreRef.current = Math.max(0, Math.min(100, Math.round(body.score)))
        })
        .catch((error: unknown) => setCoachError(error instanceof Error ? error.message : 'Live coaching request failed.'))
        .finally(() => { coachRequestRef.current = false; setCoachBusy(false) })
    }, 700)
    return () => window.clearInterval(timer)
  }, [coachCameraOn, coachInstructions, activeMovementId, activeMovementName])

  useEffect(() => { setCoachFeedback(null); setDisplayCoachScore(null); coachTargetScoreRef.current = 0; setCoachError(''); aiCoachScoreRef.current = null; spokenCueRef.current = { text: '', at: 0 } }, [activeMovementId])

  useEffect(() => {
    if (!coachCameraOn) return
    const timer = window.setInterval(() => {
      setDisplayCoachScore(current => {
        const target = coachTargetScoreRef.current
        if (current == null || current === target) return target
        return current + (target > current ? 1 : -1)
      })
    }, 50)
    return () => window.clearInterval(timer)
  }, [coachCameraOn])

  useEffect(() => {
    if (!coachVoiceOn || !coachFeedback || coachFeedback.status !== 'adjust' || coachFeedback.confidence === 'low' || !('speechSynthesis' in window)) return
    const now = Date.now()
    if (spokenCueRef.current.text === coachFeedback.feedback || now - spokenCueRef.current.at < 45_000) return
    spokenCueRef.current = { text: coachFeedback.feedback, at: now }
    window.speechSynthesis.cancel()
    window.speechSynthesis.speak(new SpeechSynthesisUtterance(coachFeedback.feedback))
  }, [coachFeedback, coachVoiceOn])

  // Prefill the inputs for an exercise: show the LAST value you already logged
  // for it (so going back shows your real numbers), else the plan's target.
  const resetActuals = (ex?: FlatExercise) => {
    W.current.sw = { running: false, remaining: 0, endAt: 0, targetSeconds: 0, pausedByWorkout: false }
    if (!ex) return
    const recs = W.current.records[ex.id] ?? []
    const last = recs[recs.length - 1]
    if (ex.metric === 'reps' || ex.metric === 'distance') {
      setActReps(last?.reps != null ? String(last.reps) : (firstNum(ex.reps) ? String(firstNum(ex.reps)) : ''))
      setActWeight(last?.weightKg != null ? String(last.weightKg) : (ex.weightKg ? String(ex.weightKg) : ''))
      setActHold('')
    } else {
      setActHold(last?.holdSeconds != null ? String(last.holdSeconds) : (parseHold(ex.holdSeconds) ? String(parseHold(ex.holdSeconds)) : ''))
      setActReps(''); setActWeight('')
    }
  }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => { resetActuals(list[startIdx]) }, [])

  const elapsed = () => { const w = W.current; const now = w.paused ? w.pausedAt : Date.now(); return Math.floor((now - w.t0 - w.pausedTotal) / 1000) }
  const holdRemaining = () => {
    const timer = W.current.sw
    return timer.running ? Math.max(0, Math.ceil((timer.endAt - Date.now()) / 1000)) : timer.remaining
  }

  useEffect(() => {
    const id = setInterval(() => {
      const w = W.current
      if (w.fin || w.paused) { force(); return }
      if (w.phase === 'rest') {
        const now = Date.now()
        if (now - lastT.current >= 950) { lastT.current = now; w.rest--; if (w.rest <= 0) { beep(880, 180); w.phase = 'work'; w.set++; w.notice = undefined } }
      }
      if (w.sw.running) {
        w.sw.remaining = Math.max(0, Math.ceil((w.sw.endAt - Date.now()) / 1000))
        if (w.sw.remaining === 0) {
          const heldFor = w.sw.targetSeconds
          w.sw.running = false
          w.notice = `Set ${w.set} complete · logged automatically`
          beep(1040, 260)
          completeSet(heldFor)
          return
        }
      }
      force()
    }, 1000)
    return () => clearInterval(id)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') closeRef.current() }
    window.addEventListener('keydown', onKey); document.body.style.overflow = 'hidden'
    return () => { window.removeEventListener('keydown', onKey); document.body.style.overflow = '' }
  }, [])

  const curIsTimed = () => { const e = list[W.current.i]; return e && (e.metric === 'hold' || e.metric === 'duration') }

  // Remaining time while the target countdown is active; actual held time otherwise.
  const heldNow = () => {
    const w = W.current
    if (w.sw.running || w.sw.remaining > 0) return holdRemaining()
    const e = list[w.i]
    return actHold !== '' ? Number(actHold) : parseHold(e?.holdSeconds)
  }
  const toggleHoldTimer = () => {
    const w = W.current, timer = w.sw
    w.notice = undefined
    if (timer.running) {
      timer.remaining = holdRemaining()
      timer.running = false
    } else {
      const seconds = Math.round(Number(actHold) || parseHold(list[w.i]?.holdSeconds))
      if (seconds <= 0) return
      timer.targetSeconds = timer.remaining > 0 ? timer.targetSeconds : seconds
      timer.remaining = timer.remaining > 0 ? timer.remaining : seconds
      timer.endAt = Date.now() + timer.remaining * 1000
      timer.running = true
    }
    force()
  }

  function completeSet(autoHeldSeconds?: number) {
    const w = W.current, cur = list[w.i]
    if (!cur) return
    if (autoHeldSeconds == null) w.notice = undefined
    const rec: SetRecord = { set: w.set }
    const formKey = JSON.stringify([cur.id, w.set])
    rec.form = formBySet.current.get(formKey)
    formBySet.current.delete(formKey)
    if (cur.metric === 'reps' || cur.metric === 'distance') {
      rec.reps = Number(actReps) || firstNum(cur.reps) || 0
      if (actWeight) rec.weightKg = Number(actWeight) || undefined
    } else {
      rec.holdSeconds = autoHeldSeconds ?? (heldNow() || 0)
    }
    ;(w.records[cur.id] ??= []).push(rec)
    w.setsDone[cur.id] = Math.max(w.setsDone[cur.id] || 0, w.set)

    if (w.set >= cur.sets) {
      if (!w.done.includes(cur.id)) w.done.push(cur.id)
      onPersistDone([...w.done])
      if (w.i < list.length - 1) { w.i++; w.set = 1; w.phase = 'work'; resetActuals(list[w.i]); force() }
      else { void finish() }
      return
    }
    // next set of same exercise
    if (cur.restSeconds > 0) { w.phase = 'rest'; w.rest = w.restTotal = cur.restSeconds; lastT.current = Date.now() }
    else { w.set++ }
    W.current.sw = { running: false, remaining: 0, endAt: 0, targetSeconds: 0, pausedByWorkout: false }
    force()
  }

  // Save the session (guarded so it only persists once). Called by Finish and
  // also when closing the trainer, so completed sets/times are never lost.
  async function persistSession() {
    const w = W.current
    if (savedRef.current) return
    if (Object.keys(w.records).length === 0) return // nothing logged → nothing to save
    savedRef.current = true
    const secs = elapsed()
    const exercises = list.map((e) => {
      const recs = w.records[e.id] ?? []
      return {
        exerciseId: e.id, name: e.name, metric: e.metric,
        targetSets: e.sets, targetReps: e.reps, targetHold: e.holdSeconds,
        skipped: recs.length === 0, form: combineForm(recs.map(r => r.form)),
        sets: recs.map((r) => ({ reps: r.reps, weightKg: r.weightKg, holdSeconds: r.holdSeconds, done: true })),
      }
    })
    const totalSets = Object.values(w.setsDone).reduce((a, b) => a + b, 0)
    const totalReps = list.reduce((a, e) => a + (w.records[e.id] ?? []).reduce((s, r) => s + (r.reps || 0), 0), 0)
    const totalVolumeKg = list.reduce((a, e) => a + (w.records[e.id] ?? []).reduce((s, r) => s + (r.reps || 0) * (r.weightKg || 0), 0), 0)
    try {
      const saved = await api.saveSession({
        date: todayIso(), startedAt: new Date(w.t0).toISOString(), finishedAt: new Date().toISOString(),
        dayKey: day.key, title: day.title, durationSeconds: secs, exercises, totalSets, totalReps, totalVolumeKg, prs: [],
      })
      w.skillAdvances = saved.skillAdvances ?? []
      if (saved.skillSyncError) w.skillSyncWarning = saved.skillSyncError
      else {
        try {
          const skillData = await api.getSkills()
          cacheSet('skills', skillData.skills ?? [])
        } catch { /* the session itself is already saved */ }
      }
      w.prs = await recordPRs()
      if (currentWeek && w.done.length > 0) {
        try { await api.markProgrammeDay(currentWeek, day.key, 'completed') } catch { /* non-fatal */ }
      }
    } catch (e) {
      w.saveErr = e instanceof Error ? e.message : 'Could not save session.'
      savedRef.current = false // allow a retry
    }
  }

  async function finish() {
    const w = W.current
    setCoachCameraOn(false)
    w.fin = true
    onPersistDone([...w.done])
    w.summary = { secs: elapsed(), ex: w.done.length, total: list.length, sets: Object.values(w.setsDone).reduce((a, b) => a + b, 0) }
    w.saving = true; force()
    await persistSession()
    w.saving = false; w.saved = true; force()
  }

  // Closing the trainer saves any completed sets first (partial workouts count).
  const handleClose = () => {
    if (!savedRef.current && Object.keys(W.current.records).length > 0) {
      void persistSession().finally(onClose)
    } else {
      onClose()
    }
  }
  closeRef.current = handleClose

  // Record a personal best for EVERY exercise logged this session. Built-in
  // movements (push-ups, pull-ups, holds…) map to catalog metrics so the
  // Dashboard tiles update; anything else gets its own auto-created metric so a
  // new best still shows up in the Progress tracker. A best is only saved when
  // it beats your previous best for that exercise.
  async function recordPRs(): Promise<string[]> {
    const prs: string[] = []
    try {
      const m = await api.getMetrics() // { entries: [{metricId, value, date}] }
      const best: Record<string, number> = {}
      for (const en of m.entries as { metricId: string; value: number }[]) {
        best[en.metricId] = Math.max(best[en.metricId] ?? -Infinity, en.value)
      }
      for (const e of list) {
        const recs = W.current.records[e.id] ?? []
        if (recs.length === 0) continue // not performed this session
        const mapped = exerciseMetric(e)
        const gen = mapped ? null : genericMetric(e)
        const id = mapped ? mapped.id : gen!.id
        const kind = mapped ? mapped.kind : gen!.kind
        const unit = mapped ? (mapped.kind === 'sec' ? 's' : ' reps') : (gen!.unit ? ` ${gen!.unit}` : '')
        const mine = recs.reduce((mx, r) => Math.max(mx, kind === 'reps' ? (r.reps || 0) : (r.holdSeconds || 0)), 0)
        if (mine <= 0) continue
        const prev = best[id]
        if (prev === undefined || mine > prev) {
          // Make sure a definition exists for custom exercises so the Progress
          // tracker can label the metric (built-in ones already have one).
          if (gen) {
            try {
              await api.ensureMetricDef({ id: gen.id, label: gen.label, unit: gen.unit, category: gen.category, higherIsBetter: gen.higherIsBetter })
            } catch { /* non-fatal — entry still saves */ }
          }
          await api.addMetricEntry({ metricId: id, date: todayIso(), value: mine })
          best[id] = mine
          prs.push(`${e.name}: ${mine}${unit}`)
        }
      }
    } catch { /* non-fatal */ }
    return prs
  }

  // Resume an exercise at its next un-done set (or last set if fully done).
  const goTo = (i: number) => { const w = W.current; w.i = i; w.set = Math.min((w.setsDone[list[i].id] || 0) + 1, list[i].sets); w.phase = 'work'; resetActuals(list[i]); force() }
  const nav = (d: number) => { const ni = W.current.i + d; if (ni < 0 || ni >= list.length) return; goTo(ni) }
  const jump = (i: number) => { goTo(i); setShowList(false) }
  const pause = () => {
    const w = W.current
    if (w.paused) {
      w.pausedTotal += Date.now() - w.pausedAt
      w.paused = false
      if (w.sw.pausedByWorkout && w.sw.remaining > 0) {
        w.sw.endAt = Date.now() + w.sw.remaining * 1000
        w.sw.running = true
        w.sw.pausedByWorkout = false
      }
    } else {
      w.paused = true
      w.pausedAt = Date.now()
      if (w.sw.running) {
        w.sw.remaining = holdRemaining()
        w.sw.running = false
        w.sw.pausedByWorkout = true
      }
    }
    force()
  }

  const w = W.current
  const donePct = Math.round((list.filter((x) => w.done.includes(x.id)).length / Math.max(1, list.length)) * 100)

  // ---- Finish summary ------------------------------------------------------
  if (w.fin && w.summary) {
    const sm = w.summary
    return createPortal(
      <Shell>
        <div className="mx-auto flex h-full w-full max-w-lg flex-col px-5 py-6">
          <div className="flex shrink-0 flex-col items-center text-center">
            <span className="mb-3 flex h-14 w-14 items-center justify-center rounded-2xl bg-lime/15 text-lime"><Icons.Trophy size={28} /></span>
            <span className="text-[11px] font-bold uppercase tracking-widest text-lime">Workout complete</span>
            <h2 className="mt-1 text-2xl font-bold text-white">{day.title}</h2>
            <p className="mt-1 text-sm text-muted">
              {w.saving ? 'Saving your session…' : w.saveErr ? w.saveErr : sm.ex === sm.total ? 'Saved. Every exercise finished.' : `Saved — ${sm.total - sm.ex} exercise(s) left open.`}
            </p>
            <div className="mt-4 grid w-full grid-cols-3 gap-3">
              {[['Total time', fmt(sm.secs)], ['Exercises', `${sm.ex}/${sm.total}`], ['Sets logged', String(sm.sets)]].map(([l, v]) => (
                <div key={l} className="rounded-2xl border border-line bg-ink-700 p-4">
                  <div className="text-xl font-bold text-white">{v}</div>
                  <div className="mt-0.5 text-[11px] uppercase tracking-wide text-muted-soft">{l}</div>
                </div>
              ))}
            </div>
            {w.prs.length > 0 && (
              <div className="mt-4 w-full rounded-2xl border border-lime/30 bg-lime/10 p-3 text-left">
                <div className="mb-1.5 flex items-center gap-1.5 text-xs font-bold uppercase tracking-wide text-lime"><Icons.TrendingUp size={14} /> New personal bests</div>
                <ul className="space-y-0.5 text-sm text-white">{w.prs.map((p) => <li key={p}>• {p}</li>)}</ul>
              </div>
            )}
          </div>
          {w.skillAdvances.length > 0 && (
            <div className="mt-4 w-full rounded-2xl border border-lime/30 bg-lime/10 p-3 text-left">
              <div className="mb-1.5 flex items-center gap-1.5 text-xs font-bold uppercase tracking-wide text-lime"><Icons.Sparkles size={14} /> Skill progression unlocked</div>
              <ul className="space-y-0.5 text-sm text-white">{w.skillAdvances.map((step) => <li key={step}>{step}</li>)}</ul>
            </div>
          )}
          {w.skillSyncWarning && (
            <div role="status" className="mt-3 w-full rounded-xl border border-amber-300/25 bg-amber-300/[0.07] px-3 py-2 text-left text-xs leading-relaxed text-amber-100/90">
              Skill progress could not sync for this session. {w.skillSyncWarning}
            </div>
          )}
          <ul className="mt-5 min-h-0 flex-1 space-y-1.5 overflow-y-auto text-left">
            {list.map((e) => {
              const dn = w.done.includes(e.id)
              const recs = w.records[e.id] ?? []
              const totals = recs.reduce((sum, r) => {
                if (r.form) {
                  sum.ms += r.form.ms
                  sum.weighted += r.form.weighted
                  sum.good += r.form.good
                  sum.observed += r.form.observed
                }
                return sum
              }, { ms: 0, weighted: 0, good: 0, observed: 0 })
              const detail = recs.length
                ? recs.map((r) => (r.holdSeconds != null ? `${r.holdSeconds}s` : `${r.reps ?? 0}${r.weightKg ? `×${r.weightKg}kg` : ''}`)).join(', ')
                : '—'
              return (
                <li key={e.id} className="flex items-center gap-2.5 rounded-xl border border-line bg-ink-700/60 px-3 py-2">
                  <span className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full ${dn ? 'bg-lime text-ink-900' : 'bg-ink-500 text-muted-soft'}`}>
                    {dn ? <Icons.Check size={13} strokeWidth={3} /> : <Icons.X size={13} />}
                  </span>
                  <span className="min-w-0 flex-1 text-sm text-white">{e.name}
                    <small className="block text-muted-soft">{totals.ms > 0
                      ? `${Math.round(totals.weighted / totals.ms)}% average form · ${(totals.ms / 1000).toFixed(1)}s scored`
                      : 'No scored time'}</small>
                    {e.metric === 'reps' && totals.ms > 0 && <small className="block text-muted-soft">{repJoint(e.name)
                      ? `${totals.good}/${totals.observed} tracked reps met 80% form` : 'Rep quality unavailable'}</small>}
                  </span>
                  <span className="shrink-0 text-[11px] text-muted-soft">{detail}</span>
                </li>
              )
            })}
          </ul>
          <button onClick={onClose} disabled={w.saving} className="mt-5 inline-flex h-12 shrink-0 items-center justify-center gap-2 self-center rounded-xl bg-gradient-to-b from-lime-300 to-lime-500 px-7 text-sm font-bold text-ink-900 shadow-go transition hover:brightness-105 disabled:opacity-50">
            {w.saving ? 'Saving…' : 'Done'} {!w.saving && <Icons.Check size={16} strokeWidth={3} />}
          </button>
        </div>
      </Shell>,
      document.body,
    )
  }

  const cur = list[w.i]
  if (!cur) {
    return createPortal(
      <Shell><div className="flex h-full items-center justify-center px-6 text-center"><div><p className="text-sm text-muted">This day has no exercises yet.</p><button onClick={onClose} className="mt-4 rounded-xl border border-line-strong bg-ink-600 px-5 py-2.5 text-sm font-semibold text-white">Close</button></div></div></Shell>,
      document.body,
    )
  }

  const next = list[w.i + 1]
  const isTimed = curIsTimed()
  const R = 52, C = 2 * Math.PI * R

  const stepList = (
    <ol className="space-y-1">
      {list.map((e, i) => {
        const dn = w.done.includes(e.id)
        return (
          <li key={e.id}>
            <button onClick={() => jump(i)} className={`flex w-full items-center gap-3 rounded-xl border px-3 py-2 text-left transition ${i === w.i ? 'border-lime/40 bg-lime/10' : 'border-transparent hover:bg-ink-600'}`}>
              <span className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-[11px] font-bold ${dn ? 'bg-lime text-ink-900' : i === w.i ? 'border-2 border-lime text-lime' : 'bg-ink-500 text-muted-soft'}`}>{dn ? <Icons.Check size={13} strokeWidth={3} /> : i + 1}</span>
              <span className="min-w-0 flex-1"><span className="block truncate text-sm font-medium text-white">{e.name}</span><span className="block truncate text-[11px] text-muted">{e.sectionName} · {e.sets} × {targetLabel(e)}</span></span>
            </button>
          </li>
        )
      })}
    </ol>
  )

  const targetSeconds = Number(actHold) || parseHold(cur.holdSeconds)
  const countdown = w.sw.running || w.sw.remaining > 0 ? holdRemaining() : targetSeconds
  const setProgress = (w.setsDone[cur.id] || 0) / Math.max(1, cur.sets)

  return createPortal(
    <Shell>
      <div className="relative flex h-full min-h-0 flex-col bg-[radial-gradient(ellipse_at_top,_rgba(128,240,42,0.08),_transparent_48%)]">
        <header className="z-[1] flex shrink-0 items-center gap-2.5 border-b border-white/10 bg-ink-900/90 px-3 py-3 backdrop-blur-xl sm:gap-4 sm:px-6">
          <button onClick={handleClose} aria-label="Exit workout" className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-line bg-white/[0.04] text-muted transition hover:text-white"><Icons.X size={19} /></button>
          <div className="min-w-0 flex-1">
            <p className="truncate text-[10px] font-bold uppercase tracking-[0.16em] text-lime">{day.label} · {day.title}</p>
            <p className="truncate text-sm font-semibold text-white">Exercise {w.i + 1} <span className="font-normal text-muted">of {list.length}</span></p>
          </div>
          <div aria-label={`Workout elapsed time ${fmt(elapsed())}`} className="flex shrink-0 items-center gap-1.5 rounded-xl border border-line bg-white/[0.04] px-2 py-1.5 sm:gap-2 sm:px-3 sm:py-2">
            <Icons.Clock size={14} className="text-lime" />
            <span><span className="block text-[8px] font-semibold uppercase tracking-wider text-muted">Workout</span><span className="block font-mono text-xs font-bold leading-none tabular-nums text-white sm:text-sm">{fmt(elapsed())}</span></span>
          </div>
          <button onClick={pause} aria-label={w.paused ? 'Resume workout' : 'Pause workout'} className="inline-flex h-10 shrink-0 items-center gap-1.5 rounded-xl border border-line-strong bg-white/[0.06] px-2.5 text-xs font-semibold text-white transition hover:bg-white/10 sm:px-3">
            {w.paused ? <Icons.Play size={15} className="text-lime" /> : <Icons.Pause size={15} className="text-lime" />}<span className="hidden sm:inline">{w.paused ? 'Resume' : 'Pause'}</span>
          </button>
          <button onClick={() => setShowList(true)} aria-label="Open workout plan" className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-line bg-white/[0.04] text-muted transition hover:text-white"><Icons.ListChecks size={18} /></button>
        </header>

        <div className="h-1 shrink-0 bg-white/[0.06]"><div className="h-full bg-gradient-to-r from-lime-500 to-lime-300 transition-all duration-500" style={{ width: `${donePct}%` }} /></div>

        {w.notice && <div role="status" className="mx-auto mt-3 flex w-[calc(100%-2rem)] max-w-2xl items-center gap-2 rounded-xl border border-lime/25 bg-lime/10 px-3 py-2 text-xs font-semibold text-lime"><Icons.CheckCircle2 size={15} />{w.notice}</div>}

        <main className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 py-4 sm:px-6 sm:py-6">
          <div className={`mx-auto flex w-full flex-col ${coachCameraOn ? 'max-w-5xl' : 'max-w-xl'}`}>
            <div className="mx-auto w-full max-w-xl">
            {!coachCameraOn && <div className="mb-3 flex items-center justify-between text-[10px] font-bold uppercase tracking-[0.16em] text-muted">
              <span>Now training</span>
              <span className="rounded-full border border-line bg-white/[0.04] px-2.5 py-1 text-white">{cur.sectionName}</span>
            </div>}
            {!coachCameraOn && <div className="relative h-36 overflow-hidden rounded-2xl border border-white/10 shadow-2xl sm:h-48">
              <ExerciseMedia media={planExerciseVisualMedia(cur)} title={cur.name} movementPattern={cur.movementPattern} compact className="absolute inset-0" />
              <div className="absolute inset-0 bg-gradient-to-t from-black/55 via-transparent to-black/10" />
              <span className="absolute bottom-3 left-4 text-xs font-medium text-white/80">{day.title}</span>
              <span className="absolute bottom-3 right-4 rounded-full border border-white/15 bg-black/35 px-2.5 py-1 text-[10px] font-semibold text-white backdrop-blur">{w.i + 1} / {list.length}</span>
            </div>}

            {!coachCameraOn && <div className="mt-4 text-center">
              <h2 className="text-2xl font-bold tracking-tight text-white sm:text-3xl">{cur.name}</h2>
              <p className="mt-1.5 text-sm text-muted">Set <b className="text-white">{w.set}</b> of {cur.sets}<span className="px-2 text-white/20">·</span>Target <b className="text-white">{targetLabel(cur)}</b></p>
              <button onClick={() => { setCoachError(''); setCoachCameraOn((on) => !on) }} className={`mt-3 inline-flex items-center gap-2 rounded-lg border px-3 py-2 text-xs font-semibold transition ${coachCameraOn ? 'border-red-400/25 bg-red-400/[.07] text-red-200 hover:bg-red-400/10' : 'border-lime/25 bg-lime/[.07] text-lime hover:bg-lime/10'}`}><Icons.Activity size={15} />{coachCameraOn ? 'Turn camera off' : 'Turn on AI form coach'}</button>
              {!coachCameraOn && coachError && <p role="status" className="mt-2 text-xs text-amber-200">{coachError}</p>}
              <div className="mx-auto mt-3 flex max-w-[180px] gap-1.5" aria-label={`${Math.round(setProgress * 100)} percent of sets completed`}>
                {Array.from({ length: cur.sets }).map((_, k) => { const n = k + 1; const ok = (w.setsDone[cur.id] || 0) >= n; return <span key={k} className={`h-1.5 flex-1 rounded-full transition-colors ${ok ? 'bg-lime' : n === w.set ? 'bg-white/70' : 'bg-white/15'}`} /> })}
              </div>
            </div>}

            </div>

            {coachCameraOn && <section className="fixed inset-0 z-50 mb-0 flex h-[100dvh] w-screen flex-col overflow-hidden border-0 rounded-none bg-black text-left shadow-xl sm:relative sm:mb-4 sm:h-auto sm:w-full sm:rounded-2xl sm:border sm:border-lime/20">
              <div className="relative aspect-video bg-black max-sm:flex-1 max-sm:aspect-auto max-sm:min-h-0">
                <video ref={coachVideoRef} autoPlay muted playsInline className="h-full w-full object-contain max-sm:object-cover" aria-label="Workout form coach camera preview" />
                <canvas ref={coachOverlayRef} className="pointer-events-none absolute inset-0 h-full w-full object-contain max-sm:object-cover" aria-hidden="true" />
                <canvas ref={coachCaptureRef} className="hidden" />
                <div className="absolute left-3 top-3 flex gap-2"><span className="rounded-full border border-red-400/30 bg-black/65 px-2.5 py-1 text-[10px] font-bold text-white"><span className="mr-1.5 inline-block h-2 w-2 animate-pulse rounded-full bg-red-400" />CAMERA ON</span><span className="rounded-full border border-white/15 bg-black/65 px-2.5 py-1 text-[10px] font-bold text-white">{poseStatus === 'tracking' ? 'POSE TRACKING' : poseStatus === 'searching' ? 'FINDING BODY…' : poseStatus === 'unavailable' ? 'MARKERS UNAVAILABLE' : 'LOADING MARKERS…'}</span></div>
                <div className="absolute right-3 top-3 flex flex-col items-end gap-2"><button onClick={() => setCoachCameraOn(false)} className="rounded-lg border border-white/20 bg-black/75 px-3 py-2 text-[11px] font-semibold text-white shadow-lg backdrop-blur-sm">Turn camera off</button><div className="rounded-xl border border-lime/40 bg-black/75 px-3 py-2 text-right shadow-lg backdrop-blur-sm"><p className="text-[9px] font-bold uppercase tracking-wider text-lime">Form score</p><p className="text-2xl font-black leading-none tabular-nums text-white">{displayCoachScore ?? 0}%</p></div></div>
              </div>
              <div className="space-y-2.5 p-3.5 max-sm:absolute max-sm:inset-x-0 max-sm:bottom-0 max-sm:z-10 max-sm:bg-gradient-to-t max-sm:from-black max-sm:via-black/95 max-sm:to-transparent max-sm:px-4 max-sm:pb-[max(1rem,env(safe-area-inset-bottom))] max-sm:pt-12">
                <div className="flex items-center justify-between gap-3"><p className="text-[10px] font-bold uppercase tracking-[.14em] text-lime">AI coach · {cur.name}</p><div className="flex items-center gap-2"><button onClick={() => setCoachVoiceOn(value => !value)} className="rounded-md border border-white/10 px-2 py-1 text-[10px] text-white/80">Voice corrections {coachVoiceOn ? 'on' : 'off'}</button><span className="text-[10px] text-muted">{coachBusy ? 'AI cue…' : coachFeedback ? `${coachFeedback.confidence} confidence` : 'Live pose scoring'}</span></div></div>
                {poseStatus === 'unavailable' && poseError && <p role="status" className="text-[11px] leading-relaxed text-amber-200">Pose markers could not start: {poseError}</p>}
                <p aria-live="polite" className={`text-sm leading-relaxed ${coachFeedback?.status === 'adjust' ? 'text-amber-100' : 'text-white'}`}>{coachError || coachFeedback?.feedback || 'Hold a steady camera angle with your full body visible. The coach will check a frame every few seconds.'}</p>
                <div className="flex items-center gap-2 border-t border-white/10 pt-2 max-sm:mt-1">
                  <span className="hidden shrink-0 rounded-lg border border-white/10 bg-black/40 px-2.5 py-1.5 text-[10px] text-white/80 max-sm:inline-flex">WORKOUT <b className="ml-1 font-mono tabular-nums text-white">{fmt(elapsed())}</b></span>
                  {w.phase === 'rest' ? <span className="hidden shrink-0 rounded-lg border border-amber-200/20 bg-amber-200/10 px-2.5 py-1.5 text-[10px] text-amber-100 max-sm:inline-flex">REST LEFT <b className="ml-1 font-mono tabular-nums">{fmt(w.rest)}</b></span> : cur.restSeconds > 0 && <span className="hidden shrink-0 rounded-lg border border-white/10 bg-black/40 px-2.5 py-1.5 text-[10px] text-white/70 max-sm:inline-flex">REST AFTER SET <b className="ml-1 font-mono tabular-nums text-white">{fmt(cur.restSeconds)}</b></span>}
                  <span className="min-w-0 flex-1 truncate rounded-lg border border-lime/20 bg-lime/5 px-2.5 py-1.5 text-[10px] text-white/80">NEXT <b className="ml-1 font-semibold text-lime">{next?.name ?? 'Workout finish'}</b>{next && <span className="ml-1 text-white/50">· {targetLabel(next)}</span>}</span>
                </div>
                <p className="hidden text-[10px] leading-relaxed text-muted sm:block">Camera frames are sent to the AI provider selected by your platform admin.</p>
              </div>
            </section>}

            <div className="mx-auto w-full max-w-xl">
            {!coachCameraOn && <section className="mt-3 flex items-center gap-3 rounded-2xl border border-white/10 bg-white/[0.025] px-3.5 py-3">
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-white/[0.06] text-lime"><Icons.ChevronRight size={19} /></span>
              <div className="min-w-0 flex-1">
                <p className="text-[9px] font-bold uppercase tracking-[0.16em] text-muted">{next ? 'Up next' : 'Workout finish'}</p>
                <p className="truncate text-sm font-semibold text-white">{next ? next.name : 'Last exercise — you are nearly there'}</p>
              </div>
              {next && <span className="shrink-0 text-[10px] text-muted">{targetLabel(next)}</span>}
            </section>}

            <section className="mt-5 rounded-2xl border border-white/10 bg-white/[0.045] p-4 shadow-xl sm:p-5">
              {w.phase === 'rest' ? (
                <div className="flex flex-col items-center text-center">
                  <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-muted">Rest before next set</p>
                  <div className="mt-2 font-mono text-5xl font-bold tabular-nums tracking-tight text-white">{fmt(w.rest)}</div>
                  <p className="mt-1 text-xs text-muted">Your next set starts automatically at zero.</p>
                  <div className="mt-4 flex w-full gap-2">
                    <button onClick={() => { w.rest += 15; w.restTotal += 15; force() }} className="h-10 flex-1 rounded-xl border border-line-strong bg-white/[0.04] text-sm font-semibold text-white transition hover:bg-white/10">+15 sec</button>
                    <button onClick={() => { w.phase = 'work'; w.set++; w.notice = undefined; force() }} className="inline-flex h-10 flex-1 items-center justify-center gap-2 rounded-xl bg-gradient-to-b from-lime-300 to-lime-500 text-sm font-bold text-ink-900 shadow-go transition hover:brightness-105">Start set {w.set + 1}<Icons.SkipForward size={15} /></button>
                  </div>
                </div>
              ) : isTimed ? (
                <div className="flex flex-col items-center text-center">
                  <div className="flex w-full items-start justify-between gap-3 text-left">
                    <div><p className="text-[10px] font-bold uppercase tracking-[0.18em] text-muted">Hold timer</p><p className="mt-1 text-xs text-muted">Timer completion logs this set for you.</p></div>
                    <label className="flex shrink-0 flex-col items-end gap-1 text-[9px] font-bold uppercase tracking-wider text-muted">Timer length
                      <span className="flex h-9 items-center gap-1 rounded-lg border border-line-strong bg-ink-900/70 px-2 focus-within:border-lime/50">
                        <input type="number" min={1} value={actHold} onChange={(e) => setActHold(e.target.value)} disabled={w.sw.running || w.sw.remaining > 0} aria-label="Hold timer length in seconds" className="h-full w-12 bg-transparent text-right text-sm font-semibold text-white outline-none disabled:opacity-60" />
                        <span className="text-[10px] font-medium normal-case text-muted">sec</span>
                      </span>
                    </label>
                  </div>
                  <div className="relative mt-3 h-36 w-36">
                    <svg viewBox="0 0 120 120" className="h-full w-full -rotate-90"><circle cx={60} cy={60} r={R} fill="none" stroke="rgba(255,255,255,0.08)" strokeWidth={7} /><circle cx={60} cy={60} r={R} fill="none" stroke="#80F02A" strokeWidth={7} strokeLinecap="round" strokeDasharray={C} strokeDashoffset={C * (1 - (targetSeconds ? countdown / (w.sw.targetSeconds || targetSeconds) : 0))} style={{ transition: 'stroke-dashoffset 250ms linear' }} /></svg>
                    <div className="absolute inset-0 flex flex-col items-center justify-center"><span className="text-[9px] font-bold uppercase tracking-[0.18em] text-muted">{w.sw.running ? 'Hold now' : w.sw.remaining > 0 ? 'Paused' : 'Ready'}</span><span className="mt-1 font-mono text-4xl font-bold tabular-nums tracking-tight text-white">{fmt(countdown)}</span></div>
                  </div>
                  <button onClick={toggleHoldTimer} disabled={w.paused || (!w.sw.running && w.sw.remaining === 0 && targetSeconds <= 0)} className="mt-3 inline-flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-b from-lime-300 to-lime-500 text-sm font-bold text-ink-900 shadow-go transition hover:brightness-105 disabled:cursor-not-allowed disabled:opacity-50">
                    {w.sw.running ? <><Icons.Pause size={17} />Pause hold timer</> : w.sw.remaining > 0 ? <><Icons.Play size={17} />Resume hold timer</> : targetSeconds > 0 ? <><Icons.Timer size={17} />Start {fmt(targetSeconds)} countdown</> : 'Enter a timer length'}
                  </button>
                  {!w.sw.running && w.sw.remaining === 0 && <button onClick={() => completeSet()} className="mt-2 h-9 text-xs font-semibold text-muted transition hover:text-white">Log actual time manually</button>}
                </div>
              ) : (
                <div className="flex flex-col items-center">
                  <p className="w-full text-left text-[10px] font-bold uppercase tracking-[0.18em] text-muted">Record this set</p>
                  <div className="mt-3 flex w-full flex-wrap items-center justify-center gap-2.5">
                    <button onClick={() => setActReps(String(Math.max(0, (Number(actReps) || 0) - 1)))} aria-label="Decrease reps" className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl border border-line-strong bg-ink-900/70 text-white hover:bg-white/10"><Icons.Minus size={18} /></button>
                    <div className="flex h-12 w-[88px] items-center justify-center rounded-xl border border-line-strong bg-ink-900/70 focus-within:border-lime/50"><input type="number" min={0} value={actReps} onChange={(e) => setActReps(e.target.value)} aria-label="Completed reps" className="h-full w-full bg-transparent text-center text-2xl font-bold text-white outline-none" /></div>
                    <button onClick={() => setActReps(String((Number(actReps) || 0) + 1))} aria-label="Increase reps" className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl border border-line-strong bg-ink-900/70 text-white hover:bg-white/10"><Icons.Plus size={18} /></button>
                    <span className="text-xs font-semibold uppercase tracking-wider text-muted">reps</span>
                    <label className="flex h-12 items-center gap-1 rounded-xl border border-line-strong bg-ink-900/70 px-3 focus-within:border-lime/50"><input type="number" min={0} value={actWeight} onChange={(e) => setActWeight(e.target.value)} placeholder="0" aria-label="Added weight in kilograms" className="h-full w-12 bg-transparent text-center text-base font-semibold text-white outline-none placeholder:text-muted-soft" /><span className="text-xs text-muted">kg</span></label>
                  </div>
                  <button onClick={() => completeSet()} className="mt-4 inline-flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-b from-lime-300 to-lime-500 text-sm font-bold text-ink-900 shadow-go transition hover:brightness-105"><Icons.Check size={17} strokeWidth={3} />Complete set {w.set}</button>
                </div>
              )}
            </section>

            <div className="mt-4 flex items-center justify-between pb-2">
              <button onClick={() => nav(-1)} disabled={w.i === 0} className="inline-flex h-10 items-center gap-1 rounded-xl px-3 text-xs font-semibold text-muted transition hover:bg-white/[0.05] hover:text-white disabled:opacity-30"><Icons.ChevronLeft size={16} />Previous</button>
              <span className="text-[10px] font-semibold uppercase tracking-wider text-muted">{donePct}% workout complete</span>
              <button onClick={() => nav(1)} disabled={!next} className="inline-flex h-10 items-center gap-1 rounded-xl px-3 text-xs font-semibold text-white transition hover:bg-white/[0.05] disabled:opacity-30">Skip exercise<Icons.ChevronRight size={16} /></button>
            </div>
            </div>
          </div>
        </main>

        {showList && <div className="absolute inset-0 z-20 flex flex-col bg-ink-900/95 backdrop-blur-xl">
          <div className="flex shrink-0 items-center justify-between border-b border-line px-4 py-4 sm:px-6"><div><h4 className="text-base font-bold text-white">Workout plan</h4><p className="mt-0.5 text-xs text-muted">{w.done.length} of {list.length} exercises complete</p></div><button onClick={() => setShowList(false)} aria-label="Close workout plan" className="flex h-10 w-10 items-center justify-center rounded-xl border border-line bg-ink-700 text-muted"><Icons.X size={18} /></button></div>
          <div className="min-h-0 flex-1 overflow-y-auto px-3 py-3 sm:px-6"><div className="mx-auto max-w-xl">{stepList}</div></div>
          <div className="shrink-0 border-t border-line p-4 sm:px-6"><div className="mx-auto flex max-w-xl items-center justify-between gap-3"><span className="text-xs text-muted">Workout time <b className="font-mono text-white">{fmt(elapsed())}</b></span><button onClick={() => void finish()} className="inline-flex h-11 items-center justify-center gap-2 rounded-xl border border-lime/30 bg-lime/10 px-4 text-sm font-semibold text-lime transition hover:bg-lime/15">Finish workout<Icons.Flag size={15} /></button></div></div>
        </div>}

        {w.paused && <div className="absolute inset-0 z-30 flex items-center justify-center bg-black/75 p-5 backdrop-blur-sm"><div className="w-full max-w-sm rounded-3xl border border-white/10 bg-[#171a17] p-6 text-center shadow-2xl"><span className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-lime/10 text-lime"><Icons.Pause size={25} /></span><p className="mt-4 text-lg font-bold text-white">Workout paused</p><p className="mt-1 text-sm text-muted">Your workout and hold timer are on hold.</p><button onClick={pause} className="mt-5 inline-flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-b from-lime-300 to-lime-500 text-sm font-bold text-ink-900 shadow-go"><Icons.Play size={17} />Resume workout</button></div></div>}
      </div>
    </Shell>,
    document.body,
  )
}

function Shell({ children }: { children: React.ReactNode }) {
  return (
    <div className="fixed inset-0 z-[100] overflow-hidden bg-gradient-to-b from-ink-800 to-ink-900 animate-fade-in" role="dialog" aria-modal="true">
      <div className="flex h-[100dvh] w-full flex-col overflow-hidden">{children}</div>
    </div>
  )
}
