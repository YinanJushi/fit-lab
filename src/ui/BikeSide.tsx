// The side picture of the bike, with measuring marks drawn on it: where to put the tape while
// typing a number, and the lettered drawing of the report. Coordinates are the picture's own.
import side from '../assets/bike-side.webp'

const AT = { bb: [791, 842], seat: [589, 160], nose: [702, 160], stem: [1208, 236], bar: [1256, 218], spacer: [1166, 268] }

export type Mark = 'saddleHeight' | 'saddleSetback' | 'stemLength' | 'stemAngle' | 'spacers' | 'barStack' | 'barReach' | 'saddleBack'

const { bb, seat, nose, bar } = AT
/** `ext` = thin lines from the part to the mark. `near`: the picture moves in on the stem. */
const BACK = { d: `M${nose[0]} 90H${bb[0]}M${nose[0]} 64v52M${bb[0]} 64v52`, ext: `M${nose[0]} 116V${nose[1] - 6}M${bb[0]} 116V${bb[1]}` }
// eslint-disable-next-line react-refresh/only-export-components
export const MARKS: Record<Mark, { d: string; ext?: string; near?: boolean }> = {
  saddleHeight: { d: `M${bb}L${seat}M${bb[0] - 36} ${bb[1]}h72M${seat[0] - 60} ${seat[1]}h120` },
  saddleSetback: BACK, saddleBack: BACK,
  stemLength: { d: 'M1139 190L1235 158M1133 173l12 34M1229 141l12 34', ext: `M1147 212L1158 244M1243 180L${bar[0] - 2} ${bar[1] - 6}`, near: true },
  stemAngle: { d: `M1160 250L1122 122M1160 250L${bar}M1137 172A81 81 0 0 1 1237 224`, near: true },
  spacers: { d: 'M1112 254L1121 288M1096 259l32 -9M1105 293l32 -9', near: true },
  barStack: { d: `M1400 ${bb[1]}V${bar[1]}M1366 ${bb[1]}h68M1366 ${bar[1]}h68`, ext: `M${bb}H1366M${bar}H1366` },
  barReach: { d: `M${bb[0]} 90H${bar[0]}M${bb[0]} 64v52M${bar[0]} 64v52`, ext: `M${bb[0]} 116V${bb[1]}M${bar[0]} 116V${bar[1] - 14}` },
}

/** The bike, with the measurement being typed marked on it. */
export function BikeMeasure({ active }: { active: Mark | null }) {
  const m = active ? MARKS[active] : null
  const [x, y, k] = m?.near ? [1195, 250, 2.5] : [900, 552, 1]
  return (
    <svg className="bike-measure" viewBox="50 10 1700 1098" aria-hidden="true">
      <g className="cam" style={{ transform: `translate(${900 - x * k}px, ${552 - y * k}px) scale(${k})` }}>
        <image href={side} width="1800" height="1116" />
        {m && (
          <g key={active}>
            {m.ext && <path className="ext" d={m.ext} />}
            <path className="halo" d={m.d} />
            <path className="on" d={m.d} />
          </g>
        )}
      </g>
    </svg>
  )
}

/** The bike with the measurements lettered on it; the tables use the same letters. */
export function Drawing({ a, b, c, d = null, e = null, label }: { a: string; b: string | null; c: string | null; d?: string | null; e?: string | null; label: string }) {
  const tag = (id: string, v: string, x: number, y: number, anchor: 'start' | 'middle' | 'end') => (
    <text x={x} y={y} textAnchor={anchor}><tspan className="id">{id}</tspan> {v}</text>
  )
  const { stem, spacer } = AT
  const dims = (
    <>
      <path d={`M${bb}L${seat}M${bb[0] - 34} ${bb[1]}h68M${seat[0] - 60} ${seat[1]}h120`} />
      {d && <path d={`M${nose[0]} 72H${bar[0]}M${nose[0]} 50v44M${bar[0]} 50v44`} />}
      {e && <path d={`M1500 ${nose[1]}V${bar[1]}M1478 ${nose[1]}h44M1478 ${bar[1]}h44`} />}
      {b && <path d={`M1096 200L${stem}`} />}
      {c && <path d={`M1096 ${spacer[1] + 12}L${spacer}`} />}
    </>
  )
  return (
    <svg className="drawing" viewBox="50 10 1700 1098" role="img" aria-label={label}>
      <image href={side} width="1800" height="1116" />
      <g className="ext">
        {d && <path d={`M${nose[0]} 100V${nose[1] - 6}M${bar[0]} 100V${bar[1] - 20}`} />}
        {e && <path d={`M${nose[0] + 12} ${nose[1]}H1470M${bar[0] + 20} ${bar[1]}H1470`} />}
      </g>
      <g className="halo">{dims}</g>
      <g className="dims">{dims}</g>
      {tag('A', a, 590, 350, 'end')}
      {d && tag('D', d, (nose[0] + bar[0]) / 2, 90, 'middle')}
      {e && tag('E', e, 1530, 214, 'start')}
      {b && tag('B', b, 1084, 224, 'end')}
      {c && tag('C', c, 1084, 300, 'end')}
    </svg>
  )
}
