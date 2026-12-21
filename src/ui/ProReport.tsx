import { BAR_TOP } from '../engine/constants'
import { useMemo, useState } from 'react'
import { proReport, type ProKey, type ProPoints, type ProRow } from '../engine/report'
import type { FitInput, FitResult, Point } from '../engine/types'
import { termNote, useT, type Key } from '../i18n'
import { useUnits } from './units'

/** The six most asked-for lines; the rest open on request. */
const FIRST: ProKey[] = ['saddleHeight', 'saddleSetback', 'handlebarReach', 'handlebarDrop', 'gripReach', 'gripDrop']
/** Lines that depend on the stem, angle and spacers. */
const COCKPIT: ProKey[] = ['handlebarReach', 'handlebarDrop', 'gripReach', 'gripDrop', 'bbToGrip', 'barStackReach']
/** Lines reported with a sign: minus = behind the BB or below the saddle. */
const SIGNED: ProKey[] = ['saddleSetback', 'handlebarDrop', 'gripDrop']

/**
 * The measurements of a pro fit report (Retül and similar), each with a small drawing made from
 * this fit's own points, so a fitter's report and this page can be read side by side.
 */
/** How the cockpit-dependent lines are shown: `limit` marks them reference only (a shopper whose
 *  frame is off); `hidden` withholds them (an owner at the limits, told to keep what they have). */
export type CockpitView = 'shown' | 'limit' | 'hidden'

export function ProReport({ input, result, cockpit }: { input: FitInput; result: FitResult; cockpit: CockpitView }) {
  const t = useT()
  const u = useUnits()
  const rep = useMemo(() => proReport(input, result), [input, result])
  const [all, setAll] = useState(false)
  const order = [...FIRST, ...rep.rows.map((r) => r.key).filter((k) => !FIRST.includes(k))]
  const rows = order.map((k) => rep.rows.find((r) => r.key === k)!).filter((_, i) => all || i < FIRST.length)

  const withheld = (row: ProRow) => cockpit === 'hidden' && COCKPIT.includes(row.key)
  const show = (row: ProRow): string => {
    if (withheld(row)) return t('pro.hidden')
    if (row.value === null) return '—'
    if (Array.isArray(row.value)) return t('pro.pair', { s: u.len(row.value[0]), r: u.len(row.value[1]) })
    if (row.unit === 'deg') return `${row.value}°`
    const sign = SIGNED.includes(row.key) && row.value < 0 ? '−' : ''
    return sign + u.len(Math.abs(row.value))
  }

  return (
    <section className="group pro-report">
      <h3>{t('pro.title')}</h3>
      <p className="pro-model" role="note">{t('pro.model')}</p>
      <p className="coords-note">{t('pro.sub')}</p>
      {cockpit === 'limit' && <p className="pro-limit" role="note">{t('pro.limit')}</p>}
      {cockpit === 'hidden' && <p className="pro-limit" role="note">{t('pro.withheld')}</p>}
      <ul className="pro-rows">
        {rows.map((row) => (
          <li key={row.key} className="pro-row">
            <ProIcon row={row} pts={rep.pts} />
            <div className="pro-text">
              <div className="pro-head">
                <span className="pro-name">{t(`pro.${row.key}` as Key)}<small>{termNote(t, `pro.${row.key}.en` as Key)}</small></span>
                <span className="pro-val">
                  {Array.isArray(row.value) && !withheld(row) ? (
                    <>
                      <span>{t('pro.stack', { n: u.len(row.value[0]) })}</span>
                      <span>{t('pro.reach', { n: u.len(row.value[1]) })}</span>
                    </>
                  ) : show(row)}
                </span>
              </div>
              <p className="pro-def">
                {cockpit === 'limit' && COCKPIT.includes(row.key) && <em className="pro-tag limit">{t('pro.tag.limit')}</em>}
                {row.status !== 'calc' && !withheld(row) && <em className={`pro-tag ${row.status}`}>{t(`pro.tag.${row.status}` as Key)}</em>}
                {t(`pro.${row.key}.d` as Key)}
                {row.key === 'handlebarDrop' && typeof row.value === 'number' && !withheld(row) && ' ' + t('pro.handlebarDrop.ex', { t: show(row), c: show({ ...row, value: row.value - BAR_TOP }) })}
              </p>
            </div>
          </li>
        ))}
      </ul>
      <button className="link pro-more no-print" onClick={() => setAll((a) => !a)} aria-expanded={all}>
        {all ? t('pro.less') : t('pro.more', { n: rep.rows.length })}
      </button>
      <p className="coords-note">
        {t(rep.saddleGiven ? 'pro.note.saddle.own' : 'pro.note.saddle', { n: u.len(rep.saddleLength) })}{' '}
        {t(rep.barGiven ? 'pro.note.bar.own' : 'pro.note.bar', { n: u.len(rep.barReach) })}
      </p>
    </section>
  )
}

const W = 120
const H = 80

/** A small side view drawn from the fit's points, with this line's measurement marked. */
function ProIcon({ row, pts }: { row: ProRow; pts: ProPoints }) {
  if (row.key === 'gripWidth') return <FrontIcon />
  const all = [pts.bb, pts.tail, pts.nose, pts.hands, pts.headTop, pts.bar]
  // room in pixels for the marks drawn above the saddle and right of the bar
  const PAD = { l: 10, r: 18, t: 16, b: 8 }
  const minX = Math.min(...all.map((p) => p.x))
  const maxX = Math.max(...all.map((p) => p.x))
  const minY = Math.min(...all.map((p) => p.y))
  const maxY = Math.max(...all.map((p) => p.y))
  const k = Math.min((W - PAD.l - PAD.r) / (maxX - minX), (H - PAD.t - PAD.b) / (maxY - minY))
  const ox = PAD.l + (W - PAD.l - PAD.r - (maxX - minX) * k) / 2
  const oy = PAD.t + (H - PAD.t - PAD.b - (maxY - minY) * k) / 2
  const P = (p: Point) => ({ x: ox + (p.x - minX) * k, y: oy + (maxY - p.y) * k })
  const bb = P(pts.bb), sad = P(pts.saddle), nose = P(pts.nose), tail = P(pts.tail)
  const bar = P(pts.bar), hands = P(pts.hands), head = P(pts.headTop)
  const wheelR = 335 * k
  const dim = 'var(--accent)'
  return (
    <svg className="pro-icon" viewBox={`0 0 ${W} ${H}`} aria-hidden="true">
      <rect x="1" y="1" width={W - 2} height={H - 2} rx="10" fill="var(--surface)" />
      <g fill="none" stroke="var(--line)" strokeWidth="2">
        {/* axles ~70 mm above the BB, ~410 mm behind and ~590 mm ahead of it (typical road frame) */}
        <circle cx={bb.x - 410 * k} cy={bb.y - 70 * k} r={wheelR} />
        <circle cx={bb.x + 590 * k} cy={bb.y - 70 * k} r={wheelR} />
      </g>
      <g fill="none" stroke="var(--ghost)" strokeWidth="2" strokeLinecap="round">
        <line x1={bb.x} y1={bb.y} x2={sad.x} y2={sad.y} />
        <line x1={sad.x} y1={sad.y} x2={head.x} y2={head.y} />
        <line x1={bb.x} y1={bb.y} x2={head.x} y2={head.y} />
        <line x1={head.x} y1={head.y} x2={bar.x} y2={bar.y} />
      </g>
      <g stroke="var(--ink)" strokeWidth="3.5" strokeLinecap="round">
        <line x1={tail.x} y1={tail.y} x2={nose.x} y2={nose.y} />
        <line x1={bar.x} y1={bar.y} x2={hands.x} y2={hands.y} />
      </g>
      <circle cx={bb.x} cy={bb.y} r="2.5" fill="var(--ink)" />
      <Measure row={row} P={P} pts={pts} color={dim} />
    </svg>
  )
}

function Measure({ row, P, pts, color }: { row: ProRow; P: (p: Point) => Point; pts: ProPoints; color: string }) {
  const s = { stroke: color, strokeWidth: 1.6, fill: 'none', strokeLinecap: 'round' as const }
  const thin = { stroke: color, strokeWidth: 0.8, strokeDasharray: '2 2', fill: 'none' }
  if (row.dir === 'angle') {
    const at = P(row.key === 'effSta' ? pts.bb : row.key === 'saddleAngle' ? pts.nose : pts.hands)
    if (row.key === 'effSta') {
      const sad = P(pts.saddle)
      const a = Math.atan2(at.y - sad.y, sad.x - at.x)
      const r = 16
      return <g><line x1={at.x} y1={at.y} x2={sad.x} y2={sad.y} {...s} /><line x1={at.x} y1={at.y} x2={at.x - r - 6} y2={at.y} {...s} />
        <path d={`M ${at.x - r} ${at.y} A ${r} ${r} 0 0 1 ${at.x + r * Math.cos(Math.PI - a)} ${at.y - r * Math.sin(Math.PI - a)}`} {...s} /></g>
    }
    return <g><line x1={at.x - 14} y1={at.y} x2={at.x + 8} y2={at.y} {...thin} /><path d={`M ${at.x + 6} ${at.y - 6} A 7 7 0 0 1 ${at.x + 6} ${at.y + 6}`} {...s} /></g>
  }
  if (!row.from || !row.to) return null
  const a = P(row.from), b = P(row.to)
  if (row.dir === 'd') return <line x1={a.x} y1={a.y} x2={b.x} y2={b.y} {...s} />
  if (row.dir === 'box') {
    return <g><line x1={a.x} y1={a.y} x2={b.x} y2={a.y} {...s} /><line x1={b.x} y1={a.y} x2={b.x} y2={b.y} {...s} /></g>
  }
  if (row.dir === 'h') {
    const y = Math.min(a.y, b.y) - 9
    return <g><line x1={a.x} y1={a.y} x2={a.x} y2={y - 2} {...thin} /><line x1={b.x} y1={b.y} x2={b.x} y2={y - 2} {...thin} />
      <line x1={a.x} y1={y} x2={b.x} y2={y} {...s} /><Ticks x1={a.x} x2={b.x} y={y} color={color} /></g>
  }
  const x = Math.max(a.x, b.x) + 9
  // small drops are a few pixels at this scale; stretch the mark (not the drawing) so it reads
  const mid = (a.y + b.y) / 2
  const half = Math.max(Math.abs(b.y - a.y) / 2, 4)
  const y1 = mid - half, y2 = mid + half
  return <g><line x1={a.x} y1={a.y} x2={x + 2} y2={a.y} {...thin} /><line x1={b.x} y1={b.y} x2={x + 2} y2={b.y} {...thin} />
    <line x1={x} y1={y1} x2={x} y2={y2} {...s} />
    <g stroke={color} strokeWidth="1.6"><line x1={x - 3} y1={y1} x2={x + 3} y2={y1} /><line x1={x - 3} y1={y2} x2={x + 3} y2={y2} /></g></g>
}

function Ticks({ x1, x2, y, color }: { x1: number; x2: number; y: number; color: string }) {
  return <g stroke={color} strokeWidth="1.6"><line x1={x1} y1={y - 3} x2={x1} y2={y + 3} /><line x1={x2} y1={y - 3} x2={x2} y2={y + 3} /></g>
}

/** Bar seen from the front, for grip width. */
function FrontIcon() {
  return (
    <svg className="pro-icon" viewBox={`0 0 ${W} ${H}`} aria-hidden="true">
      <rect x="1" y="1" width={W - 2} height={H - 2} rx="10" fill="var(--surface)" />
      <line x1="60" y1="40" x2="60" y2="74" stroke="var(--ghost)" strokeWidth="3" />
      <path d="M 30 52 L 30 40 L 90 40 L 90 52" fill="none" stroke="var(--ink)" strokeWidth="3.5" strokeLinecap="round" />
      <circle cx="30" cy="38" r="4" fill="var(--ink)" /><circle cx="90" cy="38" r="4" fill="var(--ink)" />
      <g stroke="var(--accent)" strokeWidth="1.6"><line x1="30" y1="22" x2="90" y2="22" /><line x1="30" y1="18" x2="30" y2="26" /><line x1="90" y1="18" x2="90" y2="26" /></g>
    </svg>
  )
}
