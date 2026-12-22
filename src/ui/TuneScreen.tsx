// The owner's result: one change at a time in the 3D workshop, then a short summary.
import { useMemo, type ReactNode } from 'react'
import { cockpitCheck, saddleCheck } from '../engine/owner'
import { SADDLE_STEP } from '../engine/constants'
import { computeFit } from '../engine/fit'
import type { FitInput } from '../engine/types'
import { useT, type Key } from '../i18n'
import { estimatedFields, num, toInput, type Form } from './form'
import { RiderHero, RiderStage, type StageDir } from './RiderPhoto'
import { shopLook } from './shopLook'
import { ShopStage } from './ShopStage'
import { cockpitAtLimit, doneItem, nextItem, rodeIt, skipItem, startTune, undoTune, type Tune, type TuneItem } from './tune'
import { useUnits } from './units'

type Update = (f: (form: Form) => Form) => void

const remains = (f: Form, t: Tune) => { const i = toInput(f); return i !== null && nextItem(i, t) !== null }

const BackIcon = () => (
  <svg width="22" height="22" viewBox="0 0 22 22" aria-hidden="true"><path d="M14 4L7 11l7 7" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" /></svg>
)
export function BackButton({ onClick }: { onClick: () => void }) {
  const t = useT()
  return <button className="back" aria-label={t('back')} onClick={onClick}><BackIcon /></button>
}

export function TuneScreen({ form, input, update, onBack, onReport, onFeel, onHome, onSave, onBike, saved }: {
  form: Form; input: FitInput; update: Update; saved: boolean
  onBack: () => void; onReport: () => void; onFeel: () => void; onHome: () => void; onSave: () => void; onBike: () => void
}) {
  const t = useT()
  const u = useUnits()
  const tune = useMemo(() => form.tune ?? startTune(form), [form])
  const item = useMemo(() => (tune.end ? null : nextItem(input, tune)), [input, tune])
  const back = () => { const prev = undoTune(form, tune); if (prev) update(() => prev); else onBack() }
  const look = useMemo(
    () => shopLook(form.cur, computeFit(input).saddleHeight, tune.ride ? null : item, item ? 'whole' : 'side'),
    [form.cur, input, item, tune.ride],
  )
  // one stage for every step, so the camera moves on from where it is
  const stage = (fallback: ReactNode) => <div className="stage"><ShopStage look={look} fallback={fallback} /><BackButton onClick={back} /></div>
  if (!item) return (
    <div className="fix end">
      {stage(<RiderHero />)}
      <Done {...{ form, input, tune, saved, onReport, onFeel, onHome, onSave, onBike }} />
    </div>
  )

  const deg = (n: number) => `${n > 0 ? '+' : n < 0 ? '−' : ''}${Math.abs(n)}°`
  const words = describe(item)
  function describe(it: TuneItem): { part: string; big: string; lines: string[]; how: string; note?: string; dir: StageDir | null } {
    if (it.key === 'saddle') {
      if (it.now === undefined) return { part: t('r.saddleHeight'), big: u.len(it.to), lines: [], how: t('s.fix.set'), dir: null }
      const d = it.to - it.now
      const more = Math.abs(it.off) - Math.abs(d)
      return {
        part: t('own.saddle'), big: t(d > 0 ? 's.fix.up' : 's.fix.down', { n: u.len(Math.abs(d)) }),
        lines: [`${u.num(it.now)} → ${u.len(it.to)}`], how: t(d > 0 ? 's.fix.up.how' : 's.fix.down.how'),
        note: more >= 1 ? t('s.fix.more', { n: u.len(more), step: u.len(SADDLE_STEP) }) : undefined, dir: d > 0 ? 'up' : 'down',
      }
    }
    const { now, to, off } = it
    const heads: string[] = []
    const dl = to.stemLength - now.stemLength
    const ds = to.spacers - now.spacers
    if (dl) heads.push(t(dl < 0 ? 's.fix.shorter' : 's.fix.longer', { n: u.len(Math.abs(dl)) }))
    if (to.stemAngle !== now.stemAngle) heads.push(to.stemAngle === -now.stemAngle && !dl ? t('s.fix.flip') : t('s.fix.angle', { a: deg(to.stemAngle) }))
    if (ds) heads.push(t(ds > 0 ? 's.fix.spacer.add' : 's.fix.spacer.cut', { n: u.len(Math.abs(ds)) }))
    const lines = [
      ...(dl ? [`${t('r.stem')} ${u.num(now.stemLength)} → ${u.len(to.stemLength)}`] : []),
      ...(to.stemAngle !== now.stemAngle ? [`${t('r.stemAngle')} ${deg(now.stemAngle)} → ${deg(to.stemAngle)}`] : []),
      ...(ds ? [`${t('r.spacers')} ${u.num(now.spacers)} → ${u.len(to.spacers)}`] : []),
    ]
    const dir: StageDir = Math.abs(off.x) >= Math.abs(off.y) ? (off.x > 0 ? 'closer' : 'further') : off.y > 0 ? 'down' : 'up'
    const guess = estimatedFields(form).some((k) => k !== 'shoulderWidth')
    return { part: t(dl || to.stemAngle !== now.stemAngle ? 's.part.stem' : 'r.spacers'), big: heads[0], lines, how: t('s.fix.stem.how'), note: guess ? t('s.fix.guess') : undefined, dir }
  }

  return (
    <div className="fix">
      {stage(<RiderStage part={item.key} dir={words.dir} />)}
      <div className="wrap">
        <div className="body" aria-live="polite">
          <div className="say" key={`${tune.ride}|${words.big}|${words.lines[0]}`}>
          {tune.ride ? (
            <>
              <h2>{t('s.rode')}</h2>
              <p className="muted">{t('s.rode.d')}</p>
            </>
          ) : (
            <>
              <h2 className="what" tabIndex={-1}>{words.part}<span className="big">{words.big}</span></h2>
              {words.lines.map((l) => <p className="fromto" key={l}>{l}</p>)}
              <p className="muted">{words.how}</p>
              {words.note && <p className="note">{words.note}</p>}
            </>
          )}
          </div>
        </div>
        <div className="foot">
          {tune.ride ? (
            <>
              <button className="primary" onClick={() => update((f) => rodeIt(f, tune, false))}>{t('s.rode.next')}</button>
              <button className="link" onClick={() => update((f) => rodeIt(f, tune, true))}>{t('s.rode.happy')}</button>
            </>
          ) : (
            <>
              <button className="primary" onClick={() => update((f) => doneItem(f, tune, item, remains))}>{t('s.done')}</button>
              <button className="link" onClick={() => update((f) => skipItem(f, tune, item))}>{t('s.skip')}</button>
            </>
          )}
        </div>
      </div>
    </div>
  )
}

function Done({ form, input, tune, saved, onReport, onFeel, onHome, onSave, onBike }: {
  form: Form; input: FitInput; tune: Tune; saved: boolean
  onReport: () => void; onFeel: () => void; onHome: () => void; onSave: () => void; onBike: () => void
}) {
  const t = useT()
  const u = useUnits()
  const r = useMemo(() => computeFit(input), [input])
  const bars = useMemo(() => cockpitCheck(input), [input])
  const limit = useMemo(() => cockpitAtLimit(input), [input])
  const changed = tune.did.length > 0
  const saddle = useMemo(() => saddleCheck(input), [input])
  const row = (k: 'saddleHeight' | 'stemLength' | 'stemAngle' | 'spacers') => {
    const a = num(tune.before[k]), b = num(form.cur[k])
    if (b === null) return null
    const f = (n: number) => (k === 'stemAngle' ? `${n < 0 ? '−' : n > 0 ? '+' : ''}${Math.abs(n)}°` : u.len(n))
    const isSaddle = k === 'saddleHeight'
    // only call it fine when the check says so; at the parts' limits it says nothing
    const tag = (isSaddle ? saddle : bars)?.keep ? 's.fine' : tune.skip.includes(isSaddle ? 'saddle' : 'cockpit') ? 's.kept' : null
    return (
      <li key={k}>
        <span>{t(isSaddle ? 'r.saddleHeight' : (`cur.${k}` as Key))}</span>
        <b>{a !== null && a !== b ? `${f(a)} → ${f(b)}` : f(b)}{a === b && tag && <small> {t(tag)}</small>}</b>
      </li>
    )
  }
  const alerts = r.warnings.filter((w) => w.code !== 'saddle_change_large').length
  const note = r.frameMismatch ? t(r.frameMismatch === 'too_small' ? 's.note.small' : 's.note.large')
    : bars && (limit || bars.extreme) && !bars.keep ? t('s.note.limit')
    : alerts > 0 ? t('s.note.more') : ''
  return (
    <div className="wrap">
      <div className="body">
        <h2 tabIndex={-1}>{t(changed ? 's.end' : tune.skip.length ? 's.end.skip' : bars?.keep ? 's.end.none' : 's.end.saddle')}</h2>
        <ul className="list">
          {num(form.cur.saddleHeight) === null
            ? <li><span>{t('r.saddleHeight')}</span><b>{u.len(r.saddleHeight)}</b></li>
            : row('saddleHeight')}
          {(['stemLength', 'stemAngle', 'spacers'] as const).map(row)}
          {!bars && <li><span>{t('s.bars.none')}</span><button className="link" onClick={onBike}>{t('s.bars.add')}</button></li>}
        </ul>
        {note && <p className="note">{note}</p>}
        <div className="acts">
          <button className="primary" disabled={saved} onClick={onSave}>{t(saved ? 'hist.saved' : 'hist.save')}</button>
          <button className="secondary" onClick={onReport}>{t('s.report')}</button>
        </div>
        <div className="links">
          <button className="link" onClick={onFeel}>{t('s.feel')}</button>
          <button className="link" onClick={onHome}>{t('s.tohome')}</button>
        </div>
        <p className="by">
          {t('s.credit3d')}<a href="https://sketchfab.com/3d-models/road-bike-cb03b0657fbc4693b59194124ba713db" target="_blank" rel="noreferrer">Tanya Andreeva</a>, <a href="https://creativecommons.org/licenses/by/4.0/" target="_blank" rel="noreferrer">CC BY 4.0</a>{t('s.credit3d.mod')}
        </p>
      </div>
    </div>
  )
}
