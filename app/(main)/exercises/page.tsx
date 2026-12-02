import ExerciseLibrary from '@/screens/ExerciseLibrary'
import { Suspense } from 'react'

export default function Page() {
  return <Suspense fallback={<div className="h-64 animate-pulse rounded-2xl border border-line bg-ink-800" />}><ExerciseLibrary /></Suspense>
}
