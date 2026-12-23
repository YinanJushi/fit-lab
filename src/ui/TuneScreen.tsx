// The owner's result: first the whole list, then one change at a time in the 3D workshop.
import { useMemo, useState, type CSSProperties, type ReactNode } from 'react'
import { CLEAT_SOURCE, cleatCheck } from '../engine/cleat'
import { hoodCheck, tiltCheck } from '../engine/details'
import { cockpitCheck, foreCheck, saddleCheck } from '../engine/owner'
import { SOURCE_URL, SYMPTOMS } from '../engine/symptoms'
import { RAIL_RANGE, SADDLE_STEP } from '../engine/constants'
import { computeFit } from '../engine/fit'
import type { FitInput } from '../engine/types'
import { useT, type Key } from '../i18n'
import { estimatedFields, toInput, wantsBars, type Form } from './form'
import { PART } from './Feel'
import { RiderHero, RiderStage, type StageDir } from './RiderPhoto'
import { shopLook } from './shopLook'
import { asFound, doneItem, hoodNow, isLook, itemsOf, modeOf, nextOf, saddleNext, skipItem, stuck, tiltNow, tuneOf, undoItem, type TuneItem, type TuneKey } from './tune'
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
  if (it.key === 'care') {
    if (it.of) return { part: it.of === 'care' ? t('s.care') : t(PART[it.of]), big: t('s.fix.back'), row: t('s.fix.back'), lines: [], how: t('s.fix.back.how'), dir: null }
    const big = t(`do.${it.why!.fix}` as Key)
    return { part: t(`sym.${it.why!.symptom}` as Key), big, row: big, lines: [], how: t(`fix.${it.why!.fix}` as Key), dir: null }
  }
  if (it.key === 'cleat') {
    const part = t('s.part.cleat'), band = `${u.num(it.band[0])}–${u.len(it.band[1])}`, how = t('s.fix.cleat.how')
    if (it.now === undefined || it.to === undefined) return { part, big: t('s.fix.cleat.set', { n: band }), row: band, lines: [], how, note: t('s.fix.cleat.seat', { a: u.num(10), lo: u.num(3), hi: u.len(6) }), dir: null }
    const big = t(it.by > 0 ? 's.fix.cleat.back' : 's.fix.cleat.fwd', { n: u.len(Math.abs(it.by)) })
    return { part, big, row: big, lines: [t('s.fix.cleat.line', { from: u.num(it.now).replace('-', '−'), to: u.len(it.to).replace('-', '−') })], how, note: Math.abs(it.by) > 10 ? t('s.fix.cleat.end') : undefined, dir: null }
  }
  if (it.key === 'fore') {
    const part = t('s.part.fore')
    if (it.by === 0) { const n = u.len(it.start ?? (it.band[0] + it.band[1]) / 2); return { part, big: t('s.fix.fore.set', { n }), row: t('s.fix.fore.about', { n }), lines: [t('s.fix.fore.give', { n: u.len(Math.round((it.band[1] - it.band[0]) / 2)) })], how: t('s.fix.fore.check'), dir: null } }
    const by = Math.abs(it.by), big = t(it.by > 0 ? 's.fix.fore.back' : 's.fix.fore.fwd', { n: u.len(by) })
    return {
      part, big, row: big, lines: it.now === undefined || it.to === undefined ? [] : [`${u.num(it.now)} → ${u.len(it.to)}`], how: t('s.fix.fore.how'),
      note: by > RAIL_RANGE ? t('s.fix.fore.rail') : by > SADDLE_STEP ? t('s.fix.fore.more', { step: u.len(SADDLE_STEP) }) : undefined, dir: null,
    }
  }
  if (it.key === 'saddle') {
    const part = t('r.saddleHeight')
    if (it.now === undefined) return { part, big: u.len(it.to), row: u.len(it.to), lines: [], how: t('s.fix.set'), dir: null }
    // the list says how far in all, the page how far this time
    const d = it.to - it.now, next = saddleNext(it)
    const say = (mm: number) => t(d > 0 ? 's.fix.up' : 's.fix.down', { n: u.len(Math.abs(mm)) })
    return {
      part, big: say(next - it.now), row: say(d), lines: [`${u.num(it.now)} → ${u.len(next)}`], how: t(d > 0 ? 's.fix.up.how' : 's.fix.down.how'),
      note: it.follows ? t('s.fix.follow') : it.times > 1 ? t('s.fix.times', { all: u.len(Math.abs(d)), n: it.times }) : undefined, dir: d > 0 ? 'up' : 'down',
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
    how: t('s.fix.stem.how', { do: t(swap ? 's.fix.stem.swap' : turned ? 's.fix.stem.flip' : ds > 0 ? 's.fix.stem.add' : 's.fix.stem.cut') }), note: swap && guess ? t('s.fix.guess') : it.partial ? t('s.fix.part') : undefined, dir,
  }
}

/** Everything there is to change, in order, and how far the rider is. Also the last page once all is done. */
export function PlanScreen({ form, input, onBack, onOpen, onReport, onFeel, onCheck, onLook, onRule, onHome, onSave, onBars, saved, flat }: {
  /** 3D cannot run here: a photo stands in */
  flat: boolean
  form: Form; input: FitInput; saved: boolean
  onBack: () => void; onOpen: (k: TuneKey) => void; onReport: () => void
  /** say again where it hurts */
  onFeel: () => void
  /** say how the last change rides */
  onCheck: () => void
  onLook: () => void
  /** show what the formulas say, though nothing hurts */
  onRule: () => void
  onHome: () => void; onSave: () => void; onBars: () => void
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
  const open = items.filter((i) => !tune.did.includes(i.key) && !tune.skip.includes(i.key)), looks = open.filter(isLook).length, left = open.length - looks
  const nth = (i: TuneItem) => items.filter((x) => !isLook(x)).indexOf(i) + 1
  const has = (k: TuneKey) => items.some((i) => i.key === k)
  const mode = modeOf(form), jam = useMemo(() => stuck(input, form), [input, form])
  // what was given and is not on the list: fine as it is, or left alone because nothing there hurts
  const fine: [string, string, boolean][] = []
  const seat = saddleCheck(input), fore = foreCheck(input), feet = cleatCheck(input), leave = t('rep.leave')
  const show = (ok: boolean) => ok || mode === 'rule'
  // not "fine" while the advice for a sore foot is to move them
  if (!has('cleat') && feet?.now !== undefined && next?.why?.fix !== 'cleat_back') fine.push([t('s.part.cleat'), u.len(feet.now), feet.keep])
  if (!has('saddle') && seat) fine.push([t('r.saddleHeight'), u.len(seat.now), seat.keep])
  if (!has('fore') && fore.now !== undefined) fine.push([t('s.part.fore'), u.len(fore.now), fore.keep])
  if (!has('tilt') && tiltNow(form) !== null) fine.push([t('s.part.tilt'), tiltWord(t, tiltNow(form)!), tiltCheck(tiltNow(form)!).keep])
  if (bars?.keep && !has('cockpit')) fine.push([t('s.bars.none'), '', true])
  if (bars && !has('hoods') && hoodNow(form) !== null) fine.push([t('s.part.hoods'), t(hoodWord(hoodNow(form)!)), hoodCheck(hoodNow(form)!).keep])
  const limit = bars !== null && !bars.keep && !has('cockpit')
  const note = !full ? '' : r.frameMismatch ? t(r.frameMismatch === 'too_small' ? 's.note.small' : 's.note.large')
    : limit && mode === 'rule' ? t('s.note.limit')
    : r.warnings.some((w) => w.code !== 'saddle_change_large') ? t('s.note.more') : ''
  const more = full ? <button className="link" onClick={onReport}>{t('s.report')}</button> : null
  /** the saddle has moved once and has further to go: ride first */
  const pause = tune.begun === true && form.trial?.key === 'saddle'
  const waiting = pause || (!next && form.trial !== undefined && tune.did.length > 0)
  const back = next?.back === true, last = form.trial?.key
  const [title, line] = jam ? [t(`s.stuck.${jam}`), t(jam === 'conflict' ? 'sym.conflict' : 's.stuck.tried.d')]
    : pause ? [t('s.plan.pause'), t('s.plan.pause.d')]
    : back ? [t('s.plan.back'), t('s.plan.back.d')]
    : next && mode === 'pain' ? [t('s.plan.pain'), t('s.for', { s: t(`sym.${next.why!.symptom}` as Key) })]
    : next && left === 0 ? [t(tune.did.length || form.kept?.length ? 's.plan.look.left' : 's.plan.look', { n: looks }), t('s.plan.look.d')]
    : next ? [t(tune.did.length || form.kept?.length ? 's.plan.left' : left === 1 ? 's.plan.one' : 's.plan', { n: left }), last === 'cleat' && next.key === 'saddle' ? t('s.plan.seat') : tune.did.length || form.kept?.length ? t('s.plan.ride') : looks ? t('s.plan.look.too', { n: looks }) : '']
    : waiting ? [t('s.end.ride'), t('s.end.ride.d')]
    : mode === 'good' ? [t('s.end.good'), t('s.end.good.d')]
    : [t(tune.did.length ? 's.end' : tune.skip.length ? 's.end.skip' : 's.end.none'), '']
  /** the cleats have moved and the saddle has yet to follow: not the moment to ride */
  const between = last === 'cleat' && next?.key === 'saddle'
  const save = <button className="link" disabled={saved} onClick={onSave}>{t(saved ? 'hist.saved' : 'hist.save')}</button>
  const rule = mode !== 'rule' && !waiting && !back ? <button className="link" onClick={onRule}>{t('s.rule')}</button> : null
  return (
    <div className="flow fix end">
      <Stage onBack={onBack}>{flat ? <RiderHero /> : <small className="tag">{t('s.sketch')}</small>}</Stage><Look look={look} />
      <div className="wrap">
        <div className="body">
          <h2 tabIndex={-1}>{title}</h2>
          {line && <p className="muted">{line}{rule && <> {rule}</>}</p>}
          <ol className="list plan">
            {items.map((i) => {
              const w = describe(i, form, t, u), did = tune.did.includes(i.key), skip = tune.skip.includes(i.key)
              return (
                <li key={i.key} className={did ? 'did' : i === next && !waiting ? 'next' : isLook(i) ? 'look' : undefined}>
                  <button onClick={() => onOpen(i.key)}>
                    <i aria-hidden="true">{did ? '✓' : isLook(i) ? '' : nth(i)}</i>
                    <span>{w.part}</span>
                    <b>{skip ? t('s.kept') : w.row}{did && <span className="sr-only">{t('s.done')}</span>}</b>
                  </button>
                </li>
              )
            })}
            {fine.filter(([, , ok]) => show(ok)).map(([k, v, ok]) => <li key={k} className="ok"><span>{k}</span><b>{v} <small>{ok ? t('s.fine') : leave}</small></b></li>)}
            {limit && mode === 'rule' && <li className="ok"><span>{t('s.bars.none')}</span><b><small>{leave}</small></b></li>}
            {!wantsBars(form) && <li className="ok"><span>{t('s.bars.none')}</span><button className="link" onClick={onBars}>{t('s.bars.add')}</button></li>}
          </ol>
          {note && <p className="note">{note}</p>}
        </div>
        <div className="foot">
          {next && !waiting ? <button className="primary" onClick={() => onOpen(next.key)}>{t(isLook(next) ? 's.plan.look.go' : open.length < items.length || tune.begun ? 's.plan.next' : 's.plan.start')}</button>
            : jam ? <button className="primary" onClick={onLook}>{t('s.looks')}</button>
            : waiting ? <button className="primary" onClick={onCheck}>{t('s.rode')}</button>
            : <button className="primary" disabled={saved} onClick={onSave}>{t(saved ? 'hist.saved' : 'hist.save')}</button>}
          <div className="links">
            {more}
            {waiting && save}
            {next && form.trial && !between && !waiting && <button className="link" onClick={onCheck}>{t('s.rode')}</button>}
            {!waiting && !(next && form.trial && !between) && <button className="link" onClick={onFeel}>{t(mode === 'pain' ? 's.feel.change' : 's.feel')}</button>}
            <button className="link" onClick={onHome}>{t('s.tohome')}</button>
          </div>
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

/** Where the advice for this place comes from. */
function Basis({ symptom }: { symptom: string }) {
  const t = useT()
  const list = SYMPTOMS.find((r) => r.symptom === symptom)?.sources ?? []
  return (
    <p className="basis">
      {t('sym.source')} {list.map((s, i) => <span key={s}>{i > 0 && ', '}<a href={SOURCE_URL[s]} target="_blank" rel="noopener noreferrer">{t(`symsrc.${s}` as Key)}</a></span>)}
    </p>
  )
}

/** One part: what, how much, how. Done or not, the way out is back to the list. */
export function FixScreen({ form, input, at, update, onBack, flat }: { form: Form; input: FitInput; at: TuneKey; update: (f: (form: Form) => Form) => void; onBack: () => void; flat: boolean }) {
  const t = useT()
  const u = useUnits()
  const tune = useMemo(() => tuneOf(form), [form])
  const items = useMemo(() => itemsOf(form, tune), [form, tune])
  // the part stays on screen while the page slides away, whatever its state has become
  const item = items.find((i) => i.key === at) ?? items[0] as TuneItem | undefined
  const steps = items.filter((i) => !isLook(i)), n = steps.indexOf(item!)
  const did = tune.did.includes(at)
  const [riding, setRiding] = useState(false), [mixed, setMixed] = useState(100)
  const look = useMemo(() => shopLook(did ? form : asFound(form, { ...tune, begun: undefined }), computeFit(input).saddleHeight, item && did && item.key === 'fore' ? { ...item, by: 0 } : item?.key === 'saddle' && !did ? { ...item, to: saddleNext(item) } : item ?? null, 'whole', riding), [form, tune, input, item, did, riding])
  if (!item) return null
  // the saddle's height and the bars change how someone sits; a degree of tilt does not show
  const shows = !flat && !did && (item.key === 'cockpit' || (item.key === 'saddle' && item.now !== undefined))
  const w = describe(item, form, t, u)
  const act = (f: (form: Form) => Form) => { update(f); onBack() }
  return (
    <div className="flow fix">
      {/* the photo's arrow cannot show a tilt or a turn: those keep the still workshop */}
      <Stage onBack={onBack}>{flat && (item.key === 'saddle' || item.key === 'cockpit') && <RiderStage part={item.key} dir={w.dir} />}{!flat && (riding || item.key === 'cleat' ? <small className="tag">{t('s.sketch')}</small> : look.tool && <Hands />)}</Stage><Look look={look} />
      <div className="wrap">
        <div className="body">
          <h2 className="what" tabIndex={-1}>{w.part}{n < 0 ? <small>{t('s.looks')}</small> : steps.length > 1 && <small>{t('s.plan.at', { i: n + 1, n: steps.length })}</small>}<span className="big">{w.big}</span></h2>
          {item.why && item.key !== 'care' && <p className="muted">{t('s.for', { s: t(`sym.${item.why.symptom}` as Key) })}</p>}
          {w.lines.map((l) => <p className="fromto" key={l}>{l}</p>)}
          {w.note && <p className="note">{w.note}</p>}
          {shows && (
            <div className="seg" role="group">
              {[false, true].map((r) => <button key={String(r)} aria-pressed={riding === r} onClick={() => { setRiding(r); setMixed(100) }}>{t(r ? 's.see.ride' : 's.see.how')}</button>)}
            </div>
          )}
          {riding && shows
            ? <label className="ba"><span>{t('s.before')}</span><input type="range" min={0} max={100} value={mixed} aria-label={t('s.ba')} style={{ '--v': `${mixed}%` } as CSSProperties} onChange={(e) => { setMixed(+e.target.value); compare(+e.target.value / 100) }} /><span>{t('s.after')}</span></label>
            : w.how.includes('\n') ? <ol className="muted steps">{w.how.split('\n').map((l) => <li key={l}>{l}</li>)}</ol> : <p className="muted">{w.how}</p>}
          {item.why && <Basis symptom={item.why.symptom} />}
          {item.key === 'cleat' && <p className="basis">{t('sym.source')} <a href={CLEAT_SOURCE} target="_blank" rel="noopener noreferrer">Hogg 2014</a></p>}
        </div>
        <div className="foot">
          {did
            ? <button className="secondary" onClick={() => act((f) => undoItem(f, at))}>{t('s.undo')}</button>
            : <button className="primary" onClick={() => act((f) => doneItem(f, item))}>{t('s.done')}</button>}
          {!did && at === 'saddle' && tune.begun && <button className="link" onClick={() => act((f) => undoItem(f, at))}>{t('s.undo')}</button>}
          {!did && !tune.skip.includes(at) && <button className="link" onClick={() => act((f) => skipItem(f, item))}>{t(item.why ? 's.skip.why' : at === 'saddle' && tune.begun ? 's.skip.here' : 's.skip')}</button>}
        </div>
      </div>
    </div>
  )
}
