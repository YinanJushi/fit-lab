// After a ride: what hurts, and the way to a look at the real position.
import type { FitInput } from '../engine/types'
import { useT } from '../i18n'
import type { Form } from './form'
import { Symptoms } from './Symptoms'

export function Feel({ input, bikeName, size, onDone, onLook }: { input: FitInput; bikeName: string; size: string; onDone: (cur: Partial<Form['cur']>) => void; onLook: () => void }) {
  const t = useT()
  return (
    <>
      <Symptoms onDone={onDone} input={input} bike={bikeName ? `${bikeName}${size ? ` ${size}` : ''}` : ''} />
      <div className="acts"><button className="secondary" onClick={onLook}>{t('s.look')}</button></div>
    </>
  )
}
