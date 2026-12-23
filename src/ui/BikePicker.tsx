import { FRAME_LIMITS, PART_LIMITS, unitFix } from '../engine/limits'
import { useState } from 'react'
import { shortSize } from './sizeLabel'
import { BIKE_TYPES, brandsFor, COMMON_BRANDS, findBike, modelsFor, searchBikes, useBikes, type BikeType } from '../data/bikes'
import { useT, type Key } from '../i18n'
import { FrameDiagram } from './Diagrams'
import { Loading } from './Extras'
import { LenInput, useUnits } from './units'
import { BAR_REACH_PICKS, complete, CRANK_PICKS, FRAME_FIELDS, isAngle, num, partOk, POST_PICKS, status, type CustomBike, type FieldKey, type Form, type SaddleType } from './form'

export const MINE = '__mine__'

/** Search first. Browsing by brand and typing the geometry wait behind one fold-out. */
export function BikePicker({ form, set, tried = false }: { form: Form; set: (p: Partial<Form>) => void; tried?: boolean }) {
  const t = useT()
  const ready = useBikes()
  const { type, brand, model, size, year } = form.bike
  const [q, setQ] = useState('')
  const [focus, setFocus] = useState<FieldKey>('stack')
  const results = q.trim().length >= 2 ? searchBikes(null, q, COMMON_BRANDS.some((b) => b.q === q) ? 60 : 12) : []
  const bike = model && brand !== MINE ? findBike(type, brand, model, year) : undefined
  const custom = brand === MINE ? form.customBikes.find((b) => b.id === model) : undefined
  const typed = !model && complete(form, FRAME_FIELDS)
  const [manual, setManual] = useState(typed)
  const noFrame = { ...form.v, stack: '', reach: '', hta: '', sta: '' }
  const fill = (g: { stack: number; reach: number; hta: number; sta: number }) =>
    ({ ...form.v, stack: String(g.stack), reach: String(g.reach), hta: String(g.hta), sta: String(g.sta) })
  const pick = (b: { type: BikeType; brand: string; model: string; year?: number }) => {
    setQ('')
    setManual(false)
    set({ bike: { type: b.type, brand: b.brand, model: b.model, year: b.year, size: '' }, v: noFrame })
  }
  const clear = (patch: Partial<Form['bike']> = {}) =>
    set({ bike: { type, brand: '', model: '', year: undefined, size: '', ...patch }, v: noFrame })

  return (
    <section className="picker">
      {bike || custom ? (
        <p className="picked">
          <strong>{custom ? custom.name : `${brand} ${model}`}</strong>
          <button className="link" onClick={() => clear()}>{t('s.bike.change')}</button>
        </p>
      ) : (
        <div className="search">
          <input type="search" value={q} placeholder={t('bike.search')} aria-label={t('bike.search')} onChange={(e) => setQ(e.target.value)} />
          {results.length > 0 && (
            <ul className="results">
              {results.map((b) => (
                <li key={`${b.type}|${b.brand}|${b.model}|${b.year}`}>
                  <button onClick={() => pick(b)}><strong>{b.brand}</strong> {b.model} <small>{b.year}</small></button>
                </li>
              ))}
            </ul>
          )}
          {q.trim().length >= 2 && results.length === 0 && <p className="msg">{ready ? t('s.bike.nohit') : <Loading />}</p>}
          {!q && (
            <>
              <p className="q" id="q-brand">{t('s.bike.brands')}</p>
              <div className="chips" role="group" aria-labelledby="q-brand">
                {COMMON_BRANDS.map((b) => <button key={b.q} className="chip" onClick={() => setQ(b.q)}>{form.lang === 'zh' ? b.zh : b.q}</button>)}
              </div>
            </>
          )}
          {!q && form.customBikes.length > 0 && (
            <div className="chips">
              {form.customBikes.map((c) => (
                <button key={c.id} className="chip" onClick={() => set({ bike: { type: c.type, brand: MINE, model: c.id, year: undefined, size: '' }, v: fill(c) })}>{c.name}</button>
              ))}
            </div>
          )}
        </div>
      )}
      {bike && (
        <>
          <p className="q" id="q-size">{t('bike.size')}</p>
          <div className="size-btns" role="group" aria-labelledby="q-size">
            {bike.sizes.map((s) => (
              <button key={s.label} aria-pressed={size === s.label} onClick={() => set({ bike: { ...form.bike, size: s.label }, v: fill(s) })}>{shortSize(s.label)}</button>
            ))}
          </div>
          {tried && !size && <p className="msg" role="alert">{t('s.pick')}</p>}
        </>
      )}
      {custom && <button className="link" onClick={() => set({ customBikes: form.customBikes.filter((b) => b.id !== custom.id), bike: { type, brand: '', model: '', size: '' }, v: noFrame })}>{t('bike.remove')}</button>}
      {!bike && !custom && tried && !typed && <p className="msg" role="alert">{t('s.bike.need')}</p>}
      {!bike && !custom && (
        <details className="fold" open={manual} onToggle={(e) => setManual(e.currentTarget.open)}>
          <summary>{t('s.bike.manual')}</summary>
          <div className="chips" role="group">
            {BIKE_TYPES.map((k) => (
              <button key={k} className={`chip ${type === k ? 'on' : ''}`} aria-pressed={type === k} onClick={() => clear({ type: k })}>{t(`bike.type.${k}`)}</button>
            ))}
          </div>
          <label className="field">
            <span className="lbl">{t('bike.brand')}</span>
            <select value={brand} onChange={(e) => clear({ brand: e.target.value })}>
              <option value="">{t('bike.choose')}</option>
              {brandsFor(type).map((b) => <option key={b}>{b}</option>)}
            </select>
          </label>
          {brand && brand !== MINE ? (
            <label className="field">
              <span className="lbl">{t('bike.model')}</span>
              <select value="" onChange={(e) => {
                const [name, y] = e.target.value.split('|')
                pick({ type, brand, model: name, year: y ? Number(y) : undefined })
              }}>
                <option value="">{t('bike.choose')}</option>
                {modelsFor(type, brand).map((m) => <option key={`${m.model}|${m.year}`} value={`${m.model}|${m.year}`}>{m.model} ({m.year})</option>)}
              </select>
            </label>
          ) : (
            <>
              <p className="muted">{t('s.bike.chart')}</p>
              <FrameDiagram active={focus} />
              <div className="two">
                {FRAME_FIELDS.map((k) => <FrameField key={k} k={k} form={form} set={set} onFocus={() => setFocus(k)} />)}
              </div>
              {typed && <SaveBike form={form} set={set} />}
            </>
          )}
        </details>
      )}
    </section>
  )
}

function FrameField({ k, form, set, onFocus }: { k: FieldKey; form: Form; set: (p: Partial<Form>) => void; onFocus: () => void }) {
  const t = useT()
  const u = useUnits()
  const st = status(k, form.v[k])
  const angle = isAngle(k)
  const change = (v: string) => set({ v: { ...form.v, [k]: v }, bike: { type: form.bike.type, brand: '', model: '', size: '' } })
  const slip = st.kind === 'range' && (k === 'stack' || k === 'reach') ? unitFix(num(form.v[k])!, FRAME_LIMITS[k]) : null
  const msg = slip !== null ? t('s.err.unit', { v: u.len(slip) }) : st.kind === 'invalid' ? t(angle ? 'err.angle' : 'err.positive')
    : st.kind === 'range' ? t('err.range', angle ? { min: st.min, max: st.max } : { min: u.num(st.min), max: u.len(st.max) }) : ''
  return (
    <label className="field">
      <span className="lbl">{t(`f.${k}` as Key)}</span>
      <span className="inp">
        {angle
          ? <input type="number" inputMode="decimal" step="any" value={form.v[k]} onFocus={onFocus} onChange={(e) => change(e.target.value)} />
          : <LenInput step="any" value={form.v[k]} onFocus={onFocus} onValue={change} />}
        <i>{angle ? '°' : u.label}</i>
      </span>
      {msg && <span className="msg">{msg}{slip !== null && <> <button type="button" className="link" onClick={() => change(String(slip))}>{t('s.err.unit.fix')}</button></>}</span>}
    </label>
  )
}

export function SaveBike({ form, set }: { form: Form; set: (p: Partial<Form>) => void }) {
  const t = useT()
  const [name, setName] = useState('')
  const [msg, setMsg] = useState<'' | 'done' | 'need'>('')

  const save = () => {
    const [stack, reach, hta, sta] = ['stack', 'reach', 'hta', 'sta'].map((k) => num(form.v[k as 'stack']))
    if (!complete(form, FRAME_FIELDS) || stack === null || reach === null || hta === null || sta === null) {
      setMsg('need')
      return
    }
    const entry: CustomBike = {
      id: `c${Date.now().toString(36)}`,
      name: name.trim() || `${t(`bike.type.${form.bike.type}`)} ${stack}/${reach}`,
      type: form.bike.type,
      stack, reach, hta, sta,
    }
    set({ customBikes: [...form.customBikes, entry] })
    setName('')
    setMsg('done')
  }

  return (
    <section className="save-bike">
      <div className="inp-row">
        <input type="text" value={name} placeholder={t('bike.save.name')} maxLength={40}
          onChange={(e) => { setName(e.target.value); setMsg('') }} />
        <button className="secondary" onClick={save}>{t('bike.save.btn')}</button>
      </div>
      {msg === 'done' && <p className="ok">{t('bike.save.done')}</p>}
      {msg === 'need' && <p className="msg-warn">{t('bike.save.need')}</p>}
    </section>
  )
}

/** Crank and seatpost on the bike now: saddle height and the rail figure are worked out for them. */
export function PartsNow({ form, set, title }: { form: Form; set: (p: Partial<Form>) => void; title?: string }) {
  const t = useT()
  const u = useUnits()
  const crank = form.crank ?? ''
  const post = form.post ?? ''
  const crankPick = CRANK_PICKS.some((c) => String(c) === crank)
  const saddle = form.saddle ?? ''
  const bar = form.cur.barReach ?? ''
  return (
    <section className="parts-now">
      {title && <h3>{title}</h3>}
      <div className="now-row">
        <span className="lbl">{t('now.crank')}</span>
        <div className="chips" role="group" aria-label={t('now.crank')}>
          {CRANK_PICKS.map((c) => (
            <button key={c} className={`chip ${crank === String(c) ? 'on' : ''}`} aria-pressed={crank === String(c)}
              onClick={() => set({ crank: crank === String(c) ? '' : String(c) })}>
              {c}
            </button>
          ))}
          <input className="chip-input" type="number" inputMode="decimal" placeholder={t('now.other')}
            aria-label={t('now.crank')} value={crankPick ? '' : crank} onChange={(e) => set({ crank: e.target.value })} />
        </div>
        {partOk('crankLength', crank) ? <small className="muted">{t('now.crank.how', { n: u.len(172.5) })}</small>
          : <p className="msg" role="alert">{t('err.range', { min: PART_LIMITS.crankLength[0], max: `${PART_LIMITS.crankLength[1]} mm` })}</p>}
      </div>
      <div className="now-row">
        <span className="lbl">{t('now.post')}</span>
        <div className="chips" role="group" aria-label={t('now.post')}>
          {POST_PICKS.map((p) => (
            <button key={p} className={`chip ${post === String(p) ? 'on' : ''}`} aria-pressed={post === String(p)}
              onClick={() => set({ post: String(p) })}>
              {p === 0 ? t('now.post.zero') : u.len(p)}
            </button>
          ))}
          <button className={`chip ${post === '' ? 'on' : ''}`} aria-pressed={post === ''} onClick={() => set({ post: '' })}>
            {t('now.post.unknown')}
          </button>
        </div>
        <small className="muted">{t('now.post.how')}</small>
      </div>
      <div className="now-row">
        <span className="lbl">{t('now.saddle')}</span>
        <div className="chips" role="group" aria-label={t('now.saddle')}>
          {(['regular', 'short', ''] as SaddleType[]).map((k) => (
            <button key={k || 'unknown'} className={`chip ${saddle === k ? 'on' : ''}`} aria-pressed={saddle === k} onClick={() => set({ saddle: k })}>
              {t(k === 'regular' ? 'now.saddle.regular' : k === 'short' ? 'now.saddle.short' : 'now.post.unknown')}
            </button>
          ))}
        </div>
        <small className="muted">{t('now.saddle.how')}</small>
      </div>
      <div className="now-row">
        <span className="lbl">{t('now.bar')}</span>
        <div className="chips" role="group" aria-label={t('now.bar')}>
          {BAR_REACH_PICKS.map((b) => (
            <button key={b} className={`chip ${bar === String(b) ? 'on' : ''}`} aria-pressed={bar === String(b)}
              onClick={() => set({ cur: { ...form.cur, barReach: bar === String(b) ? '' : String(b) } })}>
              {u.len(b)}
            </button>
          ))}
          <LenInput className="chip-input" placeholder={t('now.other')} aria-label={`${t('now.bar')}, ${u.label}`}
            value={BAR_REACH_PICKS.some((b) => String(b) === bar) ? '' : bar} onValue={(v) => set({ cur: { ...form.cur, barReach: v } })} />
        </div>
        {partOk('barReach', bar) ? <small className="muted">{t('now.bar.how', { n: u.len(80) })}</small>
          : <p className="msg" role="alert">{t('err.range', { min: u.num(PART_LIMITS.barReach[0]), max: u.len(PART_LIMITS.barReach[1]) })}</p>}
      </div>
    </section>
  )
}
