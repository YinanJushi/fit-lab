// "I already have a bike that feels good": the shopper picks it (or types its geometry) and the
// stem, stem angle and spacers on it. Its hand position then sizes the new bike instead of the
// body model, which is not yet calibrated.
import { BIKE_TYPES, brandsFor, findBike, modelsFor, useBikes, type BikeType } from '../data/bikes'
import { FRAME_LIMITS, PART_LIMITS, within } from '../engine/limits'
import { useT, type Key } from '../i18n'
import { EMPTY_REF, num, refHands, type Form, type RefForm } from './form'
import { sizeLabel } from './sizeLabel'
import { LenInput, signedText, useUnits } from './units'

const GEO: (keyof RefForm & ('stack' | 'reach' | 'hta' | 'sta'))[] = ['stack', 'reach', 'hta', 'sta']

const LIMIT = { ...FRAME_LIMITS, stem: PART_LIMITS.stemLength, angle: PART_LIMITS.stemAngle, spacers: PART_LIMITS.spacers }

export function ReferenceBike({ form, set }: { form: Form; set: (p: Partial<Form>) => void }) {
  const t = useT()
  const u = useUnits()
  const r = form.ref ?? EMPTY_REF
  useBikes()
  const put = (p: Partial<RefForm>) => set({ ref: { ...r, ...p } })
  const bike = r.brand && r.model ? findBike(r.type, r.brand, r.model, r.year) : undefined
  const ready = refHands(form) !== null
  /** a number no bike has: say what it can be */
  const off = (k: keyof typeof LIMIT) => {
    const n = num(r[k]), [lo, hi] = LIMIT[k], deg = k === 'hta' || k === 'sta' || k === 'angle'
    return n === null || within(n, LIMIT[k]) ? null : <span className="msg">{t('err.range', deg ? { min: lo, max: `${hi}°` } : { min: u.num(lo), max: u.len(hi) })}</span>
  }

  return (
    <section className="group refbike">
      <h3>{t('ref.title')}</h3>
      <p className="muted small">{t('ref.sub')}</p>
      <div className="chips" role="group" aria-label={t('ref.title')}>
        <button className={`chip ${!r.on ? 'on' : ''}`} aria-pressed={!r.on} onClick={() => put({ on: false })}>{t('ref.no')}</button>
        <button className={`chip ${r.on ? 'on' : ''}`} aria-pressed={r.on} onClick={() => put({ on: true })}>{t('ref.yes')}</button>
      </div>
      {r.on && (
        <>
          <div className="chips" role="group" aria-label={t('bike.title')}>
            {BIKE_TYPES.map((k) => (
              <button key={k} className={`chip ${r.type === k ? 'on' : ''}`} aria-pressed={r.type === k}
                onClick={() => put({ type: k as BikeType, brand: '', model: '', year: undefined, size: '' })}>
                {t(`bike.type.${k}` as Key)}
              </button>
            ))}
          </div>
          <label className="field">
            <span className="lbl">{t('bike.brand')}</span>
            <select value={r.brand} onChange={(e) => put({ brand: e.target.value, model: '', year: undefined, size: '' })}>
              <option value="">{t('ref.manual')}</option>
              {brandsFor(r.type).map((b) => <option key={b}>{b}</option>)}
            </select>
          </label>
          {r.brand && (
            <label className="field">
              <span className="lbl">{t('bike.model')}</span>
              <select value={r.model ? `${r.model}|${r.year ?? ''}` : ''}
                onChange={(e) => { const [m, y] = e.target.value.split('|'); put({ model: m, year: y ? Number(y) : undefined, size: '' }) }}>
                <option value="">{t('bike.choose')}</option>
                {modelsFor(r.type, r.brand).map((m) => <option key={`${m.model}|${m.year}`} value={`${m.model}|${m.year}`}>{m.model} ({m.year})</option>)}
              </select>
            </label>
          )}
          {bike && (
            <div className="field">
              <span className="lbl">{t('bike.size')}</span>
              <div className="chips">
                {bike.sizes.map((s) => (
                  <button key={s.label} className={`chip ${r.size === s.label ? 'on' : ''}`} aria-pressed={r.size === s.label}
                    onClick={() => put({ size: s.label, stack: String(s.stack), reach: String(s.reach), hta: String(s.hta), sta: String(s.sta) })}>
                    {sizeLabel(s.label)}
                  </button>
                ))}
              </div>
            </div>
          )}
          {!r.brand && (
            <div className="ref-grid">
              {GEO.map((k) => (
                <label className="field" key={k}>
                  <span className="lbl">{t(`f.${k}` as Key)}</span>
                  <span className="inp">
                    {k === 'hta' || k === 'sta'
                      ? <input inputMode="decimal" value={r[k]} onChange={(e) => put({ [k]: e.target.value })} />
                      : <LenInput value={r[k]} onValue={(v) => put({ [k]: v })} />}
                    <i>{k === 'hta' || k === 'sta' ? '°' : u.label}</i>
                  </span>
                  {off(k)}
                </label>
              ))}
            </div>
          )}
          {r.brand && r.size && <p className="muted small">Stack {u.len(Number(r.stack))} · Reach {u.len(Number(r.reach))} · HTA {r.hta}° · STA {r.sta}°</p>}
          <p className="muted small">{t('ref.parts')}</p>
          <div className="ref-grid">
            <label className="field">
              <span className="lbl">{t('cur.stemLength')}</span>
              <span className="inp"><LenInput value={r.stem} onValue={(v) => put({ stem: v })} /><i>{u.label}</i></span>
              {off('stem')}
            </label>
            <label className="field">
              <span className="lbl">{t('cur.stemAngle')}</span>
              <span className="inp"><input type="text" inputMode="text" autoComplete="off" value={r.angle} placeholder="-6" onChange={(e) => put({ angle: signedText(e.target.value) })} /><i>°</i></span>
              {off('angle')}
            </label>
            <label className="field">
              <span className="lbl">{t('cur.spacers')}</span>
              <span className="inp"><LenInput value={r.spacers} onValue={(v) => put({ spacers: v })} /><i>{u.label}</i></span>
              {off('spacers')}
            </label>
          </div>
          <p className={ready ? 'tip' : 'muted small'} role="status">{t(ready ? 'ref.ready' : 'ref.need')}</p>
        </>
      )}
    </section>
  )
}
