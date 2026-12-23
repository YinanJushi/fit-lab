// The owner's result: first the whole list, then one change at a time in the 3D workshop.
import { useMemo, useState, type CSSProperties, type ReactNode } from 'react'
import { cockpitCheck } from '../engine/owner'
import { SADDLE_STEP } from '../engine/constants'
import { computeFit } from '../engine/fit'
import type { FitInput } from '../engine/types'
import { useT, type Key } from '../i18n'
import { estimatedFields, num, toInput, wantsBars, type Form } from './form'
import { RiderHero, RiderStage, type StageDir } from './RiderPhoto'
import { shopLook } from './shopLook'
import { asFound, doneItem, hoodNow, itemsOf, nextOf, skipItem, tiltNow, tuneOf, undoItem, type TuneItem, type TuneKey } from './tune'
import { useUnits, type UnitFmt } from './units'
import { compare, Look, usePhase } from './World'

const BackIcon = () => (
  <svg width="22" height="22" viewBox="0 0 22 22" aria-hidden="true"><path d="M14 4L7 11l7 7" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" /></svg>
)
export function BackButton({ onClick }: { onClick: () => void }) {
  const t = useT()
  return <button className="back" aria-label={t('back')} onClick={onClick}><BackIcon /></button>
}

/** The open part of the screen: the workshop behind the page shows through here. */
export function Stage({ onBack, children }: { onBack?: () => void; children?: ReactNode }) {
  return <div className="stage" data-stage>{children}{onBack && <BackButton onClick={onBack} />}</div>
}

/** Nose down 2°, level, nose up 1° */
export const tiltWord = (t: ReturnType<typeof useT>, d: number) => (d === 0 ? t('s.tilt.level') : t(d > 0 ? 's.tilt.down' : 's.tilt.up', { n: Math.abs(d) }))
export const hoodWord = (d: number): Key => (d === 0 ? 's.hood.straight' : d > 0 ? 's.hood.in' : 's.hood.out')

type T = ReturnType<typeof useT>
interface Words { part: string; big: string; /** the whole change in one line, for the list */ row: string; lines: string[]; how: string; note?: string; dir: StageDir | null }

/** One change in words: what, how much, how. */
function describe(it: TuneItem, form: Form, t: T, u: UnitFmt): Words {
  const deg = (n: number) => `${n > 0 ? '+' : n < 0 ? '−' : ''}${Math.abs(n)}°`
  if (it.key === 'saddle') {
    const part = t('r.saddleHeight')
    if (it.now === undefined) return { part, big: u.len(it.to), row: u.len(it.to), lines: [], how: t('s.fix.set'), dir: null }
    const d = it.to - it.now
    const big = t(d > 0 ? 's.fix.up' : 's.fix.down', { n: u.len(Math.abs(d)) })
    return {
      part, big, row: big, lines: [`${u.num(it.now)} → ${u.len(it.to)}`], how: t(d > 0 ? 's.fix.up.how' : 's.fix.down.how'),
      note: it.times > 1 ? t('s.fix.times', { n: it.times, step: u.len(SADDLE_STEP) }) : undefined, dir: d > 0 ? 'up' : 'down',
    }
  }
  if (it.key === 'tilt') {
    const big = it.now === undefined ? t('s.fix.tilt.set') : t(it.to < it.now ? 's.fix.tilt.up' : 's.fix.tilt.down', { n: Math.abs(it.to - it.now) })
    return { part: t('s.part.tilt'), big, row: big, lines: [], how: t('s.fix.tilt.how'), note: it.now !== undefined && Math.abs(it.to - it.now) > 1 ? t('s.fix.tilt.more') : undefined, dir: null }
  }
  if (it.key === 'hoods') {
    const big = t(it.now === undefined ? 's.fix.hoods.set' : it.to > it.now ? 's.fix.hoods.in' : 's.fix.hoods.out')
    return { part: t('s.part.hoods'), big, row: big, lines: [], how: t('s.fix.hoods.how'), note: t('s.fix.hoods.max'), dir: null }
  }
  const { now, to, off } = it
  const heads: string[] = []
  const dl = to.stemLength - now.stemLength
  const ds = to.spacers - now.spacers
  const turned = to.stemAngle !== now.stemAngle
  if (dl) heads.push(t(dl < 0 ? 's.fix.shorter' : 's.fix.longer', { n: u.len(Math.abs(dl)) }))
  if (turned) heads.push(to.stemAngle === -now.stemAngle && !dl ? t('s.fix.flip') : t('s.fix.angle', { a: deg(to.stemAngle) }))
  if (ds) heads.push(t(ds > 0 ? 's.fix.spacer.add' : 's.fix.spacer.cut', { n: u.len(Math.abs(ds)) }))
  const lines = [
    ...(dl ? [`${t('r.stem')} ${u.num(now.stemLength)} → ${u.len(to.stemLength)}`] : []),
    ...(turned ? [`${t('r.stemAngle')} ${deg(now.stemAngle)} → ${deg(to.stemAngle)}`] : []),
    ...(ds ? [`${t('r.spacers')} ${u.num(now.spacers)} → ${u.len(to.spacers)}`] : []),
  ]
  const dir: StageDir = Math.abs(off.x) >= Math.abs(off.y) ? (off.x > 0 ? 'closer' : 'further') : off.y > 0 ? 'down' : 'up'
  const swap = dl !== 0 || Math.abs(to.stemAngle) !== Math.abs(now.stemAngle)
  const guess = estimatedFields(form).some((k) => k !== 'shoulderWidth')
  return {
    part: t(dl || turned ? 's.part.stem' : 'r.spacers'), big: heads[0], row: heads.join(t('s.and')), lines,
    how: t(!swap && ds > 0 && !turned ? 's.fix.spacer.how' : 's.fix.stem.how'), note: swap && guess ? t('s.fix.guess') : it.partial ? t('s.fix.part') : undefined, dir,
  }
}

/** Everything there is to change, in order, and how far the rider is. Also the last page once all is done. */
export function PlanScreen({ form, input, onBack, onOpen, onReport, onFeel, onHome, onSave, onBars, saved, flat }: {
  /** 3D cannot run here: a photo stands in */
  flat: boolean
  form: Form; input: FitInput; saved: boolean
  onBack: () => void; onOpen: (k: TuneKey) => void; onReport: () => void; onFeel: () => void; onHome: () => void; onSave: () => void; onBars: () => void
}) {
  const t = useT()
  const u = useUnits()
  const tune = useMemo(() => tuneOf(form), [form])
  const items = useMemo(() => itemsOf(form, tune), [form, tune])
  const next = nextOf(items, tune)
  const r = useMemo(() => computeFit(input), [input])
  const bars = useMemo(() => cockpitCheck(input), [input])
  const look = useMemo(() => shopLook(form, r.saddleHeight, null, 'ride', true), [form, r])
  /** false: only the saddle was asked about and the frame is unknown, so there are no other figures */
  const full = useMemo(() => toInput(form) !== null, [form])
  const left = items.filter((i) => !tune.did.includes(i.key) && !tune.skip.includes(i.key)).length
  const has = (k: TuneKey) => items.some((i) => i.key === k)
  // what was given and is fine as it is
  const fine: [string, string][] = []
  if (!has('saddle')) fine.push([t('r.saddleHeight'), u.len(num(form.cur.saddleHeight) ?? r.saddleHeight)])
  if (!has('tilt') && tiltNow(form) !== null) fine.push([t('s.part.tilt'), tiltWord(t, tiltNow(form)!)])
  if (bars?.keep && !has('cockpit')) fine.push([t('s.bars.none'), ''])
  if (bars && !has('hoods') && hoodNow(form) !== null) fine.push([t('s.part.hoods'), t(hoodWord(hoodNow(form)!))])
  const limit = bars !== null && !bars.keep && !has('cockpit')
  const note = !full ? '' : r.frameMismatch ? t(r.frameMismatch === 'too_small' ? 's.note.small' : 's.note.large')
    : limit ? t('s.note.limit')
    : r.warnings.some((w) => w.code !== 'saddle_change_large') ? t('s.note.more') : ''
  const more = full ? <button className="link" onClick={onReport}>{t('s.report')}</button> : null
  return (
    <div className="flow fix end">
      <Stage onBack={onBack}>{flat ? <RiderHero /> : <small className="tag">{t('s.sketch')}</small>}</Stage><Look look={look} />
      <div className="wrap">
        <div className="body">
          <h2 tabIndex={-1}>{next ? t(tune.did.length ? 's.plan.left' : left === 1 ? 's.plan.one' : 's.plan', { n: left }) : t(tune.did.length ? 's.end' : tune.skip.length ? 's.end.skip' : 's.end.none')}</h2>
          {next && tune.did.length > 0 && <p className="muted">{t('s.plan.ride')}</p>}
          <ol className="list plan">
            {items.map((i, n) => {
              const w = describe(i, form, t, u), did = tune.did.includes(i.key), skip = tune.skip.includes(i.key)
              return (
                <li key={i.key} className={did ? 'did' : i === next ? 'next' : undefined}>
                  <button onClick={() => onOpen(i.key)}>
                    <i aria-hidden="true">{did ? '✓' : n + 1}</i>
                    <span>{w.part}</span>
                    <b>{skip ? t('s.kept') : w.row}{did && <span className="sr-only">{t('s.done')}</span>}</b>
                  </button>
                </li>
              )
            })}
            {fine.map(([k, v]) => <li key={k} className="ok"><span>{k}</span><b>{v} <small>{t('s.fine')}</small></b></li>)}
            {limit && <li className="ok"><span>{t('s.bars.none')}</span><b><small>{t('rep.leave')}</small></b></li>}
            {!wantsBars(form) && <li className="ok"><span>{t('s.bars.none')}</span><button className="link" onClick={onBars}>{t('s.bars.add')}</button></li>}
          </ol>
          {note && <p className="note">{note}</p>}
        </div>
        <div className="foot">
          {next ? (
            <>
              <button className="primary" onClick={() => onOpen(next.key)}>{t(left < items.length ? 's.plan.next' : 's.plan.start')}</button>
              <div className="links">
                {more}
                {tune.did.length > 0 && <button className="link" onClick={onFeel}>{t('s.feel')}</button>}
                <button className="link" onClick={onHome}>{t('s.tohome')}</button>
              </div>
            </>
          ) : (
            <>
              <button className="primary" disabled={saved} onClick={onSave}>{t(saved ? 'hist.saved' : 'hist.save')}</button>
              <div className="links">
                {more}
                <button className="link" onClick={onFeel}>{t('s.feel')}</button>
                <button className="link" onClick={onHome}>{t('s.tohome')}</button>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  )
}

/** Undo, move, do up: lights up with the hands in the picture. */
function Hands() {
  const t = useT(), p = usePhase()
  return <ol className="hands" aria-hidden="true">{(['s.hand.1', 's.hand.2', 's.hand.3'] as const).map((k, i) => <li key={k} className={p === i + 1 ? 'on' : undefined}>{t(k)}</li>)}</ol>
}

/** One part: what, how much, how. Done or not, the way out is back to the list. */
export function FixScreen({ form, input, at, update, onBack, flat }: { form: Form; input: FitInput; at: TuneKey; update: (f: (form: Form) => Form) => void; onBack: () => void; flat: boolean }) {
  const t = useT()
  const u = useUnits()
  const tune = useMemo(() => tuneOf(form), [form])
  const items = useMemo(() => itemsOf(form, tune), [form, tune])
  // the part stays on screen while the page slides away, whatever its state has become
  const n = Math.max(0, items.findIndex((i) => i.key === at)), item = items[n] as TuneItem | undefined
  const did = tune.did.includes(at)
  const [riding, setRiding] = useState(false), [mixed, setMixed] = useState(100)
  const look = useMemo(() => shopLook(did ? form : asFound(form, tune), computeFit(input).saddleHeight, item ?? null, 'whole', riding), [form, tune, input, item, did, riding])
  if (!item) return null
  // the saddle's height and the bars change how someone sits; a degree of tilt does not show
  const shows = !flat && !did && (item.key === 'cockpit' || (item.key === 'saddle' && item.now !== undefined))
  const w = describe(item, form, t, u)
  const act = (f: (form: Form) => Form) => { update(f); onBack() }
  return (
    <div className="flow fix">
      {/* the photo's arrow cannot show a tilt or a turn: those keep the still workshop */}
      <Stage onBack={onBack}>{flat && (item.key === 'saddle' || item.key === 'cockpit') && <RiderStage part={item.key} dir={w.dir} />}{!flat && (riding ? <small className="tag">{t('s.sketch')}</small> : look.tool && <Hands />)}</Stage><Look look={look} />
      <div className="wrap">
        <div className="body">
          <h2 className="what" tabIndex={-1}>{w.part}{items.length > 1 && <small>{t('s.plan.at', { i: n + 1, n: items.length })}</small>}<span className="big">{w.big}</span></h2>
          {w.lines.map((l) => <p className="fromto" key={l}>{l}</p>)}
          {w.note && <p className="note">{w.note}</p>}
          {shows && (
            <div className="seg" role="group">
              {[false, true].map((r) => <button key={String(r)} aria-pressed={riding === r} onClick={() => { setRiding(r); setMixed(100) }}>{t(r ? 's.see.ride' : 's.see.how')}</button>)}
            </div>
          )}
          {riding && shows
            ? <label className="ba"><span>{t('s.before')}</span><input type="range" min={0} max={100} value={mixed} aria-label={t('s.ba')} style={{ '--v': `${mixed}%` } as CSSProperties} onChange={(e) => { setMixed(+e.target.value); compare(+e.target.value / 100) }} /><span>{t('s.after')}</span></label>
            : <p className="muted">{w.how}</p>}
        </div>
        <div className="foot">
          {did
            ? <button className="secondary" onClick={() => act((f) => undoItem(f, at))}>{t('s.undo')}</button>
            : <button className="primary" onClick={() => act((f) => doneItem(f, item))}>{t('s.done')}</button>}
          {!did && !tune.skip.includes(at) && <button className="link" onClick={() => act((f) => skipItem(f, item))}>{t('s.skip')}</button>}
        </div>
      </div>
    </div>
  )
}
