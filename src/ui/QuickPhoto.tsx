// Photo-first path: a rider who already has a bike skips the body measurements and frame details.
// Height (to turn pixels into millimetres) and riding style (the target ranges) are all we need.
import { lazy, Suspense } from 'react'
import type { Goal } from '../engine/types'
import { useT, type Key } from '../i18n'
import { num, RANGES, validField } from './form'
import { bodyNum, LenInput, useUnits } from './units'

const PhotoFit = lazy(() => import('./PhotoCheck').then((m) => ({ default: m.PhotoFit })))
const GOALS: Goal[] = ['comfort', 'endurance', 'race', 'aero']

export function QuickPhoto({ height, goal, onHeight, onGoal, onFullFit }: {
  height: string
  goal: Goal | null
  onHeight: (v: string) => void
  onGoal: (g: Goal) => void
  onFullFit: () => void
}) {
  const t = useT()
  const u = useUnits()
  const h = num(height)
  const ready = validField('height', height) && goal
  return (
    <section className="quick">
      <h2 tabIndex={-1}>{t('quick.title')}</h2>
      <div className="num">
        <label>
          <span className="lbl">{t('quick.height')}</span>
          <span className="inp">
            <LenInput cm value={height} onValue={onHeight} />
            <i>{t(u.units === 'in' ? 'unit.in' : 'unit.cm')}</i>
          </span>
        </label>
        {num(height) !== null && !validField('height', height) && <p className="msg" role="alert">{t('err.range', { min: bodyNum(u, RANGES.height[0]), max: `${bodyNum(u, RANGES.height[1])} ${t(u.units === 'in' ? 'unit.in' : 'unit.cm')}` })}</p>}
      </div>
      <p className="q" id="q-quick">{t('s.goal')}</p>
      <div className="chips" role="group" aria-labelledby="q-quick">
        {GOALS.map((g) => (
          <button key={g} className={`chip ${goal === g ? 'on' : ''}`} aria-pressed={goal === g} onClick={() => onGoal(g)}>
            {t(`goal.${g}` as Key)}
          </button>
        ))}
      </div>
      {ready ? (
        <Suspense fallback={<p className="muted">{t('pc.working')}</p>}>
          <PhotoFit goal={goal} heightMm={h!} bikeName="" />
        </Suspense>
      ) : (
        <p className="note">{t('quick.need')}</p>
      )}
      <button className="link" onClick={onFullFit}>{t('quick.full')}</button>
    </section>
  )
}
