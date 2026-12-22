// Photo-first path: a rider who already has a bike skips the body measurements and frame details.
// Height (to turn pixels into millimetres) and riding style (the target ranges) are all we need.
import { lazy, Suspense } from 'react'
import type { Goal } from '../engine/types'
import { useT, type Key } from '../i18n'
import { ResultDiagram } from './Diagrams'
import { RANGES, num } from './form'
import { LenInput, useUnits } from './units'
import type { FitInput, FitResult } from '../engine/types'
import { recommendBarWidth } from '../engine/fit'
import { PROFILES } from '../engine/profiles'

const PhotoFit = lazy(() => import('./PhotoCheck').then((m) => ({ default: m.PhotoFit })))
const GOALS: Goal[] = ['comfort', 'endurance', 'race', 'aero']

export function QuickPhoto({
  height, goal, onHeight, onGoal, onFullFit, sample, shoulder, onShoulder,
}: {
  height: string
  shoulder: string
  onShoulder: (v: string) => void
  goal: Goal | null
  onHeight: (v: string) => void
  onGoal: (g: Goal) => void
  onFullFit: () => void
  /** example rider, drawn as the "how to take the photo" picture */
  sample: { input: FitInput; result: FitResult }
}) {
  const t = useT()
  const u = useUnits()
  const h = num(height)
  const okHeight = h != null && h >= RANGES.height[0] && h <= RANGES.height[1]
  const sw = num(shoulder)
  const okShoulder = sw != null && sw >= RANGES.shoulderWidth[0] && sw <= RANGES.shoulderWidth[1]
  const bar = okShoulder && goal ? recommendBarWidth(sw!, PROFILES[goal].barNarrowing) : null
  return (
    <section className="quick">
      <h2 tabIndex={-1}>{t('quick.title')}</h2>
      <p className="muted">{t('quick.intro')}</p>

      <div className="quick-setup">
        <label className="field">
          <span className="lbl">{t('quick.height')}</span>
          <span className="inp">
            <LenInput cm value={height} onValue={onHeight} />
            <i>{t(u.units === 'in' ? 'unit.in' : 'unit.cm')}</i>
          </span>
          <small className="muted">{t('quick.height.why')}</small>
        </label>
        <label className="field">
          <span className="lbl">{t('quick.shoulder')}</span>
          <span className="inp">
            <LenInput cm value={shoulder} onValue={onShoulder} />
            <i>{t(u.units === 'in' ? 'unit.in' : 'unit.cm')}</i>
          </span>
          <small className="muted">{t('f.shoulderWidth.how')}</small>
        </label>
        <div className="quick-goal">
          <p className="lbl">{t('quick.goal')}</p>
          <div className="chips goal-chips" role="group">
            {GOALS.map((g) => (
              <button key={g} className={`chip ${goal === g ? 'on' : ''}`} aria-pressed={goal === g} onClick={() => onGoal(g)}>
                {t(`goal.${g}` as Key)}
              </button>
            ))}
          </div>
        </div>
      </div>

      {bar !== null && (
        <div className="quick-bar">
          <span>{t('r.barWidth')}</span>
          <strong>{u.len(bar)}</strong>
          <small>{t('quick.bar.d')}</small>
        </div>
      )}

      {okHeight && goal ? (
        <Suspense fallback={<p className="muted">{t('pc.working')}</p>}>
          <PhotoFit
            goal={goal} heightMm={h!} bikeName=""
            guide={<ResultDiagram input={sample.input} result={sample.result} thumb pedalDeg={-90} />}
          />
        </Suspense>
      ) : (
        <p className="quick-need">{t('quick.need')}</p>
      )}

      <div className="quick-full">
        <p>{t('quick.full.d')}</p>
        <button className="secondary" onClick={onFullFit}>{t('quick.full')}</button>
      </div>
    </section>
  )
}
