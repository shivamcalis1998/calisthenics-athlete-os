'use client'

import { useEffect, useRef, useState } from 'react'
import { Icons } from '@/components/icons'
import { Pose } from '@/components/Pose'
import { exercisePoseKey, isAdvancedSkillExercise } from '@/lib/exerciseVisual'

/** Media is attached to a catalog exercise and passed through to every surface.
 * The component deliberately never guesses a movement from its name/category. */
export interface ExerciseMediaSource {
  image_url?: string | null
  gif_url?: string | null
  video_url?: string | null
  video_poster_url?: string | null
  media_source_url?: string | null
  media_license?: string | null
  user_uploaded_media?: boolean
}

export function ExerciseMedia({
  media,
  title,
  className = '',
  compact = false,
  movementPattern,
  preferPose = false,
}: {
  media?: ExerciseMediaSource | null
  title: string
  className?: string
  compact?: boolean
  movementPattern?: string
  preferPose?: boolean
}) {
  const [imageFailed, setImageFailed] = useState(false)
  const [videoFailed, setVideoFailed] = useState(false)
  const [remote, setRemote] = useState<ExerciseMediaSource | null>(null)
  const usePoseFirst = preferPose || isAdvancedSkillExercise(title)
  const host = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const element = host.current
    if (!element || media?.user_uploaded_media) return
    const loadRemote = () => {
      fetch(`/api/exercise-media?name=${encodeURIComponent(title)}`)
        .then((response) => response.ok ? response.json() : null)
        .then((result) => { if (result?.media) setRemote(result.media as ExerciseMediaSource) })
        .catch(() => undefined)
    }
    if (!('IntersectionObserver' in window)) { loadRemote(); return }
    const observer = new IntersectionObserver((entries) => {
      if (!entries.some((entry) => entry.isIntersecting)) return
      observer.disconnect()
      loadRemote()
    }, { rootMargin: '160px' })
    observer.observe(element)
    return () => observer.disconnect()
  }, [title, media?.user_uploaded_media])
  const visual = media?.user_uploaded_media ? media : remote ?? (usePoseFirst ? null : media)
  const image = visual?.gif_url || visual?.image_url
  const video = visual?.video_url
  const playable = video && /\.(mp4|webm|ogg)(\?.*)?$/i.test(video)

  return (
    <div ref={host} className={`overflow-hidden bg-gradient-to-br from-lime/10 via-ink-700 to-ink-800 ${className}`}>
      <div className="relative h-full w-full">
      {playable && !videoFailed ? (
        <video className={`absolute inset-0 h-full w-full ${compact ? 'object-cover' : 'object-contain'}`} controls={!compact} muted loop playsInline autoPlay={compact} preload="metadata" poster={visual?.video_poster_url || image || undefined} aria-label={`${title} demonstration`} onError={() => setVideoFailed(true)}>
          <source src={video} />
        </video>
      ) : !imageFailed && image ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={image} alt={`${title} visual reference`} loading="lazy" onError={() => setImageFailed(true)} className={`absolute inset-0 h-full w-full ${compact ? 'object-cover' : 'object-contain'}`} />
      ) : (
        <>
          <Pose name={exercisePoseKey(title, movementPattern)} label={`${title} movement illustration`} fit className="absolute inset-0" />
          {!compact && <span className="absolute bottom-2 left-2 rounded-md bg-black/65 px-2 py-1 text-[10px] text-white/80 backdrop-blur">Movement illustration · exact demo unavailable</span>}
        </>
      )}
      {video && !playable && !compact && <a href={video} target="_blank" rel="noreferrer" className="absolute bottom-2 right-2 inline-flex items-center gap-1.5 rounded-lg border border-white/20 bg-black/70 px-2.5 py-1.5 text-xs font-semibold text-white backdrop-blur"><Icons.Play size={13} />Watch demonstration</a>}
      {!compact && visual?.media_source_url && <a href={visual.media_source_url} target="_blank" rel="noreferrer" className="absolute right-2 top-2 rounded-md bg-black/65 px-2 py-1 text-[10px] text-white/80 backdrop-blur">Source · {visual.media_license || 'view license'}</a>}
      </div>
    </div>
  )
}
