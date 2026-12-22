// One adjustment at a time for a rider's own bike. The order and the amounts come from the
// keep-or-change checks in engine/owner.ts; this only remembers what has been done or skipped.
import { cockpitCheck, saddleCheck } from '../engine/owner'
import { computeFit } from '../engine/fit'
import type { CockpitParams, FitInput } from '../engine/types'
import type { Form } from './form'

export type TuneKey = 'saddle' | 'cockpit'
type Cur = Form['cur']

interface Progress {
  did: TuneKey[]
  skip: TuneKey[]
  /** a change was just made: ride before the next one */
  ride: boolean
  /** the rider said it feels right, or nothing is left */
  end: boolean
}

export interface Tune extends Progress {
  /** the set-up before the first change, for the summary */
  before: Cur
  /** earlier states, so Back undoes a step */
  past: (Progress & { cur: Cur })[]
}

export type TuneItem =
  /** `now` is missing when the rider did not give a height: `to` is then the calculated one */
  | { key: 'saddle'; now?: number; to: number; off: number }
  | { key: 'cockpit'; now: CockpitParams; to: CockpitParams; off: { x: number; y: number } }

export const startTune = (f: Form): Tune => ({ did: [], skip: [], ride: false, end: false, before: f.cur, past: [] })

/** An owner's cockpit needing parts at their limits is more likely a model error than a reason to buy. */
export function cockpitAtLimit(input: FitInput): boolean {
  const r = computeFit(input)
  return r.frameMismatch !== null || Math.abs(r.stemAngle) >= 17
}

/** The next thing to change: saddle height first (best evidence), then the bars. Null when none is left. */
export function nextItem(input: FitInput, p: Pick<Progress, 'did' | 'skip'>): TuneItem | null {
  if (!p.skip.includes('saddle')) {
    const s = saddleCheck(input)
    if (!s) return { key: 'saddle', to: Math.round(computeFit(input).saddleHeight), off: 0 }
    if (!s.keep) return { key: 'saddle', now: s.now, to: s.now + s.step, off: s.off }
  }
  if (!p.skip.includes('cockpit') && !p.did.includes('cockpit') && !cockpitAtLimit(input)) {
    const c = cockpitCheck(input)
    if (c && c.change && !c.extreme) {
      const { stemLength, stemAngle, spacers } = input.current!
      const now = { stemLength: stemLength!, stemAngle: stemAngle!, spacers: spacers! }
      const same = now.stemLength === c.change.stemLength && now.stemAngle === c.change.stemAngle && now.spacers === c.change.spacers
      if (!same) return { key: 'cockpit', now, to: c.change, off: c.off }
    }
  }
  return null
}

const snap = (f: Form, t: Tune) => [...t.past, { cur: f.cur, did: t.did, skip: t.skip, ride: t.ride, end: t.end }].slice(-20)

/** The change was made: it becomes the current set-up. */
export function doneItem(f: Form, t: Tune, item: TuneItem, remains: (f: Form, t: Tune) => boolean): Form {
  const cur: Cur = item.key === 'saddle'
    ? { ...f.cur, saddleHeight: String(item.to) }
    : { ...f.cur, stemLength: String(item.to.stemLength), stemAngle: String(item.to.stemAngle), spacers: String(item.to.spacers) }
  const next: Tune = { ...t, past: snap(f, t), did: [...new Set([...t.did, item.key])], ride: true }
  const g = { ...f, cur, tune: next }
  return remains(g, next) ? g : { ...g, tune: { ...next, ride: false, end: true } }
}

export function skipItem(f: Form, t: Tune, item: TuneItem): Form {
  return { ...f, tune: { ...t, past: snap(f, t), skip: [...new Set([...t.skip, item.key])] } }
}

export const rodeIt = (f: Form, t: Tune, happy: boolean): Form =>
  ({ ...f, tune: { ...t, past: snap(f, t), ride: false, end: happy } })

/** Back one step; null when there is nothing to undo. */
export function undoTune(f: Form, t: Tune): Form | null {
  const last = t.past[t.past.length - 1]
  if (!last) return null
  const { cur, ...p } = last
  return { ...f, cur, tune: { ...t, ...p, past: t.past.slice(0, -1) } }
}
