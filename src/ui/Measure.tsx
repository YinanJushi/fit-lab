// Everything the phone's camera can measure, on one page: the rider's body, or the position on the
// bike from a photo or a video (the file itself tells which). The cover, the body step and the page
// after a ride all lead here.
import { lazy, Suspense, useState } from 'react'
import type { PoseMeasurements } from '../engine/bodyFromPose'
import type { Goal } from '../engine/types'
import { useT, type Key } from '../i18n'
import { num, RANGES, validField } from './form'
import { ModelNote } from './ModelNote'
import { BodyFigure, RiderGuide } from './RiderPhoto'
import { bodyNum, LenInput, useUnits } from './units'

const CameraMeasure = lazy(() => import('./CameraMeasure'))
const PhotoFit = lazy(() => import('./PhotoCheck'))
const RideVideo = lazy(() => import('./RideVideo'))
const GOALS: Goal[] = ['comfort', 'endurance', 'race', 'aero']

export type MeasureWhat = '' | 'body' | 'ride'

const isVideo = (f: File) => f.type.startsWith('video/') || (f.type === '' && /\.(mov|mp4|m4v|webm)$/i.test(f.name))

export function Measure({ what, onWhat, height, goal, known, bikeName, onHeight, onGoal, onBody, onTune, onShop }: {
  what: MeasureWhat
  onWhat: (w: MeasureWhat) => void
  height: string
  goal: Goal | null
  /** opened from a finished fit: height and position are settled, so they are not asked again */
  known: boolean
  bikeName: string
  onHeight: (v: string) => void
  onGoal: (g: Goal) => void
  /** true: the page closes by itself, back to the question it came from */
  onBody: (m: PoseMeasurements) => boolean
  onTune: () => void
  onShop: () => void
}) {
  const t = useT()
  const u = useUnits()
  const [filled, setFilled] = useState(false)
  const unit = t(u.units === 'in' ? 'unit.in' : 'unit.cm')
  const tall = validField('height', height)
  return (
    <section className="quick">
      <h2 tabIndex={-1} id="q-measure">{t('m.title')}</h2>
      <div className="opts" role="group" aria-labelledby="q-measure">
        {(['body', 'ride'] as const).map((w) => (
          <button key={w} aria-pressed={what === w} onClick={() => { setFilled(false); onWhat(w) }}>
            {t(`m.${w}`)}<small>{t(`m.${w}.d`)}</small>
          </button>
        ))}
      </div>
      {what !== '' && !known && (
        <div className="num">
          <label>
            <span className="lbl">{t('quick.height')}</span>
            <span className="inp">
              <LenInput cm value={height} onValue={onHeight} />
              <i>{unit}</i>
            </span>
          </label>
          {num(height) !== null && !tall && <p className="msg" role="alert">{t('err.range', { min: bodyNum(u, RANGES.height[0]), max: `${bodyNum(u, RANGES.height[1])} ${unit}` })}</p>}
        </div>
      )}
      {what === 'ride' && !known && (
        <>
          <p className="q" id="q-quick">{t('s.goal')}</p>
          <div className="chips" role="group" aria-labelledby="q-quick">
            {GOALS.map((g) => (
              <button key={g} className={`chip ${goal === g ? 'on' : ''}`} aria-pressed={goal === g} onClick={() => onGoal(g)}>
                {t(`goal.${g}` as Key)}
              </button>
            ))}
          </div>
        </>
      )}
      {what === 'body' && (filled ? (
        <div className="cam-body">
          <p className="tip" role="status">{t('m.filled')}</p>
          <button className="primary" onClick={onTune}>{t('s.home.own')}</button>
          <button className="secondary" onClick={onShop}>{t('s.home.buy')}</button>
        </div>
      ) : tall ? (
        <Suspense fallback={null}>
          <CameraMeasure heightMm={num(height)!} onApply={(m) => { if (!onBody(m)) setFilled(true) }} />
        </Suspense>
      ) : <p className="note">{t('m.need.height')}</p>)}
      {what === 'ride' && (tall && goal ? <RideLook goal={goal} heightMm={num(height)!} bikeName={bikeName} /> : <p className="note">{t(tall ? 'm.need.goal' : 'quick.need')}</p>)}
      {what === 'ride' && !known && <button className="link" onClick={onTune}>{t('quick.full')}</button>}
      {what === '' && <div className="in-page"><div className="pc-frame"><RiderGuide /></div></div>}
    </section>
  )
}

/** The picture beside the page on a laptop. */
export const MeasurePicture = ({ what }: { what: MeasureWhat }) => (what === 'body' ? <BodyFigure active="inseam" /> : <RiderGuide />)

/** One button for a photo or a video of the rider on the bike. */
function RideLook({ goal, heightMm, bikeName }: { goal: Goal; heightMm: number; bikeName: string }) {
  const t = useT()
  const [pick, setPick] = useState<{ file: File; n: number } | null>(null)
  const props = { goal, heightMm, bikeName }
  return (
    <div className="photo-fit">
      {!pick && (
        <div className="pc-slot">
          <div className="pc-frame in-page"><RiderGuide /></div>
          <ul className="pc-tips">
            {(['m.tip.1', 'm.tip.2', 'm.tip.3', 'm.tip.4'] as const).map((k) => <li key={k}>{t(k)}</li>)}
          </ul>
        </div>
      )}
      {pick && (
        <Suspense fallback={<p className="muted">{t('pc.working')}</p>}>
          {isVideo(pick.file) ? <RideVideo key={pick.n} file={pick.file} {...props} /> : <PhotoFit key={pick.n} file={pick.file} {...props} />}
        </Suspense>
      )}
      <label className={`${pick ? 'secondary' : 'primary'} file-btn`}>
        {t(pick ? 'm.again' : 'm.pick')}
        <input type="file" accept="image/*,video/*" hidden onChange={(e) => {
          const file = e.target.files?.[0]
          if (file) setPick({ file, n: (pick?.n ?? 0) + 1 })
          e.target.value = ''
        }} />
      </label>
      <ModelNote />
      <p className="pc-privacy">{t('rv.privacy')}</p>
    </div>
  )
}
