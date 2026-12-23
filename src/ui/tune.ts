// The rider's own bike, as a list: everything that needs changing at once, then one part at a time.
// Order and amounts come from the keep-or-change checks in the engine; this only remembers what is done.
import { hoodCheck, tiltCheck } from '../engine/details'
import { cockpitCheck, saddleCheck } from '../engine/owner'
import { computeFit } from '../engine/fit'
import { SADDLE_STEP } from '../engine/constants'
import type { CockpitParams, FitInput } from '../engine/types'
import { BAR_FIELDS, num, ownerInput, type CurKey, type Form } from './form'

export type TuneKey = 'saddle' | 'tilt' | 'cockpit' | 'hoods'
type Cur = Form['cur']

/** What each part sets, so one part can be done or undone without touching the others. */
const SETS: Record<TuneKey, CurKey[]> = { saddle: ['saddleHeight'], tilt: ['saddleTilt'], cockpit: BAR_FIELDS, hoods: ['hoodTurn'] }

export interface Tune {
  did: TuneKey[]
  skip: TuneKey[]
  /** the set-up before the first change */
  before: Cur
  /** the answers this list was made for; other answers make a new list */
  key: string
  /** the part on screen */
  at?: TuneKey
}

export type TuneItem =
  /** `now` is missing when the rider did not give a height: `to` is then the calculated one.
   *  `times`: how many moves of at most SADDLE_STEP it takes */
  | { key: 'saddle'; now?: number; to: number; off: number; times: number }
  /** the fine settings, in degrees; `now` is missing when the rider has not looked */
  | { key: 'tilt'; now?: number; to: number }
  | { key: 'hoods'; now?: number; to: number }
  | { key: 'cockpit'; now: CockpitParams; to: CockpitParams; off: { x: number; y: number }; partial?: boolean }

const keyOf = (f: Form) => JSON.stringify([f.v, f.flex, f.goal, f.adapt, f.bars ?? null, f.crank ?? ''])
export const startTune = (f: Form): Tune => ({ did: [], skip: [], before: f.cur, key: keyOf(f) })
/** The list so far, or a fresh one when the answers have changed since (or it is an older save). */
export const tuneOf = (f: Form): Tune => (f.tune && f.tune.key === keyOf(f) ? f.tune : startTune(f))

/** The model's own cockpit needs parts at their limits: its figures are not worth showing. */
export function cockpitAtLimit(input: FitInput): boolean {
  const r = computeFit(input)
  return r.frameMismatch !== null || Math.abs(r.stemAngle) >= 17
}

export const tiltNow = (f: Form) => num(f.cur.saddleTilt ?? '')
export const hoodNow = (f: Form) => num(f.cur.hoodTurn ?? '')

const put = (cur: Cur, from: Cur, keys: TuneKey[]): Cur => ({ ...cur, ...Object.fromEntries(keys.flatMap((k) => SETS[k]).map((k) => [k, from[k] ?? ''])) })

/** The set-up to judge: parts already changed count as they were, so the list stays the same length. */
export const asFound = (f: Form, t: Tune): Form => ({ ...f, cur: put(f.cur, t.before, t.did) })

/** Everything to change, in order: saddle height first (best evidence), its angle, the bars, then the hoods. */
export function planItems(input: FitInput): TuneItem[] {
  const out: TuneItem[] = []
  const s = saddleCheck(input)
  if (!s) out.push({ key: 'saddle', to: Math.round(computeFit(input).saddleHeight), off: 0, times: 1 })
  else if (!s.keep) out.push({ key: 'saddle', now: s.now, to: s.now - s.off, off: s.off, times: Math.ceil(Math.abs(s.off) / SADDLE_STEP) })
  const tilt = tiltCheck(input.current?.saddleTilt)
  if (!tilt.keep) out.push({ key: 'tilt', now: tilt.now, to: tilt.to })
  const c = cockpitCheck(input)
  if (c?.change) {
    const now = { stemLength: input.current!.stemLength!, stemAngle: input.current!.stemAngle!, spacers: input.current!.spacers! }
    if (BAR_FIELDS.some((k) => now[k as keyof CockpitParams] !== c.change![k as keyof CockpitParams])) out.push({ key: 'cockpit', now, to: c.change, off: c.off, partial: c.partial })
  }
  // only for someone who is setting the bars as well
  if (c) {
    const h = hoodCheck(input.current?.hoodTurn)
    if (!h.keep) out.push({ key: 'hoods', now: h.now, to: h.to })
  }
  return out
}

export function itemsOf(f: Form, t: Tune): TuneItem[] {
  const input = ownerInput(asFound(f, t))
  if (!input) return []
  // a part changed again since (after a ride) shows what is on the bike now
  return planItems(input).map((i): TuneItem => {
    if (!t.did.includes(i.key)) return i
    const c = (k: CurKey, or: number) => num(f.cur[k] ?? '') ?? or
    if (i.key === 'saddle') { const to = c('saddleHeight', i.to); return { ...i, to, off: i.now === undefined ? 0 : i.now - to, times: 1 } }
    if (i.key === 'cockpit') return { ...i, to: { stemLength: c('stemLength', i.to.stemLength), stemAngle: c('stemAngle', i.to.stemAngle), spacers: c('spacers', i.to.spacers) } }
    return i
  })
}
export const nextOf = (items: TuneItem[], t: Tune): TuneItem | null => items.find((i) => !t.did.includes(i.key) && !t.skip.includes(i.key)) ?? null

const drop = (l: TuneKey[], k: TuneKey) => l.filter((x) => x !== k)

/** The change was made: it becomes the current set-up. */
export function doneItem(f: Form, item: TuneItem): Form {
  const t = tuneOf(f), k = item.key
  const cur: Cur = item.key === 'saddle' ? { ...f.cur, saddleHeight: String(item.to) }
    : item.key === 'cockpit' ? { ...f.cur, stemLength: String(item.to.stemLength), stemAngle: String(item.to.stemAngle), spacers: String(item.to.spacers) }
    // not measured before: checked now, but there is still no figure to write down
    : item.now === undefined ? f.cur
    : item.key === 'tilt' ? { ...f.cur, saddleTilt: String(item.to) } : { ...f.cur, hoodTurn: String(item.to) }
  // the bike may have been changed elsewhere (after a ride): "before" is how this part was just now
  return { ...f, cur, tune: { ...t, before: put(t.before, f.cur, [k]), did: [...drop(t.did, k), k], skip: drop(t.skip, k) } }
}

export function skipItem(f: Form, item: TuneItem): Form {
  const t = tuneOf(f)
  return { ...f, tune: { ...t, skip: [...drop(t.skip, item.key), item.key] } }
}

/** Puts one part back to how it was. */
export function undoItem(f: Form, k: TuneKey): Form {
  const t = tuneOf(f)
  return { ...f, cur: put(f.cur, t.before, [k]), tune: { ...t, did: drop(t.did, k), skip: drop(t.skip, k) } }
}
