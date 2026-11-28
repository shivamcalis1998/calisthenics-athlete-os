import { useCallback, useEffect, useRef, useState } from 'react'

/** Count-up stopwatch (seconds), resilient to tab backgrounding via timestamps. */
export function useStopwatch(startIso?: string) {
  const [seconds, setSeconds] = useState(0)
  const startRef = useRef<number>(startIso ? new Date(startIso).getTime() : Date.now())

  useEffect(() => {
    if (startIso) startRef.current = new Date(startIso).getTime()
  }, [startIso])

  useEffect(() => {
    const tick = () => setSeconds(Math.floor((Date.now() - startRef.current) / 1000))
    tick()
    const id = setInterval(tick, 1000)
    return () => clearInterval(id)
  }, [])

  return seconds
}

/** Count-down rest timer. */
export function useCountdown() {
  const [remaining, setRemaining] = useState(0)
  const [running, setRunning] = useState(false)
  const [total, setTotal] = useState(0)
  const endRef = useRef<number>(0)
  const onDoneRef = useRef<(() => void) | null>(null)

  useEffect(() => {
    if (!running) return
    const tick = () => {
      const left = Math.max(0, Math.round((endRef.current - Date.now()) / 1000))
      setRemaining(left)
      if (left <= 0) {
        setRunning(false)
        onDoneRef.current?.()
      }
    }
    tick()
    const id = setInterval(tick, 250)
    return () => clearInterval(id)
  }, [running])

  const start = useCallback((secs: number, onDone?: () => void) => {
    setTotal(secs)
    setRemaining(secs)
    endRef.current = Date.now() + secs * 1000
    onDoneRef.current = onDone ?? null
    setRunning(true)
  }, [])

  const pause = useCallback(() => {
    setRunning(false)
  }, [])

  const resume = useCallback(() => {
    endRef.current = Date.now() + remaining * 1000
    setRunning(true)
  }, [remaining])

  const reset = useCallback(() => {
    setRunning(false)
    setRemaining(0)
    setTotal(0)
  }, [])

  const adjust = useCallback(
    (delta: number) => {
      setRemaining((r) => {
        const next = Math.max(0, r + delta)
        endRef.current = Date.now() + next * 1000
        return next
      })
      setTotal((t) => Math.max(0, t + delta))
    },
    [],
  )

  return { remaining, total, running, start, pause, resume, reset, adjust }
}
