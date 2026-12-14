// "Rode it — what hurts?" The feedback step a real fit has: tick what you feel after a ride and
// get the first thing to change, one change at a time. With the rider's current set-up the first
// step comes with numbers (from → to, and how far the bar moves), and can be saved to pick up from.
import { useMemo, useState } from 'react'
import { nextStep, type NextStep } from '../engine/owner'
import { adviceFor, conflicting, SOURCE_URL, SYMPTOMS, type Symptom } from '../engine/symptoms'
import type { FitInput } from '../engine/types'
import { useT, type Key } from '../i18n'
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
    case 'flip_stem':
      return t('step.flip', { from: deg(s.from!), to: deg(s.to!) }) + bar(s.bar)
    case 'spacers_up':
      return (known ? t('step.spacers', { from: u.len(s.from!), to: u.len(s.to!) }) : t('step.spacers.any')) + bar(s.bar) + ' ' + t('step.spacers.room')
    case 'stem_shorter':
      return (known ? t('step.stem', { from: u.len(s.from!), to: u.len(s.to!) }) : t('step.stem.any')) + bar(s.bar)
  }
}

export function Symptoms({ input, bike }: { input?: FitInput; bike?: string }) {
  const t = useT()
  const u = useUnits()
  const { add } = useHistory()
  const [picked, setPicked] = useState<Symptom[]>([])
  const [saved, setSaved] = useState(false)
  const toggle = (s: Symptom) => {
    setSaved(false)
    setPicked((p) => (p.includes(s) ? p.filter((x) => x !== s) : [...p, s]))
  }
  const rules = adviceFor(picked)
  const step = useMemo(() => (input ? nextStep(picked, input) : null), [picked, input])
  const missing = input && step && step.kind !== 'conflict' && (step.from === undefined || step.to === undefined)
  return (
    <section className="symptoms group">
      <h3>{t('sym.title')}</h3>
      <p className="muted">{t('sym.sub')}</p>
      <div className="chips" role="group" aria-label={t('sym.title')}>
        {SYMPTOMS.map((r) => (
          <button key={r.symptom} className={`chip ${picked.includes(r.symptom) ? 'on' : ''}`} aria-pressed={picked.includes(r.symptom)} onClick={() => toggle(r.symptom)}>
            {t(`sym.${r.symptom}` as Key)}
          </button>
        ))}
      </div>
      {step ? (
        <div className={`sym-step ${step.kind === 'conflict' ? 'sym-conflict' : ''}`} role="status">
          {step.kind !== 'conflict' && <strong>{t('step.title')}</strong>}
          <p>{stepText(step, t, u)}</p>
          {missing && <p className="muted small">{t('step.missing')}</p>}
          {step.kind !== 'conflict' && <p className="muted small">{t('step.then')}</p>}
        </div>
      ) : (
        conflicting(picked) && <p className="sym-conflict">{t('sym.conflict')}</p>
      )}
      {rules.map((r) => (
        <div key={r.symptom} className="sym-card">
          <strong>{t(`sym.${r.symptom}` as Key)}</strong>
          <ol>
            {r.fixes.map((f, i) => (
              <li key={f}>
                {i === 0 && <span className="sym-first">{t('sym.first')}</span>}
                {t(`fix.${f}` as Key)}
              </li>
            ))}
          </ol>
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
        </div>
      ))}
      {rules.length > 0 && <p className="sym-rule">{t('sym.rule')}</p>}
      {input && picked.length > 0 && (
        <button className="secondary no-print" disabled={saved}
          onClick={() => { add({ kind: 'adjust', goal: input.goal, bike: bike ?? '', symptoms: picked, step }); setSaved(true) }}>
          {saved ? t('hist.saved') : t('step.save')}
        </button>
      )}
    </section>
  )
}
