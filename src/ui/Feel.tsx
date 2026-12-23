// After a ride: what hurts, and a look at the real position from a photo or a video.
import { lazy, Suspense, useState } from 'react'
import type { FitInput } from '../engine/types'
import { useT } from '../i18n'
import type { Form } from './form'
import { Symptoms } from './Symptoms'

const PhotoCheck = lazy(() => import('./PhotoCheck'))
const RideVideo = lazy(() => import('./RideVideo'))

export function Feel({ input, bikeName, size, onDone }: { input: FitInput; bikeName: string; size: string; onDone: (cur: Partial<Form['cur']>) => void }) {
  const t = useT()
  const [open, setOpen] = useState<'' | 'photo' | 'video'>('')
  const close = () => setOpen('')
  return (
    <>
      <Symptoms onDone={onDone} input={input} bike={bikeName ? `${bikeName}${size ? ` ${size}` : ''}` : ''} />
      <p className="q">{t('s.look')}</p>
      <div className="acts">
        <button className="secondary" onClick={() => setOpen('photo')}>{t('pc.cta.btn')}</button>
        <button className="secondary" onClick={() => setOpen('video')}>{t('rv.cta.btn')}</button>
      </div>
      <Suspense fallback={null}>
        {open === 'photo' && <PhotoCheck input={input} bikeName={bikeName} onClose={close} />}
        {open === 'video' && <RideVideo input={input} bikeName={bikeName} onClose={close} />}
      </Suspense>
    </>
  )
}
