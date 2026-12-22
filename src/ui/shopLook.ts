// What the 3D workshop shows for each step of the result: where the camera goes and how the parts move.
import type { Form } from './form'
import type { TuneItem } from './tune'

/** the parts that can move: lengths in mm, stem angle in degrees */
export interface Rig { saddle: number; stem: number; angle: number; spacers: number }
export type ShopView = 'whole' | 'side' | 'height' | 'seat' | 'stem' | 'spacers'
export interface ShopLook { view: ShopView; from: Rig; to: Rig }

/** What the pictured bike can show; its frame is one fixed size, the rider's is not. */
const RANGE: Record<keyof Rig, [number, number]> = { saddle: [660, 815], stem: [70, 140], angle: [-17, 17], spacers: [0, 40] }
const KEYS = Object.keys(RANGE) as (keyof Rig)[]

/** Moves a pair of values into the range together, so the change between them keeps its true size. */
function intoRange(from: number, to: number, [lo, hi]: [number, number]): [number, number] {
  const d = Math.max(lo - Math.min(from, to), 0) + Math.min(hi - Math.max(from, to), 0)
  const fit = (x: number) => Math.min(hi, Math.max(lo, x + d))
  return [fit(from), fit(to)]
}

const val = (s: string, other: number) => (s.trim() !== '' && Number.isFinite(Number(s)) ? Number(s) : other)

/** `item` is the change on screen; null when there is none (riding first, or all done). */
export function shopLook(cur: Form['cur'], saddle: number, item: TuneItem | null, view: ShopView): ShopLook {
  const now: Rig = { saddle: val(cur.saddleHeight, saddle), stem: val(cur.stemLength, 100), angle: val(cur.stemAngle, -6), spacers: val(cur.spacers, 10) }
  const next: Rig = { ...now }
  if (item?.key === 'saddle') { view = item.now === undefined ? 'height' : 'seat'; next.saddle = item.to }
  if (item?.key === 'cockpit') {
    view = 'stem'
    next.stem = item.to.stemLength
    next.angle = item.to.stemAngle
    next.spacers = item.to.spacers
    if (next.stem === now.stem && next.angle === now.angle) view = 'spacers'
  }
  const from = { ...now }, to = { ...next }
  for (const k of KEYS) [from[k], to[k]] = intoRange(now[k], next[k], RANGE[k])
  return { view, from, to }
}
