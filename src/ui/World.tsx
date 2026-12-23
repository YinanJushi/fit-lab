// The 3D workshop that stands behind every step. It is opened once; each screen only says what to
// look at (<Look>), and the camera travels there. Without 3D a still picture takes its place.
import { useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore } from 'react'
import tall from '../assets/world-tall.webp'
import wide from '../assets/world-wide.webp'
import { useT } from '../i18n'
import { coverDone } from './Cover'
import type { Spot } from './cover3d'
import type { Phase, Shop } from './shop3d'
import type { ShopLook } from './shopLook'

const engine = () => import('./shop3d')
/** On a connection set to save data the still picture does the job. */
const saving = () => (navigator as { connection?: { saveData?: boolean } }).connection?.saveData === true

let shop: Shop | null = null
let latest: ShopLook | null = null
let from: Spot | null = null
/** The next look is reached from the cover: its bike is on this spot. */
export const arriveFrom = (s: Spot | null) => { from = s; left = performance.now(); wake() }
let left = 0
/** Takes over where the cover left off; a workshop that was not ready in time is simply there. */
function land() {
  if (!shop || !from) return
  const late = performance.now() - left
  if (late < 1500) shop.enter({ ...from, hold: Math.max(0, from.hold - late) })
  from = null
}
let wake: () => void
/** The workshop is needed: someone leaves the cover, or opened the page further on. */
const needed = new Promise<void>((r) => { wake = r })
const show = (look: ShopLook | null) => {
  latest = look
  shop?.show(look)
  if (look) land()
}

/** The slider between how the bike was and how it will be. */
export const compare = (t: number | null) => shop?.compare(t)
let phase: Phase = 0
const ears = new Set<() => void>()
/** What the hands in the picture are doing right now. */
export const usePhase = () => useSyncExternalStore((f) => { ears.add(f); return () => ears.delete(f) }, () => phase)

/** What the workshop shows while this is on the page. */
export function Look({ look }: { look: ShopLook }) {
  const key = JSON.stringify(look)
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useLayoutEffect(() => { show(look) }, [key])
  useLayoutEffect(() => () => show(null), [])
  return null
}

export function World({ start, on, onFlat }: { start: ShopLook; on: boolean; onFlat: () => void }) {
  const t = useT()
  const host = useRef<HTMLDivElement>(null)
  const svg = useRef<SVGSVGElement>(null)
  const [state, setState] = useState<'wait' | 'ready' | 'flat'>(() => (saving() ? 'flat' : 'wait'))

  useEffect(() => {
    let gone = false
    const fail = () => { if (!gone) { setState('flat'); onFlat() } }
    if (saving()) { fail(); return }
    // on the cover only its own bike is loaded. The rest is fetched once that is over, and unpacked and set up
    // (a second 3D picture in the phone's memory) only when it is about to be seen
    void coverDone.then(() => new Promise((r) => setTimeout(r, 1200))).then(() => { if (!gone) void engine().then((m) => m.fetchShop()).catch(() => {}) })
    needed.then(engine)
      .then((m) => (gone ? null : m.openShop(host.current!, svg.current!, () => latest ?? start, () => gone, fail, (p) => { phase = p; ears.forEach((f) => f()) })))
      .then((s) => {
        if (!s) return
        if (gone) { s.dispose(); return }
        shop = s
        if (import.meta.env.DEV) (window as unknown as { shop: Shop }).shop = s
        if (latest) land(); else s.show(null)
        setState('ready')
      })
      .catch(fail)
    return () => { gone = true; shop?.dispose(); shop = null }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  useEffect(() => { if (on) wake() }, [on])

  return (
    <div className={`world ${state}${on ? '' : ' off'}`}>
      <picture><source media="(min-width: 860px)" srcSet={wide} /><img src={tall} alt="" /></picture>
      {state !== 'flat' && (
        <div className="shop" ref={host} role="img" aria-label={t('3d.alt')} tabIndex={state === 'ready' && on ? 0 : -1}><svg ref={svg} aria-hidden="true" /></div>
      )}
    </div>
  )
}
