// How it feels to ride: asked after a few rides on a change, never before. Where it hurts decides what comes
// next on the list (tune.ts).
import { useState } from 'react'
import { SYMPTOMS, type Symptom } from '../engine/symptoms'
import { useT, type Key } from '../i18n'
import type { Form } from './form'
import type { Answer, TuneKey } from './tune'

// eslint-disable-next-line react-refresh/only-export-components
export const PART: Record<Exclude<TuneKey, 'care'>, Key> = { cleat: 's.part.cleat', saddle: 'r.saddleHeight', fore: 's.part.fore', tilt: 's.part.tilt', cockpit: 's.bars.none', hoods: 's.part.hoods' }

function Places({ value, onToggle, label }: { value: Symptom[]; onToggle: (s: Symptom) => void; label: string }) {
  const t = useT()
  return (
    <div className="chips" role="group" aria-label={label}>
      {SYMPTOMS.map(({ symptom: s }) => (
        <button key={s} type="button" className={`chip ${value.includes(s) ? 'on' : ''}`} aria-pressed={value.includes(s)} onClick={() => onToggle(s)}>{t(`sym.${s}` as Key)}</button>
      ))}
    </div>
  )
}
const toggled = (l: Symptom[], s: Symptom) => (l.includes(s) ? l.filter((x) => x !== s) : [...l, s])

/** Straight from the list: something hurts, whatever was changed last. */
export function Feel({ form, onDone }: { form: Form; onDone: (where: Symptom[]) => void }) {
  const t = useT()
  const [where, setWhere] = useState<Symptom[]>(() => (Array.isArray(form.ache) ? form.ache : []))
  return (
    <>
      <div className="body">
        <h2 tabIndex={-1}>{t('s.ache')}</h2>
        <Places label={t('s.ache')} value={where} onToggle={(s) => setWhere((l) => toggled(l, s))} />
        <p className="muted small">{t('s.ache.doctor')}</p>
      </div>
      <div className="foot"><button className="primary" disabled={where.length === 0} onClick={() => onDone(where)}>{t('s.see.fix')}</button></div>
    </>
  )
}

/** "Rode it: how was it?" After a step of the whole list: fine, or where it hurts. After a change made for
 *  something that hurt: better, the same or worse. */
export function CheckIn({ form, onAnswer }: { form: Form; onAnswer: (a: Answer, where: Symptom[]) => void }) {
  const t = useT()
  const [answer, setAnswer] = useState<Answer | null>(null), [where, setWhere] = useState<Symptom[]>([])
  const tr = form.trial!, forPain = tr.symptom !== undefined
  const part = tr.key === 'care' ? t(`do.${tr.fix}` as Key) : t(PART[tr.key])
  const asks = !forPain && answer === 'worse'
  return (
    <>
      <div className="body">
        <h2 tabIndex={-1}>{t('s.check')}</h2>
        <p className="muted">{t(forPain ? 's.check.for' : 's.check.of', { part, s: forPain ? t(`sym.${tr.symptom}` as Key) : '' })}</p>
        <div className={forPain ? 'opts three' : 'opts'} role="group" aria-label={t('s.check')}>
          {(forPain ? (['good', 'same', 'worse'] as const) : (['good', 'worse'] as const)).map((a) => (
            <button key={a} type="button" aria-pressed={answer === a} onClick={() => setAnswer(a)}>{t(forPain ? `s.check.${a}` as Key : a === 'good' ? 's.check.fine' : 's.check.hurts')}</button>
          ))}
        </div>
        {asks && (
          <>
            <p className="q">{t('s.ache')}</p>
            <Places label={t('s.ache')} value={where} onToggle={(s) => setWhere((l) => toggled(l, s))} />
            <p className="muted small">{t('s.ache.doctor')}</p>
          </>
        )}
      </div>
      <div className="foot"><button className="primary" disabled={answer === null || (asks && where.length === 0)} onClick={() => answer && onAnswer(answer, asks ? where : [])}>{t('next')}</button></div>
    </>
  )
}
