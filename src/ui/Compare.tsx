// Two bikes, one drawing: both frames overlaid at the bottom bracket, the rider's target hand
// position, and how each frame gets the hands there (stem, spacers). Pointing at a table row
// highlights that dimension on the drawing.
import { useMemo, useState } from 'react'
import { BIKE_TYPES, BIKES, searchBikes, useBikes, type Bike, type BikeType } from '../data/bikes'
import { computeFit } from '../engine/fit'
import { evaluateSizes, type RiderInput, type SizeRow } from '../engine/sizes'
import type { FrameGeometry, Point } from '../engine/types'
import { useT, type Key } from '../i18n'
import { VERDICT_KEY } from './Extras'
import { useUnits } from './units'

const rad = (d: number) => (d * Math.PI) / 180
type Dim = 'stack' | 'reach' | 'ratio' | 'hta' | 'sta' | 'stem' | 'spacers'

interface Side {
  name: string
  size: string
  frame: FrameGeometry
}

/** Frame outline from the four numbers we have. Tube joints are drawing approximations. */
function outline(f: FrameGeometry) {
  const sta = rad(f.sta)
  const hta = rad(f.hta)
  const headTop = { x: f.reach, y: f.stack }
  const headBot = { x: headTop.x + 140 * Math.cos(hta), y: headTop.y - 140 * Math.sin(hta) }
  const seatLen = (f.stack - 40) / Math.sin(sta)
  const seatTop = { x: -seatLen * Math.cos(sta), y: seatLen * Math.sin(sta) }
  const hubF = {
    x: headBot.x + 370 * Math.cos(hta) + 45 * Math.sin(hta),
    y: headBot.y - 370 * Math.sin(hta) + 45 * Math.cos(hta),
  }
  return { headTop, headBot, seatTop, hubF }
}

function Side({ s, cls, hl, fit }: { s: Side; cls: string; hl: Dim | null; fit: ReturnType<typeof computeFit> }) {
  const o = outline(s.frame)
  const p = (a: Point) => `${a.x},${-a.y}`
  const hubR = { x: -410, y: 70 }
  const g = fit.geometry
  return (
    <g className={`cmp-bike ${cls}`}>
      <circle className="cmp-wheel" cx={o.hubF.x} cy={-o.hubF.y} r={340} />
      <polyline className="cmp-frame" points={[hubR, { x: 0, y: 0 }, o.headBot, o.hubF].map(p).join(' ')} />
      <polyline className="cmp-frame" points={[{ x: 0, y: 0 }, o.seatTop, o.headTop, o.headBot].map(p).join(' ')} />
      <line className="cmp-frame thin" x1={hubR.x} y1={-hubR.y} x2={o.seatTop.x} y2={-o.seatTop.y} />
      {/* how this frame reaches the hands: spacers + stem */}
      <polyline className="cmp-stem" points={[o.headTop, g.stemClamp, g.hands].map(p).join(' ')} />
      <circle className="cmp-hands" cx={g.hands.x} cy={-g.hands.y} r={18} />
      {hl === 'stack' && <line className="cmp-dim" x1={o.headTop.x} y1={0} x2={o.headTop.x} y2={-o.headTop.y} />}
      {hl === 'reach' && <line className="cmp-dim" x1={0} y1={-o.headTop.y} x2={o.headTop.x} y2={-o.headTop.y} />}
      {hl === 'ratio' && <line className="cmp-dim" x1={0} y1={0} x2={o.headTop.x} y2={-o.headTop.y} />}
      {hl === 'hta' && <line className="cmp-dim" x1={o.headTop.x - 200 * Math.cos(rad(s.frame.hta))} y1={-(o.headTop.y + 200 * Math.sin(rad(s.frame.hta)))} x2={o.hubF.x} y2={-o.hubF.y} />}
      {hl === 'sta' && <line className="cmp-dim" x1={0} y1={0} x2={o.seatTop.x * 1.25} y2={-o.seatTop.y * 1.25} />}
      {(hl === 'stem' || hl === 'spacers') && <polyline className="cmp-dim" points={[o.headTop, g.stemClamp, g.hands].map(p).join(' ')} />}
    </g>
  )
}

export function Compare({ rider, current, kind }: { rider: RiderInput; current: Side; kind: BikeType }) {
  const t = useT()
  const u = useUnits()
  useBikes()
  const [type, setType] = useState<BikeType>(kind)
  const [q, setQ] = useState('')
  const [bike, setBike] = useState<Bike | null>(null)
  const [size, setSize] = useState('')
  const [hl, setHl] = useState<Dim | null>(null)
  const results = q.trim().length >= 2 ? searchBikes(type, q, 8) : []

  const rowsB: SizeRow[] = useMemo(() => (bike ? evaluateSizes(bike.sizes, rider) : []), [bike, rider])
  const pick = (b: Bike) => {
    setBike(b)
    setQ('')
    const rows = evaluateSizes(b.sizes, rider)
    setSize((rows.find((r) => r.verdict === 'best') ?? rows[Math.floor(rows.length / 2)]).label)
  }
  const sizeB = bike?.sizes.find((s) => s.label === size)
  const B: Side | null = bike && sizeB ? { name: `${bike.brand} ${bike.model}`, size: sizeB.label, frame: sizeB } : null

  const fitA = useMemo(() => computeFit({ ...rider, frame: current.frame }), [rider, current.frame])
  const fitB = useMemo(() => (B ? computeFit({ ...rider, frame: B.frame }) : null), [rider, B?.frame]) // eslint-disable-line react-hooks/exhaustive-deps
  const verdictA = useMemo(() => evaluateSizes([{ ...current.frame, label: current.size }], rider)[0], [current, rider])
  const verdictB = rowsB.find((r) => r.label === size)

  const rows: { k: Dim; label: Key; a: number; b?: number; kind: 'len' | 'deg' | 'ratio' }[] = [
    { k: 'stack', label: 'sizes.col.stack', a: current.frame.stack, b: B?.frame.stack, kind: 'len' },
    { k: 'reach', label: 'sizes.col.reach', a: current.frame.reach, b: B?.frame.reach, kind: 'len' },
    { k: 'ratio', label: 'cmp2.ratio', a: current.frame.stack / current.frame.reach, b: B ? B.frame.stack / B.frame.reach : undefined, kind: 'ratio' },
    { k: 'hta', label: 'f.hta', a: current.frame.hta, b: B?.frame.hta, kind: 'deg' },
    { k: 'sta', label: 'f.sta', a: current.frame.sta, b: B?.frame.sta, kind: 'deg' },
    { k: 'stem', label: 'r.stem', a: fitA.stemLength, b: fitB?.stemLength, kind: 'len' },
    { k: 'spacers', label: 'r.spacers', a: fitA.spacers, b: fitB?.spacers, kind: 'len' },
  ]
  const show = (v: number, k: 'len' | 'deg' | 'ratio') => (k === 'len' ? u.len(v) : k === 'deg' ? `${Math.round(v * 10) / 10}°` : (Math.round(v * 100) / 100).toFixed(2))
  // difference of the values as shown, so the column always agrees with the two cells
  const shown = (v: number, k: 'len' | 'deg' | 'ratio') => (k === 'ratio' ? Math.round(v * 100) / 100 : k === 'deg' ? Math.round(v * 10) / 10 : u.units === 'in' ? v : Math.round(v))
  const delta = (a: number, b: number, k: 'len' | 'deg' | 'ratio') => {
    const d = shown(b, k) - shown(a, k)
    if (Math.abs(d) < (k === 'ratio' ? 0.005 : 0.5)) return '='
    const sign = d > 0 ? '+' : '−'
    return k === 'len' ? `${sign}${u.len(Math.abs(d))}` : k === 'deg' ? `${sign}${Math.round(Math.abs(d) * 10) / 10}°` : `${sign}${Math.abs(d).toFixed(2)}`
  }
  const target = fitA.geometry.targetHands

  return (
    <section className="group compare2">
      <h3>{t('cmp2.title')}</h3>
      <p className="calib-note" role="note">{t('sizes.calib')}</p>
      <p className="muted small">{t('cmp2.sub')}</p>

      <div className="cmp-pick">
        <div className="chips" role="group">
          {BIKE_TYPES.map((k) => (
            <button key={k} className={`chip ${type === k ? 'on' : ''}`} aria-pressed={type === k} onClick={() => setType(k)}>
              {t(`bike.type.${k}` as Key)}
            </button>
          ))}
        </div>
        <label className="search">
          <span className="sr-only">{t('cmp2.search')}</span>
          <input type="search" value={q} placeholder={t('cmp2.search')} onChange={(e) => setQ(e.target.value)} />
        </label>
        {results.length > 0 && (
          <ul className="found compact">
            {results.map((b) => (
              <li key={`${b.brand}${b.model}${b.year}`}>
                <button className="link-btn" onClick={() => pick(b)}>
                  {b.brand} {b.model} <small>{b.year}</small>
                </button>
              </li>
            ))}
          </ul>
        )}
        {q.trim().length >= 2 && results.length === 0 && <p className="muted small">{t('cmp2.none')}</p>}
      </div>

      {B && fitB ? (
        <>
          <figure className="cmp-figure">
            <svg viewBox="-800 -860 1700 1180" role="img" aria-label={t('cmp2.drawing', { a: current.name, b: B.name })}>
              <circle className="cmp-wheel rear" cx={-410} cy={-70} r={340} />
              <line className="cmp-floor" x1={-780} y1={270} x2={880} y2={270} />
              <Side s={current} cls="a" hl={hl} fit={fitA} />
              <Side s={B} cls="b" hl={hl} fit={fitB} />
              <g className="cmp-target">
                <circle cx={target.x} cy={-target.y} r={30} />
                <line x1={target.x - 46} y1={-target.y} x2={target.x + 46} y2={-target.y} />
                <line x1={target.x} y1={-target.y - 46} x2={target.x} y2={-target.y + 46} />
              </g>
            </svg>
            <figcaption>
              <span className="lg-a">{current.name} <small>{current.size}</small></span>
              <span className="lg-b">{B.name} <small>{B.size}</small></span>
              <span className="lg-t">{t('diagram.legend.target')}</span>
            </figcaption>
          </figure>

          <table className="cmp-table">
            <thead>
              <tr>
                <th />
                <th className="col-a">{current.size || t('cmp2.yours')}</th>
                <th className="col-b">
                  <select value={size} onChange={(e) => setSize(e.target.value)} aria-label={t('cmp2.size')}>
                    {bike!.sizes.map((s) => <option key={s.label} value={s.label}>{s.label}</option>)}
                  </select>
                </th>
                <th>{t('cmp2.diff')}</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr
                  key={r.k} className={hl === r.k ? 'hl' : ''} tabIndex={0}
                  onMouseEnter={() => setHl(r.k)} onMouseLeave={() => setHl(null)}
                  onFocus={() => setHl(r.k)} onBlur={() => setHl(null)}
                >
                  <th scope="row">{t(r.label)}</th>
                  <td>{show(r.a, r.kind)}</td>
                  <td>{r.b !== undefined ? show(r.b, r.kind) : '—'}</td>
                  <td className="d">{r.b !== undefined ? delta(r.a, r.b, r.kind) : ''}</td>
                </tr>
              ))}
              <tr>
                <th scope="row">{t('cmp2.verdict')}</th>
                <td><span className={`pill ${verdictA.verdict === 'best' ? 'good' : verdictA.verdict}`}>{t(VERDICT_KEY[verdictA.verdict === 'best' ? 'good' : verdictA.verdict])}</span></td>
                <td>{verdictB && <span className={`pill ${verdictB.verdict}`}>{t(VERDICT_KEY[verdictB.verdict])}</span>}</td>
                <td />
              </tr>
            </tbody>
          </table>
          <p className="muted small">{t('cmp2.note')}</p>
        </>
      ) : (
        <p className="muted small">{t('cmp2.empty', { n: BIKES.length })}</p>
      )}
    </section>
  )
}
