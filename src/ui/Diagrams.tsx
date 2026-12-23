import type { Point } from '../engine/types'
import type { FieldKey } from './form'

const rad = (d: number) => (d * Math.PI) / 180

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
