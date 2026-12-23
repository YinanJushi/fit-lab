// "Rode it — what hurts?" The feedback step a real fit has: tick what you feel after a ride and
// get the first thing to change, one change at a time. With the rider's current set-up the first
// step comes with numbers (from → to, and how far the bar moves), and can be saved to pick up from.
import { useMemo, useState } from 'react'
import { nextStep, restOf, type NextStep } from '../engine/owner'
import { adviceFor, conflicting, SOURCE_URL, SYMPTOMS, type Symptom } from '../engine/symptoms'
import type { FitInput } from '../engine/types'
import { useT, type Key } from '../i18n'
import type { Form } from './form'
import { useHistory } from './history'
import { useUnits } from './units'

type T = ReturnType<typeof useT>
type U = ReturnType<typeof useUnits>

/** The step in words, with numbers where the set-up is known. Also used by My fits. */
export function stepText(s: NextStep, t: T, u: U): string {
  const deg = (n: number) => `${n > 0 ? '+' : n < 0 ? '−' : ''}${Math.abs(n)}°`
  const bar = (b?: { x: number; y: number }) =>
    b ? ' ' + t('step.bar', {
      y: t(b.y >= 0 ? 'step.up' : 'step.down', { n: u.len(Math.abs(b.y)) }),
      x: t(b.x >= 0 ? 'step.fwd' : 'step.back', { n: u.len(Math.abs(b.x)) }),
    }) : ''
  const known = s.from !== undefined && s.to !== undefined
  switch (s.kind) {
    case 'conflict': return t('sym.conflict')
    case 'saddle_up':
    case 'saddle_down':
      return known
        ? t(s.kind === 'saddle_up' ? 'step.saddle_up' : 'step.saddle_down', { from: u.len(s.from!), to: u.len(s.to!) })
        : t(s.kind === 'saddle_up' ? 'step.saddle_up.any' : 'step.saddle_down.any')
    case 'saddle_back': return t('step.saddle_back')
    case 'saddle_fwd': return t('step.saddle_fwd')
    case 'flip_stem':
      return t('step.flip', { from: deg(s.from!), to: deg(s.to!) }) + bar(s.bar)
    case 'spacers_up':
      return (known ? t('step.spacers', { from: u.len(s.from!), to: u.len(s.to!) }) : t('step.spacers.any')) + bar(s.bar) + ' ' + t('step.spacers.room')
    case 'stem_shorter':
      return (known ? t('step.stem', { from: u.len(s.from!), to: u.len(s.to!) }) : t('step.stem.any')) + bar(s.bar)
  }
}

/** The part this step sets on the bike, as the form keeps it; null when the form does not track it. */
export function stepPatch(s: NextStep): Partial<Form['cur']> | null {
  if (s.to === undefined) return null
  const v = String(s.to)
  switch (s.kind) {
    case 'saddle_up': case 'saddle_down': return { saddleHeight: v }
    case 'flip_stem': return { stemAngle: v }
    case 'spacers_up': return { spacers: v }
    case 'stem_shorter': return { stemLength: v }
    default: return null
  }
}

export function Symptoms({ input, bike, onDone }: { input?: FitInput; bike?: string; onDone?: (cur: Partial<Form['cur']>) => void }) {
  const t = useT()
  const u = useUnits()
  const { add } = useHistory()
  const [picked, setPicked] = useState<Symptom[]>([])
  /** the step just made, kept on screen: the numbers below it have moved on */
  const [made, setMade] = useState<NextStep | null>(null)
  const toggle = (s: Symptom) => {
    setMade(null)
    setPicked((p) => (p.includes(s) ? p.filter((x) => x !== s) : [...p, s]))
  }
  const rules = adviceFor(picked)
  const step = useMemo(() => (input ? nextStep(picked, input) : null), [picked, input])
  const missing = input && step && !['conflict', 'saddle_back', 'saddle_fwd'].includes(step.kind) && (step.from === undefined || step.to === undefined)
  const finish = () => {
    if (!input || !step) return
    add({ kind: 'adjust', goal: input.goal, bike: bike ?? '', symptoms: picked, step })
    setMade(step)
    const patch = stepPatch(step)
    if (patch) onDone?.(patch)
  }
  return (
    <section className="symptoms group">
      <h2 tabIndex={-1}>{t('sym.title')}</h2>
      <p className="muted">{t('sym.sub')}</p>
      <div className="chips" role="group" aria-label={t('sym.title')}>
        {SYMPTOMS.map((r) => (
          <button key={r.symptom} className={`chip ${picked.includes(r.symptom) ? 'on' : ''}`} aria-pressed={picked.includes(r.symptom)} onClick={() => toggle(r.symptom)}>
            {t(`sym.${r.symptom}` as Key)}
          </button>
        ))}
      </div>
      <div role="status">
        {made ? (
          <div className="sym-step">
            <strong>{t('step.made')}</strong>
            <p>{stepText(made, t, u)}</p>
            <p className="muted small">{t('step.then')}</p>
          </div>
        ) : step ? (
          <div className={`sym-step ${step.kind === 'conflict' ? 'sym-conflict' : ''}`}>
            {step.kind !== 'conflict' && <strong>{t('step.title')}</strong>}
            <p>{stepText(step, t, u)}</p>
            {missing && <p className="muted small">{t('step.missing')}</p>}
          </div>
        ) : (
          conflicting(picked) && <p className="sym-conflict">{t('sym.conflict')}</p>
        )}
      </div>
      {!made && input && step && step.kind !== 'conflict' && (
        <button className="primary no-print" onClick={finish}>{t('step.done')}</button>
      )}
      {!made && rules.map((r) => {
        const rest = restOf(r, step, input)
        // the step above already says what to do first for its own symptom
        const lead = step?.symptom === r.symptom ? undefined : rest[0]
        const more = lead ? rest.slice(1) : rest
        return (
          <div key={r.symptom} className="sym-card">
            <strong>{t(`sym.${r.symptom}` as Key)}</strong>
            {lead && <p>{t(`fix.${lead}` as Key)}</p>}
            {rest.length === 0 && step?.symptom !== r.symptom && <p>{t('sym.nomore')}</p>}
            <details>
              <summary>{t(more.length > 0 ? 's.else' : 'sym.source')}</summary>
              {more.length > 0 && <ol>{more.map((f) => <li key={f}>{t(`fix.${f}` as Key)}</li>)}</ol>}
              <small>
                <span className="grade g-B">{t('src.grade.B')}</span>{' '}
                {t('sym.source')}{' '}
                {r.sources.map((s, i) => (
                  <span key={s}>
                    {i > 0 && ', '}
                    <a href={SOURCE_URL[s]} target="_blank" rel="noopener noreferrer">{t(`symsrc.${s}` as Key)}</a>
                  </span>
                ))}
              </small>
            </details>
          </div>
        )
      })}
      {rules.length > 0 && <p className="sym-rule">{t('sym.rule')}</p>}
    </section>
  )
}
