import { handPosition, stemClampPoint } from '../engine/cockpit'
import { saddlePoint } from '../engine/saddle'
import { kneeFor, legOf } from '../engine/body'
import { PROFILES } from '../engine/profiles'
import type { FitInput, FitResult, Goal, Point } from '../engine/types'
import { useUnits } from './units'
import { useT, type Key } from '../i18n'
import type { FieldKey } from './form'

const rad = (d: number) => (d * Math.PI) / 180

/** Front view of a rider with the measured segment highlighted. */
export function BodyDiagram({ active }: { active?: FieldKey }) {
  const on = (k: FieldKey) => (active === k ? 'seg on' : 'seg')
  return (
    <svg className="diagram body-diagram" viewBox="0 0 170 260" role="img" aria-hidden="true">
      <line className="floor" x1="10" y1="245" x2="160" y2="245" />
      <circle className="seg" cx="80" cy="28" r="14" />
      <line className="seg" x1="80" y1="42" x2="80" y2="62" />
      <line className={on('shoulderWidth')} x1="46" y1="62" x2="114" y2="62" />
      <line className={on('torso')} x1="46" y1="62" x2="56" y2="128" />
      <line className="seg" x1="114" y1="62" x2="104" y2="128" />
      <line className="seg" x1="56" y1="128" x2="104" y2="128" />
      <line className={on('arm')} x1="114" y1="62" x2="132" y2="150" />
      <circle className={on('arm')} cx="133" cy="154" r="5" />
      <line className="seg" x1="46" y1="62" x2="30" y2="146" />
      <line className="seg" x1="56" y1="128" x2="58" y2="245" />
      <line className="seg" x1="104" y1="128" x2="102" y2="245" />
      {active === 'height' && <Dim x1={152} y1={245} x2={152} y2={14} />}
      {active === 'inseam' && <Dim x1={80} y1={138} x2={80} y2={245} />}
      {active === 'inseam' && <line className="seg on" x1="56" y1="138" x2="104" y2="138" />}
      {(active === 'torso' || active === 'shoulderWidth' || active === 'arm') && (
        <>
          <circle className="pt" cx={active === 'torso' ? 56 : 46} cy={active === 'torso' ? 128 : 62} r="4" />
          <circle className="pt" cx={active === 'torso' ? 46 : active === 'arm' ? 114 : 114} cy={62} r="4" />
        </>
      )}
    </svg>
  )
}

function Dim({ x1, y1, x2, y2 }: { x1: number; y1: number; x2: number; y2: number }) {
  const horiz = y1 === y2
  return (
    <g className="dim">
      <line x1={x1} y1={y1} x2={x2} y2={y2} />
      {horiz ? (
        <>
          <line x1={x1} y1={y1 - 5} x2={x1} y2={y1 + 5} />
          <line x1={x2} y1={y2 - 5} x2={x2} y2={y2 + 5} />
        </>
      ) : (
        <>
          <line x1={x1 - 5} y1={y1} x2={x1 + 5} y2={y1} />
          <line x1={x2 - 5} y1={y2} x2={x2 + 5} y2={y2} />
        </>
      )}
    </g>
  )
}

/** Frame side view with the geometry numbers highlighted. */
export function FrameDiagram({ active }: { active?: FieldKey }) {
  const k = 0.27
  const bb = { x: 110, y: 165 }
  const head = { x: bb.x + 385 * k, y: bb.y - 560 * k }
  const seatTop = { x: bb.x - 520 * k * Math.cos(rad(73.5)), y: bb.y - 520 * k * Math.sin(rad(73.5)) }
  const headBot = { x: head.x + 150 * k * Math.cos(rad(73)), y: head.y + 150 * k * Math.sin(rad(73)) }
  const hub = { x: headBot.x + 20, y: bb.y - 10 }
  const rear = { x: bb.x - 110, y: bb.y - 10 }
  const p = (a: Point) => `${a.x},${a.y}`
  const cls = (...ks: FieldKey[]) => (active && ks.includes(active) ? 'seg on' : 'seg')
  return (
    <svg className="diagram frame-diagram" viewBox="0 0 250 185" role="img" aria-hidden="true">
      <line className="floor" x1="6" y1="175" x2="244" y2="175" />
      <polyline className="seg" fill="none" points={[rear, bb, headBot, hub].map(p).join(' ')} />
      <polyline className="seg" fill="none" points={[bb, seatTop, head, headBot].map(p).join(' ')} />
      <line className="seg" x1={rear.x} y1={rear.y} x2={seatTop.x} y2={seatTop.y} />
      <line className={cls('hta')} x1={head.x} y1={head.y} x2={headBot.x} y2={headBot.y} />
      <line className={cls('sta')} x1={bb.x} y1={bb.y} x2={seatTop.x} y2={seatTop.y} />
      <circle className="pt" cx={bb.x} cy={bb.y} r="3.5" />
      <circle className="pt" cx={head.x} cy={head.y} r="3.5" />
      {(active === 'stack' || active === 'reach') && (
        <g className="dim">
          {active === 'stack' && <line x1={head.x} y1={head.y} x2={head.x} y2={bb.y} />}
          {active === 'reach' && <line x1={bb.x} y1={bb.y + 8} x2={head.x} y2={bb.y + 8} />}
          {active === 'reach' && <line x1={head.x} y1={head.y} x2={head.x} y2={bb.y + 8} strokeDasharray="3 3" />}
        </g>
      )}
    </svg>
  )
}

const SIDE = { minX: -790, w: 1730, minY: -1260, h: 1560 }
/** Bottom edge of the side view (y down), fixed: the floor sits at 270. */
const SIDE_BOTTOM = SIDE.minY + SIDE.h

/** Side view of bike + rider; overlays the user's current setup when given. */
export function ResultDiagram({
  input,
  result,
  compact = false,
  thumb = false,
  pedalDeg = -70,
  stemShown = true,
}: {
  input: FitInput
  result: FitResult
  /** false when the result page withholds the cockpit figures */
  stemShown?: boolean
  /** hero use: no legend, line-draw animation */
  compact?: boolean
  /** small static illustration (photo-check slots): no legend, dimensions or animation */
  thumb?: boolean
  /** crank angle to draw, degrees (0 = forward, -90 = bottom) */
  pedalDeg?: number
}) {
  const t = useT()
  const { frame, current } = input
  const g = result.geometry
  const s = (a: Point) => `${a.x},${-a.y}`
  const line = (pts: Point[]) => pts.map(s).join(' ')

  const sta = rad(frame.sta)
  const hta = rad(frame.hta)
  const onFrame = { x: -result.saddleHeight * Math.cos(sta), y: result.saddleHeight * Math.sin(sta) }
  const headBot = { x: g.headTop.x + 150 * Math.cos(hta), y: g.headTop.y - 150 * Math.sin(hta) }
  const hubF = {
    x: headBot.x + 370 * Math.cos(hta) + 45 * Math.sin(hta),
    y: headBot.y - 370 * Math.sin(hta) + 45 * Math.cos(hta),
  }
  const hubR = { x: -415, y: 70 }
  const seatTop = { x: -560 * Math.cos(sta), y: 560 * Math.sin(sta) }
  const head = { x: g.shoulder.x + 55, y: g.shoulder.y + 105 }
  // tall riders and upright positions put the head above the usual frame: grow the view upwards
  const minY = Math.min(SIDE.minY, -(head.y + 55 + 40))
  // pedal a little past the bottom of the stroke, so the knee shows its bend
  const crank = current?.crankLength ?? 172.5
  const pedal = { x: crank * Math.cos(rad(pedalDeg)), y: crank * Math.sin(rad(pedalDeg)) }
  const knee = kneeFor(g.hip, pedal, legOf(input.body))

  const ghostStem =
    current?.stemLength !== undefined && current.stemAngle !== undefined && current.spacers !== undefined
      ? {
          stemLength: current.stemLength,
          stemAngle: current.stemAngle,
          spacers: current.spacers,
        }
      : null
  const ghostClamp = ghostStem ? stemClampPoint(frame, ghostStem) : null
  const ghostHands = ghostStem ? handPosition(frame, ghostStem, current?.barReach) : null
  const ghostSaddle = current?.saddleHeight !== undefined ? saddlePoint(current.saddleHeight, frame.sta) : null

  return (
    <figure className={`result-diagram ${compact ? 'compact' : ''} ${thumb ? 'thumb' : ''}`}>
      <svg
        viewBox={`${SIDE.minX} ${minY} ${SIDE.w} ${SIDE_BOTTOM - minY}`}
        role="img"
        aria-label={t('diagram.title')}
      >
        <line className="floor" x1={-790} y1={270} x2={940} y2={270} />
        <circle className="wheel" cx={hubR.x} cy={-hubR.y} r={340} />
        <circle className="wheel" cx={hubF.x} cy={-hubF.y} r={340} />
        <g className="bike">
          <polyline pathLength={1} points={line([hubR, { x: 0, y: 0 }, headBot, hubF])} />
          <polyline pathLength={1} points={line([{ x: 0, y: 0 }, seatTop, g.headTop, headBot])} />
          <line x1={hubR.x} y1={-hubR.y} x2={seatTop.x} y2={-seatTop.y} />
          <line x1={0} y1={0} x2={onFrame.x} y2={-onFrame.y} />
          <polyline points={line([g.headTop, g.stemClamp])} className="stem" />
        </g>
        {ghostSaddle && (
          <line className="ghost" x1={ghostSaddle.x - 100} y1={-ghostSaddle.y} x2={ghostSaddle.x + 80} y2={-ghostSaddle.y} />
        )}
        {ghostClamp && ghostHands && (
          <>
            <polyline className="ghost" points={line([g.headTop, ghostClamp, ghostHands])} fill="none" />
            <circle className="ghost-dot" cx={ghostHands.x} cy={-ghostHands.y} r={20} />
          </>
        )}
        <line className="saddle" x1={g.saddle.x - 100} y1={-g.saddle.y} x2={g.saddle.x + 80} y2={-g.saddle.y} />
        <g className="rider">
          <polyline pathLength={1} points={line([pedal, knee, g.hip, g.shoulder, g.hands])} />
          <circle cx={head.x} cy={-head.y} r={55} />
        </g>
        <circle className="target" cx={g.targetHands.x} cy={-g.targetHands.y} r={26} />
        <circle className="hands" cx={g.hands.x} cy={-g.hands.y} r={20} />
        {!compact && !thumb && <Dimensions result={result} stemShown={stemShown} />}
        {thumb && <line className="crank" x1={0} y1={0} x2={pedal.x} y2={-pedal.y} />}
      </svg>
      {!compact && !thumb && (
      <figcaption>
        <span className="lg lg-rec">{t('diagram.legend.rec')}</span>
        {ghostStem || ghostSaddle ? <span className="lg lg-cur">{t('diagram.legend.cur')}</span> : null}
        <span className="lg lg-target">{t('diagram.legend.target')}</span>
      </figcaption>
      )}
    </figure>
  )
}

/** Tiny rider-on-bike drawing whose posture comes from the profile's real torso and shoulder angles. */
export function PostureIcon({ goal }: { goal: Goal }) {
  const p = PROFILES[goal]
  const torso = (p.torsoAngle[0] + p.torsoAngle[1]) / 2
  const a = rad(torso)
  const arm = rad(torso + p.shoulderAngle - 180)
  const hip = { x: 34, y: 40 }
  const shoulder = { x: hip.x + 34 * Math.cos(a), y: hip.y - 34 * Math.sin(a) }
  const hand = { x: shoulder.x + 33 * Math.cos(arm), y: shoulder.y - 33 * Math.sin(arm) }
  const bb = { x: 40, y: 62 }
  return (
    <svg className="posture" viewBox="0 0 130 80" aria-hidden="true">
      <circle className="pw" cx="18" cy="64" r="13" />
      <circle className="pw" cx="108" cy="64" r="13" />
      <polyline className="pf" points={`18,64 ${bb.x},${bb.y} 88,36 32,34 ${bb.x},${bb.y}`} />
      <polyline className="pf" points="88,36 108,64" />
      <polyline className="pr" points={`${bb.x},${bb.y + 8} ${hip.x},${hip.y} ${shoulder.x},${shoulder.y} ${hand.x},${hand.y}`} />
      <circle className="ph" cx={shoulder.x + 8} cy={shoulder.y - 8} r="6" />
    </svg>
  )
}

/** Red dimension lines, as on a fitter's drawing: saddle height along the seat tube, and the stem. */
function Dimensions({ result, stemShown }: { result: FitResult; stemShown: boolean }) {
  const t = useT()
  const u = useUnits()
  const g = result.geometry
  const len = Math.hypot(g.saddle.x, g.saddle.y)
  const ux = g.saddle.x / len
  const uy = g.saddle.y / len
  // offset to the rear of the seat tube
  const nx = -uy
  const ny = ux
  const off = 120
  const a = { x: nx * off, y: ny * off }
  const b = { x: g.saddle.x + nx * off, y: g.saddle.y + ny * off }
  const mid = { x: (a.x + b.x) / 2 + nx * 30, y: (a.y + b.y) / 2 + ny * 30 }
  const arrow = (tip: { x: number; y: number }, dx: number, dy: number) => {
    const w = 18
    const l = 44
    const base = { x: tip.x - dx * l, y: tip.y - dy * l }
    return `${tip.x},${-tip.y} ${base.x - dy * w},${-(base.y + dx * w)} ${base.x + dy * w},${-(base.y - dx * w)}`
  }
  const stemMid = { x: (g.headTop.x + g.stemClamp.x) / 2, y: Math.max(g.headTop.y, g.stemClamp.y) + 70 }
  return (
    <g aria-hidden="true">
      <line className="dimext" x1={0} y1={0} x2={a.x} y2={-a.y} />
      <line className="dimext" x1={g.saddle.x} y1={-g.saddle.y} x2={b.x} y2={-b.y} />
      <line className="dimline" x1={a.x} y1={-a.y} x2={b.x} y2={-b.y} />
      <polygon className="arrow" points={arrow(a, -ux, -uy)} />
      <polygon className="arrow" points={arrow(b, ux, uy)} />
      <text className="dimtext" x={mid.x} y={-mid.y} textAnchor="end">{u.len(result.saddleHeight)}</text>
      <text className="dimsub" x={mid.x} y={-mid.y + 40} textAnchor="end">{t('r.saddleHeight')}</text>
      {result.reachable && stemShown && <text className="dimtext" x={stemMid.x} y={-stemMid.y} textAnchor="middle">{u.len(result.stemLength)}</text>}
    </g>
  )
}

/** Numbered parts and lettered measurements on a side view, so the result words have a place. */
const PARTS: { n: number; key: Key; x: number; y: number; to: [number, number]; adjust: boolean }[] = [
  { n: 1, key: 'parts.saddle', x: 160, y: 91, to: [182, 105], adjust: true },
  { n: 2, key: 'parts.post', x: 178, y: 141, to: [202, 138], adjust: true },
  { n: 3, key: 'parts.seattube', x: 205, y: 250, to: [234, 250], adjust: false },
  { n: 4, key: 'parts.toptube', x: 300, y: 182, to: [300, 164], adjust: false },
  { n: 5, key: 'parts.headtube', x: 418, y: 164, to: [392, 176], adjust: false },
  { n: 6, key: 'parts.downtube', x: 324, y: 300, to: [318, 272], adjust: false },
  { n: 7, key: 'parts.fork', x: 470, y: 250, to: [425, 250], adjust: false },
  { n: 8, key: 'parts.spacers', x: 350, y: 130, to: [377, 145], adjust: true },
  { n: 9, key: 'parts.stem', x: 396, y: 108, to: [395, 134], adjust: true },
  { n: 10, key: 'parts.bar', x: 470, y: 162, to: [444, 156], adjust: true },
  { n: 11, key: 'parts.hoods', x: 452, y: 111, to: [436, 129], adjust: true },
  { n: 12, key: 'parts.crank', x: 312, y: 350, to: [276, 358], adjust: true },
  { n: 13, key: 'parts.pedal', x: 318, y: 400, to: [296, 384], adjust: true },
  { n: 14, key: 'parts.bb', x: 228, y: 360, to: [254, 336], adjust: false },
  { n: 15, key: 'parts.stays', x: 178, y: 345, to: [185, 318], adjust: false },
]
type Letter = 'A' | 'B' | 'C' | 'D' | 'E'
const MEASURES: { l: Letter; x: number; y: number; line: [number, number, number, number] }[] = [
  { l: 'A', x: 258, y: 213, line: [273, 326, 208, 106] },
  { l: 'B', x: 370, y: 261, line: [383, 330, 383, 151] },
  { l: 'C', x: 320, y: 137, line: [260, 151, 383, 151] },
  { l: 'D', x: 228, y: 85, line: [195, 96, 260, 96] },
  { l: 'E', x: 519, y: 122, line: [500, 110, 500, 134] },
]
/** A numbered part ('1'…'15') or a lettered measurement ('A'…'E'). */
export type PartId = string

/** The side view alone; `active` lights one part or measurement and fades the rest. */
export function PartsSvg({ active, label }: { active?: PartId; label: string }) {
  const on = (id: string) => active === id
  const dim = active ? 0.35 : 1
  return (
    <svg className="parts-svg" viewBox="20 70 560 345" role="img" aria-label={label}>
      <g fill="none" stroke="var(--ghost)">
        <circle cx="129" cy="308" r="107" strokeWidth="3" /><circle cx="449" cy="308" r="107" strokeWidth="3" />
        <circle cx="129" cy="308" r="96" strokeWidth="1" /><circle cx="449" cy="308" r="96" strokeWidth="1" />
        <circle cx="260" cy="330" r="28" strokeWidth="1.5" />
      </g>
      <g fill="none" stroke="var(--muted)" strokeWidth="5" strokeLinecap="round" opacity={active ? 0.6 : 1}>
        <line x1="260" y1="330" x2="212" y2="167" /><line x1="212" y1="167" x2="383" y2="158" />
        <line x1="260" y1="330" x2="397" y2="197" /><line x1="383" y1="151" x2="397" y2="197" />
        <line x1="210" y1="176" x2="129" y2="308" /><line x1="260" y1="330" x2="129" y2="308" />
        <path d="M397 197 Q 418 250 449 308" strokeWidth="4" />
      </g>
      <g fill="none" stroke="var(--accent)" strokeLinecap="round" opacity={active ? 0.75 : 1}>
        <line x1="212" y1="167" x2="197" y2="114" strokeWidth={on('2') ? 7 : 4} />
        <path d="M170 108 Q 200 104 226 109" strokeWidth={on('1') ? 9 : 6} />
        <line x1="383" y1="151" x2="380" y2="141" strokeWidth={on('8') ? 12 : 9} />
        <line x1="380" y1="138" x2="408" y2="134" strokeWidth={on('9') ? 8 : 5} />
        <path d="M408 134 L 432 131 Q 444 131 443 146 Q 442 168 426 172" strokeWidth={on('10') || on('11') ? 7 : 4} />
        <line x1="260" y1="330" x2="288" y2="378" strokeWidth={on('12') ? 8 : 5} />
        <line x1="280" y1="380" x2="298" y2="380" strokeWidth={on('13') ? 9 : 6} />
      </g>
      <g fill="none" stroke="var(--ink)" strokeWidth="0.6" strokeDasharray="2 3" opacity={0.6 * dim}>
        <line x1="260" y1="330" x2="260" y2="92" /><line x1="260" y1="330" x2="390" y2="330" />
        <line x1="478" y1="110" x2="508" y2="110" /><line x1="478" y1="134" x2="508" y2="134" />
      </g>
      {MEASURES.map((m) => (
        <line key={m.l} x1={m.line[0]} y1={m.line[1]} x2={m.line[2]} y2={m.line[3]}
          stroke={on(m.l) ? 'var(--accent)' : 'var(--ink)'} strokeWidth={on(m.l) ? 2.5 : 1.2} strokeDasharray="5 4"
          opacity={!active || on(m.l) ? 1 : dim} />
      ))}
      {PARTS.map((p) => {
        const lit = on(String(p.n))
        return (
          <g key={p.n} opacity={!active || lit ? 1 : dim}>
            <line x1={p.x} y1={p.y} x2={p.to[0]} y2={p.to[1]} stroke={lit ? 'var(--accent)' : 'var(--ghost)'} strokeWidth={lit ? 1.5 : 0.8} strokeDasharray="2 2" />
            <circle cx={p.x} cy={p.y} r={lit ? 11 : 9} fill={lit ? 'var(--accent)' : 'var(--bg)'} stroke={p.adjust || lit ? 'var(--accent)' : 'var(--ghost)'} strokeWidth="1.2" />
            <text x={p.x} y={p.y} fontSize="10" fontWeight={lit ? 700 : 400} textAnchor="middle" dominantBaseline="central" fill={lit ? 'var(--bg)' : 'var(--ink)'}>{p.n}</text>
          </g>
        )
      })}
      {MEASURES.map((m) => {
        const lit = on(m.l)
        return (
          <g key={m.l} opacity={!active || lit ? 1 : dim}>
            <rect x={m.x - 9} y={m.y - 8.5} width="18" height="17" rx="4" fill={lit ? 'var(--accent)' : 'var(--ink)'} />
            <text x={m.x} y={m.y} fontSize="11" fontWeight="700" textAnchor="middle" dominantBaseline="central" fill="var(--bg)">{m.l}</text>
          </g>
        )
      })}
    </svg>
  )
}

export function PartsDiagram({ active }: { active?: PartId }) {
  const t = useT()
  return (
    <section className="group parts">
      <h3>{t('parts.title')}</h3>
      <PartsSvg active={active} label={t('parts.title')} />
      <ol className="parts-list">
        {PARTS.map((p) => (
          <li key={p.n} className={`${p.adjust ? 'adj' : ''} ${active === String(p.n) ? 'lit' : ''}`}><b>{p.n}</b> {t(p.key)}</li>
        ))}
      </ol>
      <p className="parts-legend"><span className="adj-dot" /> {t('parts.adjust')}　<span className="frame-dot" /> {t('parts.frame')}</p>
      <ul className="parts-measures">
        {MEASURES.map((m) => <li key={m.l} className={active === m.l ? 'lit' : ''}><b>{m.l}</b> {t(`parts.${m.l}` as Key)}</li>)}
      </ul>
      <p className="coords-note">{t('parts.width')}</p>
    </section>
  )
}
