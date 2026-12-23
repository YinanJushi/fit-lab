// Move a pro fit report onto another bike, in three screens: the report's four numbers, the new
// bike, what to set. Geometry only: the saddle and the bar centre stay where the report puts them.
import { useState, type ReactNode } from 'react'
import { transferFit, TRANSFER_MATCH } from '../engine/transfer'
import { SADDLE_LENGTHS, SPACER_MAX, STEM_MAX, STEM_MIN } from '../engine/constants'
import { PART_LIMITS, within } from '../engine/limits'
import { termNote, useT, type Key } from '../i18n'
import { BikeMeasure, Drawing, type Mark } from './BikeSide'
import { BikePicker, PartsNow } from './BikePicker'
import { frameReady, partNum, partOk, REPORT_FIELDS, REPORT_OPTIONAL, num, type Form, type ReportKey, type SaddleType } from './form'
import { LenInput, useUnits } from './units'

type Set = (p: Partial<Form>) => void
const val = (f: Form, k: ReportKey) => num(f.report?.[k] ?? '')
/** A positive setback is almost always a missing minus sign: ask rather than give odd advice. */
/** What a fit report can say, mm: anything else is a slip. S */
const CAN: Record<ReportKey, readonly [number, number]> = { saddleHeight: [500, 950], saddleSetback: [-250, 0], barStack: [400, 850], barReach: [300, 700], crank: PART_LIMITS.crankLength, handlebarReach: PART_LIMITS.barReach }
const good = (f: Form, k: ReportKey) => {
  const v = val(f, k)
  return v === null ? REPORT_OPTIONAL.includes(k) : within(v, CAN[k])
}
export const transferReady = (f: Form): boolean => [...REPORT_FIELDS, ...REPORT_OPTIONAL].every((k) => good(f, k))

const partsOk = (f: Form) => partOk('crankLength', f.crank) && partOk('barReach', f.cur.barReach)
/** The new bike is known, and nothing typed about its parts is impossible. */
export const targetReady = (f: Form): boolean => frameReady(f) && partsOk(f)

export function transferred(form: Form) {
  if (!transferReady(form) || !frameReady(form)) return null
  const v = (k: ReportKey) => val(form, k)
  return transferFit(
    { saddleHeight: v('saddleHeight')!, saddleSetback: v('saddleSetback')!, barStack: v('barStack')!, barReach: v('barReach')!,
      crank: v('crank') ?? undefined, handlebarReach: v('handlebarReach') ?? undefined,
      saddleLength: form.reportSaddle ? SADDLE_LENGTHS[form.reportSaddle] : undefined },
    { stack: num(form.v.stack)!, reach: num(form.v.reach)!, hta: num(form.v.hta)!, sta: num(form.v.sta)! },
    { crank: partNum('crankLength', form.crank), seatpostSetback: num(form.post ?? '') ?? undefined,
      saddleLength: form.saddle ? SADDLE_LENGTHS[form.saddle] : undefined, handlebarReach: partNum('barReach', form.cur.barReach) },
  )
}

function ReportField({ k, form, set, tried, onFocus }: { k: ReportKey; form: Form; set: Set; tried: boolean; onFocus?: () => void }) {
  const t = useT()
  const u = useUnits()
  const need = REPORT_FIELDS.includes(k)
  const v = val(form, k)
  const sign = k === 'saddleSetback' && (v ?? 0) > 0
  const msg = sign ? t('tr.setback.sign') : v !== null && !good(form, k) ? t('err.range', { min: u.num(CAN[k][0]), max: u.len(CAN[k][1]) }) : need && tried && v === null ? t('err.empty', { f: t(`tr.${k}` as Key) }) : ''
  const put = (s: string) => set({ report: { ...form.report, [k]: s } })
  return (
    <div className={`num ${msg ? 'warn' : ''}`} onFocus={onFocus}>
      <label>
        <span className="lbl">{t(`tr.${k}` as Key)}</span>
        <small>{termNote(t, `tr.${k}.en` as Key) || t(`tr.${k}.d` as Key)}</small>
        <span className="inp">
          <LenInput signed={k === 'saddleSetback'} value={form.report?.[k] ?? ''} onValue={put} placeholder={need ? undefined : t('s.optional')}
            aria-invalid={msg !== ''} aria-describedby={msg ? `e-${k}` : undefined} />
          <i>{u.label}</i>
        </span>
      </label>
      {msg && (
        <p className="msg" id={`e-${k}`} role="alert">
          {msg}{sign && <> <button type="button" className="link" onClick={() => put(String(-v!))}>{t('tr.setback.fix')}</button></>}
        </p>
      )}
    </div>
  )
}

export function TransferReport({ form, set, tried, focus, setFocus }: { form: Form; set: Set; tried: boolean; focus: Mark; setFocus: (k: Mark) => void }) {
  const t = useT()
  return (
    <>
      <h2 tabIndex={-1}>{t('tr.title')}</h2>
      <p className="muted">{t('tr.lede')}</p>
      <div className="in-page"><BikeMeasure active={focus} /></div>
      <div className="cells">
        {REPORT_FIELDS.map((k) => <ReportField key={k} k={k} form={form} set={set} tried={tried} onFocus={() => setFocus(k as Mark)} />)}
      </div>
      <details className="fold">
        <summary>{t('tr.old')}<small>{t('tr.old.opt')}</small></summary>
        <div className="cells">
          {REPORT_OPTIONAL.map((k) => <ReportField key={k} k={k} form={form} set={set} tried={tried} />)}
        </div>
        <p className="q" id="q-tr-saddle">{t('tr.saddle')}</p>
        <div className="chips" role="group" aria-labelledby="q-tr-saddle">
          {(['', 'regular', 'short'] as SaddleType[]).map((k) => (
            <button key={k || 'same'} className={`chip ${(form.reportSaddle ?? '') === k ? 'on' : ''}`} aria-pressed={(form.reportSaddle ?? '') === k} onClick={() => set({ reportSaddle: k })}>
              {t(k === 'regular' ? 'now.saddle.regular' : k === 'short' ? 'now.saddle.short' : 'tr.saddle.same')}
            </button>
          ))}
        </div>
      </details>
    </>
  )
}

export function TransferBike({ form, set, tried }: { form: Form; set: Set; tried: boolean }) {
  const t = useT()
  const [open, setOpen] = useState(false)
  return (
    <>
      <h2 tabIndex={-1}>{t('tr.step2')}</h2>
      <BikePicker form={form} set={set} tried={tried} />
      <details className="fold" open={open || !partsOk(form)} onToggle={(e) => setOpen(e.currentTarget.open)}>
        <summary>{t('tr.parts')}<small>{t('tr.old.opt')}</small></summary>
        <PartsNow form={form} set={set} />
      </details>
    </>
  )
}

type Moved = NonNullable<ReturnType<typeof transferred>>

export function TransferDrawing({ res }: { res: Moved }) {
  const t = useT()
  const u = useUnits()
  return <Drawing a={u.num(res.saddleHeight)} b={u.num(res.stemLength)} c={u.num(res.spacers)} label={t('tr.result')} />
}

export function TransferResult({ form, res }: { form: Form; res: Moved }) {
  const t = useT()
  const u = useUnits()
  const rail = (v: number) => { const n = Math.round(v); return n === 0 ? t('r.rail.mid') : t(n > 0 ? 'r.rail.back' : 'r.rail.fwd', { n: u.len(Math.abs(n)) }) }
  const signed = (n: number) => (n < 0 ? '−' : '') + u.len(Math.abs(n))
  const off = res.barError > TRANSFER_MATCH
  /** matched, but only with the cockpit at the edge of what is sold: the frame size is the problem */
  const extreme = Math.abs(res.stemAngle) >= 17 || res.spacers >= SPACER_MAX || res.stemLength <= STEM_MIN || res.stemLength >= STEM_MAX
  const row = (k: string, v: string, note?: ReactNode, id?: string) => (
    <li key={k}><span>{id && <i className="id">{id}</i>}{k}{note && <small>{note}</small>}</span><b>{v}</b></li>
  )
  const warn = off
    ? t('tr.off', {
      parts: [
        Math.abs(res.barDelta.y) >= 3 ? t(res.barDelta.y > 0 ? 'tr.higher' : 'tr.lower', { n: u.len(Math.abs(res.barDelta.y)) }) : '',
        Math.abs(res.barDelta.x) >= 3 ? t(res.barDelta.x > 0 ? 'tr.further' : 'tr.closer', { n: u.len(Math.abs(res.barDelta.x)) }) : '',
      ].filter(Boolean).join(t('fc.join')),
    })
    : extreme ? t('tr.extreme') : ''
  return (
    <>
      <h2 tabIndex={-1}>{t('tr.result')}</h2>
      <div className="in-page"><TransferDrawing res={res} /></div>
      {warn && <div className={`warning ${off ? 'severe' : ''}`} role="note"><span className="warn-icon" aria-hidden="true">!</span><p>{warn}</p></div>}
      <ul className="list notes">
        {row(t('r.saddleHeight'), u.len(res.saddleHeight), res.crankShift !== 0 && t(res.crankShift > 0 ? 'tr.crank.up' : 'tr.crank.down', { n: u.len(Math.abs(res.crankShift)) }), 'A')}
        {row(t('r.rail'), rail(res.railWithSuggested ?? res.railOffset),
          res.railWithSuggested !== null ? t('tr.post.swap', { n: u.len(res.seatpostSuggested!) })
            : res.railOutOfRange ? t('tr.rail.out') : t(res.seatpostOwn ? 'tr.rail.own' : 'tr.rail.assumed', { n: u.len(res.seatpostSetback) }))}
        {row(t('pro.saddleSetback'), signed(res.saddleSetback), res.saddleChanged && t('tr.saddle.moved', { a: signed(val(form, 'saddleSetback')!), b: signed(res.saddleSetback) }))}
        {row(t('r.stem'), u.len(res.stemLength), null, 'B')}
        {row(t('r.stemAngle'), `${res.stemAngle > 0 ? '+' : ''}${res.stemAngle}°`.replace('-', '−'))}
        {row(t('r.spacers'), u.len(res.spacers), null, 'C')}
        {row(t('tr.bar'), `${u.num(res.bar.y)} / ${u.len(res.bar.x)}`, res.barShift !== 0 && t(res.barShift > 0 ? 'tr.bar.fwd' : 'tr.bar.back', { n: u.len(Math.abs(res.barShift)) }))}
      </ul>
      {!warn && <p className="note">{t('tr.match', { n: u.len(res.barError) })}</p>}
      <p className="fine">{t('tr.note')}</p>
    </>
  )
}
