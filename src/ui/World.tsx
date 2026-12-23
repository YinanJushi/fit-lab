// The 3D workshop that stands behind every step. It is opened once; each screen only says what to
// look at (<Look>), and the camera travels there. Without 3D a still picture takes its place.
import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import tall from '../assets/world-tall.webp'
import wide from '../assets/world-wide.webp'
import { useT } from '../i18n'
import type { Shop } from './shop3d'
import type { ShopLook } from './shopLook'

const engine = () => import('./shop3d')
/** On a connection set to save data the still picture does the job. */
const saving = () => (navigator as { connection?: { saveData?: boolean } }).connection?.saveData === true

let shop: Shop | null = null
let latest: ShopLook | null = null
const show = (look: ShopLook | null) => { latest = look; shop?.show(look) }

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
    engine()
      .then((m) => (gone ? null : m.openShop(host.current!, svg.current!, () => latest ?? start, () => gone, fail)))
      .then((s) => {
        if (!s) return
        if (gone) { s.dispose(); return }
        shop = s
        if (!latest) s.show(null)
        setState('ready')
      })
      .catch(fail)
    return () => { gone = true; shop?.dispose(); shop = null }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  return (
    <div className={`world ${state}${on ? '' : ' off'}`}>
      <picture><source media="(min-width: 860px)" srcSet={wide} /><img src={tall} alt="" /></picture>
      {state !== 'flat' && (
        <div className="shop" ref={host} role="img" aria-label={t('3d.alt')} tabIndex={state === 'ready' && on ? 0 : -1}><svg ref={svg} aria-hidden="true" /></div>
      )}
    </div>
  )
}
