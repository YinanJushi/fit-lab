// The moving cover behind the welcome page. The page itself keeps the still picture, which stays when the
// device cannot do 3D, wants less motion or saves data, and until the moving one is ready to take its place.
import { useEffect, useRef } from 'react'
import type { Cover as Live, Spot } from './cover3d'

const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches
const saving = () => (navigator as { connection?: { saveData?: boolean } }).connection?.saveData === true

let live: Live | null = null
let free: () => void
/** Resolves when the opening is over (or there is none), so the workshop can be built without a stutter. */
export const coverDone = new Promise<void>((r) => { free = r })
const mark = (k: string, on: boolean) => document.documentElement.classList.toggle(k, on)

/** Blows the cover away. Null when there is nothing to blow away. */
export function leaveCover(): Spot | null {
  if (!live || calm() || !document.documentElement.classList.contains('cover-live')) return null
  free()
  mark('blown', true)
  mark('opening', false)
  return live.leave()
}

export function Cover({ on }: { on: boolean }) {
  const host = useRef<HTMLDivElement>(null)
  const asked = useRef(false), played = useRef(false), wanted = useRef(on)

  useEffect(() => {
    wanted.current = on
    if (!on) {
      free()
      // the wind may still be at it: then it says itself when the cover is gone
      if (!document.documentElement.classList.contains('blown')) { live?.pause(); mark('cover-live', false) }
      return
    }
    mark('blown', false)
    const show = () => { if (played.current) live!.rest(); else { played.current = true; mark('opening', true); live!.play() } }
    if (live) { show(); return }
    if (asked.current) return
    asked.current = true
    if (saving() || calm()) { free(); return }
    void import('./cover3d')
      .then((m) => m.openCover(host.current!, {
        drawn: () => mark('cover-live', true),
        title: () => mark('opening', false),
        settled: () => free(),
        left: () => { mark('blown', false); mark('cover-live', false) },
      }))
      .then((c) => { live = c; if (import.meta.env.DEV) (window as unknown as { cover: Live }).cover = c; if (wanted.current) show() })
      .catch(() => { mark('opening', false); free() })
  }, [on])
  return <div className="cover3d" ref={host} aria-hidden="true" />
}
