// After a ride: what hurts, and a look at the real position from a photo or a video.
import { lazy, Suspense, useMemo, useState } from 'react'
import { computeFit } from '../engine/fit'
import type { FitInput } from '../engine/types'
import { useT } from '../i18n'
import { Symptoms } from './Symptoms'

const PhotoCheck = lazy(() => import('./PhotoCheck'))
const RideVideo = lazy(() => import('./RideVideo'))

export function Feel({ input, bikeName, size }: { input: FitInput; bikeName: string; size: string }) {
  const t = useT()
  const [open, setOpen] = useState<'' | 'photo' | 'video'>('')
  const r = useMemo(() => computeFit(input), [input])
  const close = () => setOpen('')
  return (
    <>
      <Symptoms input={input} bike={bikeName ? `${bikeName}${size ? ` ${size}` : ''}` : ''} />
      <p className="q">{t('s.look')}</p>
      <div className="acts">
        <button className="secondary" onClick={() => setOpen('photo')}>{t('pc.cta.btn')}</button>
        <button className="secondary" onClick={() => setOpen('video')}>{t('rv.cta.btn')}</button>
      </div>
      <Suspense fallback={null}>
        {open === 'photo' && <PhotoCheck input={input} result={r} bikeName={bikeName} onClose={close} />}
        {open === 'video' && <RideVideo input={input} result={r} bikeName={bikeName} onClose={close} />}
      </Suspense>
    </>
  )
}
