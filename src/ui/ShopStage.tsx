// The picture above each step: the 3D workshop, or the photo when 3D cannot run.
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { useT } from '../i18n'
import type { Shop } from './shop3d'
import type { ShopLook } from './shopLook'

const engine = () => import('./shop3d')

/** On a connection set to save data the photo does the job. */
const saving = () => (navigator as { connection?: { saveData?: boolean } }).connection?.saveData === true

/** Fetch it before it is needed. */
export function warmShop() {
  if (!saving()) void engine().then((m) => m.preload()).catch(() => {})
}

export function ShopStage({ look, fallback }: { look: ShopLook; fallback: ReactNode }) {
  const t = useT()
  const host = useRef<HTMLDivElement>(null)
  const svg = useRef<SVGSVGElement>(null)
  const shop = useRef<Shop | null>(null)
  const latest = useRef(look)
  const [state, setState] = useState<'wait' | 'ready' | 'fail'>(() => (saving() ? 'fail' : 'wait'))

  // before the effect that opens the workshop, so it starts from what is on screen now
  const key = JSON.stringify(look)
  useEffect(() => {
    latest.current = look
    shop.current?.show(look)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key])

  useEffect(() => {
    if (!host.current) return // the photo is shown
    let gone = false
    const fail = () => { if (!gone) setState('fail') }
    engine()
      .then((m) => (gone ? null : m.openShop(host.current!, svg.current!, () => latest.current, () => gone, fail)))
      .then((s) => {
        if (gone) { s?.dispose(); return }
        shop.current = s
        if (s) setState('ready')
      })
      .catch(fail)
    return () => {
      gone = true
      shop.current?.dispose()
      shop.current = null
    }
  }, [])

  if (state === 'fail') return <>{fallback}</>
  return (
    <div className={`shop ${state}`} ref={host} aria-hidden="true">
      <svg ref={svg} />
      {state === 'wait' && <p>{t('3d.loading')}</p>}
    </div>
  )
}
