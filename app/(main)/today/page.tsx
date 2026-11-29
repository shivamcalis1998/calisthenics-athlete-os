import { Suspense } from 'react'
import TodayWorkout from '@/screens/TodayWorkout'

export default function Page() {
  return (
    <Suspense fallback={null}>
      <TodayWorkout />
    </Suspense>
  )
}
