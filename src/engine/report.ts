import { BAR_TOP, DEFAULT_BAR_REACH, SADDLE_LENGTHS } from './constants'
import type { FitInput, FitResult, Point } from './types'

/**
 * The measurements a pro fit report (Retül and similar) lists, read off this fit's points.
 * Same conventions as those reports: X forward and Y up from the bottom bracket centre; horizontal
 * distances from the saddle go to its nose; a minus sign means behind the BB or below the saddle.
 */
export type ProKey =
  | 'saddleHeight' | 'saddleSetback' | 'saddleAngle' | 'effSta'
  | 'handlebarReach' | 'handlebarDrop' | 'gripReach' | 'gripDrop'
  | 'barReach' | 'gripWidth' | 'bbToGrip' | 'barStackReach' | 'frameStackReach' | 'gripAngle'

export interface ProRow {
  key: ProKey
  /** mm or degrees; two values for the stack/reach pairs; null = no number (reference only) */
  value: number | [number, number] | null
  unit: 'mm' | 'deg'
  /** estimated: depends on the assumed saddle length or bar reach; reference: not calculated */
  status: 'calc' | 'estimated' | 'reference'
  /** the two points the measurement runs between, for the drawing */
  from?: Point
  to?: Point
  /** horizontal (h), vertical (v), along the line (d), or a box for stack/reach pairs */
  dir: 'h' | 'v' | 'd' | 'box' | 'angle'
}

export interface ProPoints {
  bb: Point
  saddle: Point
  nose: Point
  tail: Point
  bar: Point
  hands: Point
  headTop: Point
}

export function proReport(input: FitInput, r: FitResult): { rows: ProRow[]; pts: ProPoints; saddleLength: number; saddleGiven: boolean; barReach: number; barGiven: boolean } {
  const saddleGiven = input.current?.saddleLength !== undefined
  const saddleLength = input.current?.saddleLength ?? SADDLE_LENGTHS.regular
  const barGiven = input.current?.barReach !== undefined
  const barReach = input.current?.barReach ?? DEFAULT_BAR_REACH
  const g = r.geometry
  const saddle = g.saddle
  const nose = { x: saddle.x + saddleLength / 2, y: saddle.y }
  const tail = { x: saddle.x - saddleLength / 2, y: saddle.y }
  const bar = g.stemClamp
  const hands = g.hands
  const bb = { x: 0, y: 0 }
  const headTop = g.headTop
  const est = saddleGiven ? 'calc' : 'estimated'
  // where the hand sits on the hoods is modelled (HOOD_FORWARD / HOOD_UP), so hood lines are always estimates
  const hood = 'estimated'
  const barTop = { x: bar.x, y: bar.y + BAR_TOP }
  const rows: ProRow[] = [
    { key: 'saddleHeight', value: r.saddleHeight, unit: 'mm', status: 'calc', from: bb, to: saddle, dir: 'd' },
    { key: 'saddleSetback', value: nose.x, unit: 'mm', status: est, from: bb, to: nose, dir: 'h' },
    { key: 'effSta', value: r.effectiveSta, unit: 'deg', status: 'calc', from: bb, to: saddle, dir: 'angle' },
    { key: 'saddleAngle', value: 0, unit: 'deg', status: 'reference', dir: 'angle' },
    { key: 'handlebarReach', value: bar.x - nose.x, unit: 'mm', status: est, from: nose, to: bar, dir: 'h' },
    // to the bar top, as the reports measure it
    { key: 'handlebarDrop', value: barTop.y - saddle.y, unit: 'mm', status: 'calc', from: saddle, to: barTop, dir: 'v' },
    { key: 'gripReach', value: hands.x - nose.x, unit: 'mm', status: hood, from: nose, to: hands, dir: 'h' },
    { key: 'gripDrop', value: hands.y - saddle.y, unit: 'mm', status: hood, from: saddle, to: hands, dir: 'v' },
    { key: 'barReach', value: barReach, unit: 'mm', status: barGiven ? 'calc' : 'estimated', from: bar, to: { x: bar.x + barReach, y: bar.y }, dir: 'h' },
    { key: 'gripWidth', value: r.barWidth, unit: 'mm', status: 'calc', dir: 'h' },
    { key: 'bbToGrip', value: hands.x, unit: 'mm', status: hood, from: bb, to: hands, dir: 'h' },
    { key: 'barStackReach', value: [bar.y, bar.x], unit: 'mm', status: 'calc', from: bb, to: bar, dir: 'box' },
    { key: 'frameStackReach', value: [input.frame.stack, input.frame.reach], unit: 'mm', status: 'calc', from: bb, to: headTop, dir: 'box' },
    { key: 'gripAngle', value: null, unit: 'deg', status: 'reference', dir: 'angle' },
  ]
  for (const row of rows) {
    if (typeof row.value === 'number' && row.unit === 'mm') row.value = Math.round(row.value)
    if (Array.isArray(row.value)) row.value = [Math.round(row.value[0]), Math.round(row.value[1])]
  }
  return { rows, pts: { bb, saddle, nose, tail, bar, hands, headTop }, saddleLength, saddleGiven, barReach, barGiven }
}
