import { useMemo } from 'react'
import { transferFit, TRANSFER_MATCH } from '../engine/transfer'
import { SADDLE_LENGTHS, SPACER_MAX, STEM_MAX, STEM_MIN } from '../engine/constants'
import { termNote, useT, type Key } from '../i18n'
import { BikePicker, PartsNow } from './BikePicker'
import { FRAME_FIELDS, REPORT_FIELDS, REPORT_OPTIONAL, complete, num, type Form, type ReportKey, type SaddleType } from './form'
import { LenInput, useUnits } from './units'
import { PartsSvg } from './Diagrams'

/**
 * Move a pro fit report onto another bike. Geometry only: the saddle and the bar centre stay where
 * the report puts them, and this works out the stem, spacers and saddle clamping on the new frame.
 */
export function Transfer({ form, set }: { form: Form; set: (p: Partial<Form>) => void }) {
  const t = useT()
  const u = useUnits()
  const rep = form.report ?? {}
  const setRep = (k: ReportKey, v: string) => set({ report: { ...rep, [k]: v } })
  const val = (k: ReportKey) => num(rep[k] ?? '')
  // a positive setback is almost always a missing minus sign: wait for it rather than give odd advice
  const ready = REPORT_FIELDS.every((k) => val(k) !== null && (k === 'saddleSetback' ? val(k)! <= 0 : val(k)! > 0))
  const frameReady = complete(form, FRAME_FIELDS)

  const res = useMemo(() => {
    if (!ready || !frameReady) return null
    const frame = { stack: num(form.v.stack)!, reach: num(form.v.reach)!, hta: num(form.v.hta)!, sta: num(form.v.sta)! }
    return transferFit(
      { saddleHeight: val('saddleHeight')!, saddleSetback: val('saddleSetback')!, barStack: val('barStack')!, barReach: val('barReach')!,
        crank: val('crank') ?? undefined, handlebarReach: val('handlebarReach') ?? undefined,
        saddleLength: form.reportSaddle ? SADDLE_LENGTHS[form.reportSaddle] : undefined },
      frame,
      { crank: num(form.crank ?? '') ?? undefined, seatpostSetback: num(form.post ?? '') ?? undefined,
        saddleLength: form.saddle ? SADDLE_LENGTHS[form.saddle] : undefined, handlebarReach: num(form.cur.barReach ?? '') ?? undefined },
    )
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready, frameReady, form.report, form.v, form.crank, form.post, form.saddle, form.reportSaddle, form.cur.barReach])

  const field = (k: ReportKey) => (
    <label className="field" key={k}>
      <span className="lbl">{t(`tr.${k}` as Key)}<small className="tr-en">{termNote(t, `tr.${k}.en` as Key)}</small></span>
      <span className="inp">
        <LenInput value={rep[k] ?? ''} onValue={(v) => setRep(k, v)} aria-describedby={`tr-${k}`} />
        <i>{u.label}</i>
      </span>
      <small id={`tr-${k}`} className="muted">{t(`tr.${k}.d` as Key)}</small>
      {k === 'saddleSetback' && (val(k) ?? 0) > 0 && <small className="tire-warn" role="alert">{t('tr.setback.sign')}</small>}
    </label>
  )
  const railText = (v: number) => { const n = Math.round(v); return n === 0 ? t('r.rail.mid') : t(n > 0 ? 'r.rail.back' : 'r.rail.fwd', { n: u.len(Math.abs(n)) }) }
  const signed = (n: number) => (n < 0 ? '−' : '') + u.len(Math.abs(n))
  const off = res && res.barError > TRANSFER_MATCH
  /** matched, but only with the cockpit at the edge of what is sold: the frame size is the problem */
  const extreme = res && (Math.abs(res.stemAngle) >= 17 || res.spacers >= SPACER_MAX || res.stemLength <= STEM_MIN || res.stemLength >= STEM_MAX)

  return (
    <section className="transfer">
      <h2>{t('tr.title')}</h2>
      <p className="muted">{t('tr.lede')}</p>

      <section className="group">
        <h3>{t('tr.step1')}</h3>
        <p className="coords-note">{t('tr.step1.d')}</p>
        {REPORT_FIELDS.map((k) => field(k))}
        <details className="optional">
          <summary>{t('tr.old')}<small>{t('tr.old.opt')}</small></summary>
          {REPORT_OPTIONAL.map((k) => field(k))}
          <div className="field">
            <span className="lbl">{t('tr.saddle')}</span>
            <div className="chips" role="group" aria-label={t('tr.saddle')}>
              {(['', 'regular', 'short'] as SaddleType[]).map((k) => (
                <button key={k || 'unknown'} className={`chip ${(form.reportSaddle ?? '') === k ? 'on' : ''}`} aria-pressed={(form.reportSaddle ?? '') === k} onClick={() => set({ reportSaddle: k })}>
                  {t(k === 'regular' ? 'now.saddle.regular' : k === 'short' ? 'now.saddle.short' : 'tr.saddle.same')}
                </button>
              ))}
            </div>
            <small className="muted">{t('tr.saddle.d')}</small>
          </div>
        </details>
      </section>

      <section className="group">
        <h3>{t('tr.step2')}</h3>
        <BikePicker form={form} set={set} />
        <div className="tr-frame">
          {FRAME_FIELDS.map((k) => (
            <label className="field" key={k}>
              <span className="lbl">{t(`f.${k}` as Key)}</span>
              <span className="inp">
                {k === 'hta' || k === 'sta' ? (
                  <input type="number" inputMode="decimal" step={0.5} value={form.v[k]} onChange={(e) => set({ v: { ...form.v, [k]: e.target.value } })} />
                ) : (
                  <LenInput value={form.v[k]} onValue={(v) => set({ v: { ...form.v, [k]: v } })} />
                )}
                <i>{k === 'hta' || k === 'sta' ? '°' : u.label}</i>
              </span>
            </label>
          ))}
        </div>
        <PartsNow form={form} set={set} title={t('tr.parts')} />
      </section>

      {!res && <p className="muted tr-wait">{t(ready ? 'tr.need.frame' : (val('saddleSetback') ?? 0) > 0 ? 'tr.need.sign' : 'tr.need.report')}</p>}
      {res && (
        <section className="group tr-result" aria-live="polite">
          <h3>{t('tr.result')}</h3>
          <div className="rows">
            <div className="row"><span className="k">{t('r.saddleHeight')}</span><span className="v">{u.len(res.saddleHeight)}</span></div>
            {res.crankShift !== 0 && <p className="coords-note">{t(res.crankShift > 0 ? 'tr.crank.up' : 'tr.crank.down', { n: u.len(Math.abs(res.crankShift)) })}</p>}
            <div className="row"><span className="k">{t('r.rail')}</span>
              <span className="v">{railText(res.railWithSuggested ?? res.railOffset)}</span></div>
            {res.railWithSuggested !== null ? (
              <p className="coords-note tire-warn">{t('r.seatpost.swap', { n: u.len(res.seatpostSuggested!) })} {t('r.rail.swapped', { n: u.len(res.seatpostSuggested!), now: railText(res.railOffset) })}</p>
            ) : (
              <p className="coords-note">{t(res.seatpostOwn ? 'tr.rail.own' : 'tr.rail.assumed', { n: u.len(res.seatpostSetback) })}</p>
            )}
            {res.railOutOfRange && res.seatpostSuggested === null && <p className="coords-note tire-warn">{t('tr.rail.out')}</p>}
            <div className="row"><span className="k">{t('pro.saddleSetback')}</span><span className="v">{signed(res.saddleSetback)}</span></div>
            {res.saddleChanged && <p className="coords-note">{t('tr.saddle.moved', { a: signed(val('saddleSetback')!), b: signed(res.saddleSetback) })}</p>}
            <div className="row"><span className="k">{t('r.stem')}</span><span className="v">{u.len(res.stemLength)}</span></div>
            <div className="row"><span className="k">{t('r.stemAngle')}</span><span className="v">{`${res.stemAngle > 0 ? '+' : ''}${res.stemAngle}°`}</span></div>
            <div className="row"><span className="k">{t('r.spacers')}</span><span className="v">{u.len(res.spacers)}</span></div>
            <div className="row"><span className="k">{t('pro.barStackReach')}</span><span className="v">{t('pro.pair', { s: u.len(res.bar.y), r: u.len(res.bar.x) })}</span></div>
          </div>
          {res.barShift !== 0 && <p className="coords-note">{t(res.barShift > 0 ? 'tr.bar.fwd' : 'tr.bar.back', { n: u.len(Math.abs(res.barShift)) })}</p>}
          {extreme && (
            <div className="warning" role="note">
              <span className="warn-icon" aria-hidden="true">!</span>
              <p>{t('tr.extreme')}</p>
            </div>
          )}
          {off ? (
            <div className="warning" role="note">
              <span className="warn-icon" aria-hidden="true">!</span>
              <p>{t('tr.off', {
                parts: [
                  Math.abs(res.barDelta.y) >= 3 ? t(res.barDelta.y > 0 ? 'tr.higher' : 'tr.lower', { n: u.len(Math.abs(res.barDelta.y)) }) : '',
                  Math.abs(res.barDelta.x) >= 3 ? t(res.barDelta.x > 0 ? 'tr.further' : 'tr.closer', { n: u.len(Math.abs(res.barDelta.x)) }) : '',
                ].filter(Boolean).join(t('fc.join')),
              })}</p>
            </div>
          ) : (
            <p className="tr-match">{t('tr.match', { n: u.len(res.barError) })}</p>
          )}
          <PartsSvg active="9" label={t('tr.result')} />
          <p className="coords-note">{t('tr.note')}</p>
        </section>
      )}
    </section>
  )
}
