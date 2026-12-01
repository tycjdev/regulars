import { forwardRef, useEffect, useImperativeHandle, useRef, useState } from 'react'
import { Play, Volume2 } from 'lucide-react'

export interface HeroVideoHandle {
  /** Start the tour from the beginning, with sound and controls. */
  playWithSound: () => void
}

/**
 * The 1-minute product tour in the hero. It plays muted on a loop like a moving picture of the app; anyone can play it
 * with sound and captions. People who ask for reduced motion get the poster and a play button instead of autoplay.
 */
/** The silent loop shows only the app (the deals board onward), skipping the intro and the outro card. Seconds. */
export const LOOP_START = 25.6
export const LOOP_END = 53.4

export const HeroVideo = forwardRef<HeroVideoHandle>(function HeroVideo(_, ref) {
  const video = useRef<HTMLVideoElement>(null)
  const [withSound, setWithSound] = useState(false)
  const [still, setStill] = useState(false)

  useEffect(() => {
    const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
    const v = video.current
    if (!v) return
    if (reduce) { setStill(true); return }
    try { v.currentTime = LOOP_START } catch { /* not loaded yet: onLoadedMetadata moves it */ }
    v.play()?.catch(() => setStill(true))   // a browser that blocks autoplay shows the play button
  }, [])

  function playWithSound() {
    const v = video.current
    if (!v) return
    v.muted = false
    v.loop = false
    v.currentTime = 0
    v.controls = true
    setWithSound(true); setStill(false)
    v.play()?.catch(() => { /* the controls stay available */ })
    v.scrollIntoView?.({ block: 'center', behavior: 'smooth' })
  }
  useImperativeHandle(ref, () => ({ playWithSound }))

  return (
    <figure className="relative">
      <div className="overflow-hidden rounded-2xl border-2 border-white/10 bg-ink shadow-[0_40px_80px_rgba(0,0,0,.45)]">
        <video ref={video} className="block aspect-video w-full" poster="/tour/regulars-tour-poster.jpg"
          muted loop playsInline preload="metadata" aria-label="Regulars in one minute: a product tour" onEnded={() => setWithSound(false)}
          onLoadedMetadata={(e) => { if (!withSound && e.currentTarget.currentTime < LOOP_START) e.currentTarget.currentTime = LOOP_START }}
          onTimeUpdate={(e) => { const v = e.currentTarget; if (!withSound && (v.currentTime >= LOOP_END || v.currentTime < LOOP_START - 1)) v.currentTime = LOOP_START }}>
          <source src="/tour/regulars-tour.mp4" type="video/mp4" />
          <track kind="captions" src="/tour/regulars-tour.vtt" srcLang="en" label="English" default={withSound} />
        </video>
      </div>
      {!withSound && (
        <button type="button" onClick={playWithSound}
          className="absolute bottom-4 left-4 inline-flex items-center gap-2 rounded-xl bg-white/95 px-4 py-2.5 text-sm font-bold text-ink shadow-lg hover:bg-white focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-white/40">
          {still ? <Play size={16} aria-hidden="true" /> : <Volume2 size={16} aria-hidden="true" />}
          {still ? 'Play the 1-minute tour' : 'Play with sound'}
        </button>
      )}
      <figcaption className="sr-only">A one-minute tour of Regulars, with captions.</figcaption>
    </figure>
  )
})
