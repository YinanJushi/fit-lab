// The rider's own bike, as a list: everything that needs changing at once, then one part at a time.
// Order and amounts come from the keep-or-change checks in the engine; this only remembers what is done.
import { cleatCheck, SADDLE_PER_CLEAT } from '../engine/cleat'
import { hoodCheck, tiltCheck } from '../engine/details'
import { cockpitCheck, foreCheck, saddleCheck, type Range } from '../engine/owner'
import { leadFor, triedKey } from '../engine/relief'
import type { Symptom } from '../engine/symptoms'
import { computeFit } from '../engine/fit'
import { SADDLE_STEP, WORTH } from '../engine/constants'
import type { CockpitParams, FitInput } from '../engine/types'
import { BAR_FIELDS, num, ownerInput, sureOnce, type CurKey, type Form } from './form'

export type TuneKey = 'cleat' | 'saddle' | 'fore' | 'tilt' | 'cockpit' | 'hoods' | 'care'
type Cur = Form['cur']

/** What each part sets, so one part can be done or undone without touching the others. */
const SETS: Record<TuneKey, CurKey[]> = { cleat: ['ball'], saddle: ['saddleHeight'], fore: ['saddleBack'], care: [], tilt: ['saddleTilt'], cockpit: BAR_FIELDS, hoods: ['hoodTurn'] }

export interface Tune {
  did: TuneKey[]
  skip: TuneKey[]
  /** the set-up before the first change */
  before: Cur
  /** the answers this list was made for; other answers make a new list */
  key: string
  /** the part on screen */
  at?: TuneKey
  /** the saddle is on its way: moved at least once, not there yet */
  begun?: true
}

/** What the rider said after riding: these places hurt, or it rides well and stays as it is. Not set: not ridden
 *  since the list was made. (Lists saved while this was still asked first can hold 'new' or []: read as not set.) */
export type Ache = Symptom[] | 'good'
/** The last change made, until the rider has said how it rides. */
export interface Trial { key: TuneKey; symptom?: Symptom; fix?: string; before: Partial<Cur> }
/** The part of the form that decides what is on the list, besides the figures. */
export interface Asked {
  ache?: Ache
  /** fixes that did not help (triedKey) */
  tried?: string[]
  /** a change that made it worse, to be put back first */
  back?: { key: TuneKey; before: Partial<Cur> }
  /** parts seen to before something hurt: they do not come round again once that is over */
  kept?: TuneKey[]
  /** the rider wants to see every step, whatever they feel */
  byRule?: boolean
}
/** How the list is made: every part by the formulas, the one thing for what hurts, or nothing. */
export type Mode = 'rule' | 'pain' | 'good'
export const modeOf = (a: Asked): Mode =>
  a.byRule ? 'rule' : a.ache === 'good' ? 'good' : Array.isArray(a.ache) && a.ache.length > 0 ? 'pain' : 'rule'

/** `why`: what it is for, when it is for something that hurts. `back`: puts a change back that made it worse. */
export type TuneItem = Part & { why?: { symptom: Symptom; fix: string }; back?: true }
type Part =
  /** `now` is missing when the rider did not give a height: `to` is then the calculated one.
   *  `times`: how many moves of at most SADDLE_STEP it still takes (movesFor) */
  | { key: 'saddle'; now?: number; to: number; off: number; times: number; /** only because the cleats moved */ follows?: true }
  /** mm the joint of the big toe sits ahead of the pedal's axle; `by`: how far the cleat goes back on the shoe.
   *  Not measured: only the range */
  | { key: 'cleat'; now?: number; to?: number; by: number; band: Range }
  /** the fine settings, in degrees; `now` is missing when the rider has not looked */
  | { key: 'tilt'; now?: number; to: number }
  /** saddle along its rails: mm the nose sits behind the crank; `by`: how far to move it (+ = back).
   *  Not measured and nothing hurts: only the range */
  | { key: 'fore'; now?: number; to?: number; by: number; band: Range; /** not measured: where to begin */ start?: number }
  /** cleats, gloves, another saddle: words only. `of`: the part to put back whose old figure is not known */
  | { key: 'care'; of?: TuneKey }
  | { key: 'hoods'; now?: number; to: number }
  | { key: 'cockpit'; now: CockpitParams; to: CockpitParams; off: { x: number; y: number }; partial?: boolean }

const keyOf = (f: Form) => JSON.stringify([f.v, f.flex, f.goal, f.adapt, f.bars ?? null, f.crank ?? '', ...(f.clip === undefined ? [] : [f.clip, f.shoe ?? '']), ...(modeOf(f) === 'rule' && !f.byRule && !f.kept?.length && !f.back ? [] : [f.ache ?? 0, !!f.byRule, f.tried ?? [], f.back ?? 0, f.kept ?? []])])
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
export const asFound = (f: Form, t: Tune): Form => ({ ...f, cur: put(f.cur, t.before, t.begun ? [...t.did, 'saddle'] : t.did) })

/** Moves of at most SADDLE_STEP for this distance; what would be left at the end is not worth one of its own. */
const movesFor = (d: number) => Math.max(1, Math.ceil((Math.abs(d) - WORTH + 1) / SADDLE_STEP))
/** Where the saddle goes this time, before the next ride. */
export const saddleNext = (i: Extract<TuneItem, { key: 'saddle' }>): number =>
  i.now === undefined || i.back ? i.to : i.now + Math.sign(i.to - i.now) * Math.min(SADDLE_STEP, Math.abs(i.to - i.now))
/** A look at something the rider has not measured: nothing says it is wrong. (The cleats set the saddle, so they stay a step.) */
export const isLook = (i: TuneItem): boolean => !i.why && !i.back && (i.key === 'fore' || i.key === 'tilt' || i.key === 'hoods') && i.now === undefined

const cos = (deg: number) => Math.cos((deg * Math.PI) / 180)

/** Everything the formulas would change, in order: the cleats first, since moving them changes how far the leg
 *  reaches; then saddle height (best evidence), along its rails, its angle, the bars, the hoods. */
function byRule(input: FitInput): TuneItem[] {
  const out: TuneItem[] = []
  const feet = cleatCheck(input)
  if (feet && !feet.keep) out.push({ key: 'cleat', now: feet.now, to: feet.now === undefined ? undefined : feet.now + feet.by, by: feet.by, band: feet.band })
  const s = saddleCheck(input)
  // a height that is fine as it is goes along with the cleats: one step at most, and as far as its range lets it
  const goes = !s ? 0 : s.keep ? Math.min(s.band[1], Math.max(s.band[0], s.now - Math.max(-SADDLE_STEP, Math.min(SADDLE_STEP, Math.round((feet?.by ?? 0) * SADDLE_PER_CLEAT))))) - s.now : -s.off
  const follows = s?.keep === true && Math.abs(goes) >= WORTH, seat = !s ? 0 : s.keep && !follows ? 0 : goes
  if (!s) out.push({ key: 'saddle', to: Math.round(computeFit(input).saddleHeight), off: 0, times: 1 })
  else if (seat !== 0) out.push({ key: 'saddle', now: s.now, to: s.now + seat, off: -seat, times: movesFor(seat), ...(follows ? { follows } : {}) })
  // the post leans back: a saddle that goes up also goes back
  const given = input.current?.saddleBack
  const shifted = given === undefined ? given : Math.round(given + seat * cos(input.frame.sta))
  const fore = foreCheck({ ...input, current: { ...input.current, saddleBack: shifted } })
  if (!fore.keep) out.push({ key: 'fore', now: fore.now, to: fore.now === undefined ? undefined : fore.now - fore.off, by: -fore.off, band: fore.band, ...(fore.now === undefined ? { start: fore.start } : {}) })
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

/** From where the hands are to where they go, the way the pictures and arrows count it (+ = now too far, too high). */
const handsOff = (now: CockpitParams, to: CockpitParams) => ({ x: now.stemLength - to.stemLength, y: now.spacers - to.spacers + (now.stemAngle - to.stemAngle) })

/** The change that made it worse, the other way round. */
function putBack({ key, before }: NonNullable<Asked['back']>, input: FitInput): TuneItem {
  const c = input.current ?? {}, was = (k: CurKey) => num(before[k] ?? '')
  const ball = was('ball')
  if (key === 'cleat' && ball !== null && c.ball !== undefined) return { key, now: c.ball, to: ball, by: ball - c.ball, band: cleatCheck(input)?.band ?? [ball, ball], back: true }
  const h = was('saddleHeight'), f = was('saddleBack'), a = was('saddleTilt'), t = was('hoodTurn')
  if (key === 'saddle' && h !== null && c.saddleHeight !== undefined) return { key, now: c.saddleHeight, to: h, off: c.saddleHeight - h, times: 1, back: true }
  if (key === 'fore' && f !== null && c.saddleBack !== undefined) return { key, now: c.saddleBack, to: f, by: f - c.saddleBack, band: foreCheck(input).band, back: true }
  if (key === 'tilt' && a !== null && c.saddleTilt !== undefined) return { key, now: c.saddleTilt, to: a, back: true }
  if (key === 'hoods' && t !== null && c.hoodTurn !== undefined) return { key, now: c.hoodTurn, to: t, back: true }
  const s = was('stemLength'), d = was('stemAngle'), n = was('spacers')
  if (key === 'cockpit' && s !== null && d !== null && n !== null && c.stemLength !== undefined && c.stemAngle !== undefined && c.spacers !== undefined) {
    const now = { stemLength: c.stemLength, stemAngle: c.stemAngle, spacers: c.spacers }, to = { stemLength: s, stemAngle: d, spacers: n }
    return { key, now, to, off: handsOff(now, to), back: true }
  }
  return { key: 'care', of: key, back: true }
}

/** Is there a list at all, or a reason not to touch the bike? */
export const stuck = (input: FitInput, a: Asked): 'conflict' | 'tried' | null => {
  if (modeOf(a) !== 'pain' || a.back) return null
  const l = leadFor(a.ache as Symptom[], a.tried ?? [], input)
  return l === 'conflict' ? 'conflict' : l === null ? 'tried' : null
}

/** What to change. After a ride that hurt: only the one move for it. Otherwise everything, by the formulas. */
export function planItems(input: FitInput, a: Asked = {}): TuneItem[] {
  if (a.back) return [putBack(a.back, input)]
  const mode = modeOf(a)
  if (mode === 'rule') return byRule(input).filter((i) => a.byRule || !a.kept?.includes(i.key))
  if (mode === 'good') return []
  const l = leadFor(a.ache as Symptom[], a.tried ?? [], input)
  if (!l || l === 'conflict') return []
  const why = { symptom: l.symptom, fix: l.fix }, m = l.move
  if (m.part === 'saddle') return [{ key: 'saddle', now: m.now, to: m.to, off: m.now === undefined ? 0 : m.now - m.to, times: m.now === undefined ? 1 : movesFor(m.now - m.to), why }]
  if (m.part === 'fore') return [{ key: 'fore', now: m.now, to: m.to, by: m.by, band: foreCheck(input).band, why }]
  if (m.part === 'tilt') return [{ key: 'tilt', now: m.now, to: m.to, why }]
  if (m.part === 'cockpit') return [{ key: 'cockpit', now: m.now, to: m.to, off: handsOff(m.now, m.to), why }]
  return [{ key: 'care', why }]
}

export function itemsOf(f: Form, t: Tune): TuneItem[] {
  const input = ownerInput(asFound(f, t))
  if (!input) return []
  // a part changed again since (after a ride) shows what is on the bike now
  return planItems(input, f)
    // cleats left where they are: the saddle has nothing to follow
    .filter((i) => !(i.key === 'saddle' && i.follows && t.skip.includes('cleat')))
    .map((i): TuneItem => {
    if (i.key === 'saddle' && t.begun && !t.did.includes('saddle')) { const now = num(f.cur.saddleHeight) ?? i.now; return { ...i, now, off: now === undefined ? 0 : now - i.to, times: now === undefined ? 1 : movesFor(now - i.to) } }
    if (!t.did.includes(i.key)) return i
    const c = (k: CurKey, or: number) => num(f.cur[k] ?? '') ?? or
    if (i.key === 'saddle') { const to = c('saddleHeight', i.to); return { ...i, to, off: i.now === undefined ? 0 : i.now - to, times: 1 } }
    if (i.key === 'cleat' && i.to !== undefined) return { ...i, to: c('ball', i.to) }
    if (i.key === 'fore' && i.to !== undefined) return { ...i, to: c('saddleBack', i.to) }
    if (i.key === 'cockpit') return { ...i, to: { stemLength: c('stemLength', i.to.stemLength), stemAngle: c('stemAngle', i.to.stemAngle), spacers: c('spacers', i.to.spacers) } }
    return i
  })
}
export const nextOf = (items: TuneItem[], t: Tune): TuneItem | null => items.find((i) => !t.did.includes(i.key) && !t.skip.includes(i.key)) ?? null

const drop = (l: TuneKey[], k: TuneKey) => l.filter((x) => x !== k)

/** A height the app gave is not one to be measured twice. */
const known = (f: Form): Form => ({ ...f, ...sureOnce(f, 'saddleHeight') })

/** The change was made: it becomes the current set-up. */
export function doneItem(f: Form, item: TuneItem): Form {
  // back to how it was: the list starts afresh with the next thing to try
  if (item.back) return known({ ...f, cur: { ...f.cur, ...f.back?.before }, back: undefined, tune: undefined })
  const t = tuneOf(f), k = item.key
  const seat = item.key === 'saddle' ? saddleNext(item) : null, more = item.key === 'saddle' && seat !== null && Math.abs(item.to - seat) >= WORTH
  const cur: Cur = seat !== null ? { ...f.cur, saddleHeight: String(seat) }
    : item.key === 'cockpit' ? { ...f.cur, stemLength: String(item.to.stemLength), stemAngle: String(item.to.stemAngle), spacers: String(item.to.spacers) }
    : item.key === 'care' ? f.cur
    // not measured before: checked now, but there is still no figure to write down
    : item.now === undefined || item.to === undefined ? f.cur
    : item.key === 'cleat' ? { ...f.cur, ball: String(item.to) }
    : item.key === 'fore' ? { ...f.cur, saddleBack: String(item.to) }
    : item.key === 'tilt' ? { ...f.cur, saddleTilt: String(item.to) } : { ...f.cur, hoodTurn: String(item.to) }
  // the bike may have been changed elsewhere (after a ride): "before" is how this part was just now
  const trial: Trial = { key: k, ...item.why, before: Object.fromEntries(SETS[k].map((c) => [c, f.cur[c] ?? ''])) }
  const begun = k === 'saddle' && t.begun, before = begun ? t.before : put(t.before, f.cur, [k])
  // one move of several: ride first, the rest stays on the list
  if (more) return known({ ...f, cur, trial, tune: { ...t, before, begun: true, skip: drop(t.skip, k) } })
  return known({ ...f, cur, trial, tune: { ...t, before, begun: k === 'saddle' ? undefined : t.begun, did: [...drop(t.did, k), k], skip: drop(t.skip, k) } })
}

export function skipItem(f: Form, item: TuneItem): Form {
  if (item.back) return { ...f, back: undefined, tune: undefined }
  // not for this rider: the next thing on the list for what hurts
  if (item.why) return { ...f, tried: [...(f.tried ?? []), triedKey(item.why)], tune: undefined }
  const t = tuneOf(f)
  // part of the way is far enough for this rider: that is where it stays
  if (item.key === 'saddle' && t.begun) return { ...f, tune: { ...t, begun: undefined, did: [...t.did, item.key] } }
  return { ...f, tune: { ...t, skip: [...drop(t.skip, item.key), item.key] } }
}

/** Puts one part back to how it was. */
export function undoItem(f: Form, k: TuneKey): Form {
  const t = tuneOf(f)
  return { ...f, cur: put(f.cur, t.before, [k]), trial: f.trial?.key === k ? undefined : f.trial, tune: { ...t, begun: k === 'saddle' ? undefined : t.begun, did: drop(t.did, k), skip: drop(t.skip, k) } }
}

/** Where the nose is now: the post leans back, so a saddle that went up also went back. Null: not measured. */
const noseAt = (f: Form): number | null => {
  const t = tuneOf(f), input = ownerInput(f), back = num(f.cur.saddleBack ?? '')
  const was = num(t.before.saddleHeight ?? ''), is = num(f.cur.saddleHeight)
  if (!input || back === null || was === null || is === null || !(t.did.includes('saddle') || t.begun) || t.did.includes('fore')) return back
  return back + (is - was) * cos(input.frame.sta)
}
export function noseNow(f: Form): number | null {
  const n = noseAt(f)
  return n === null ? n : Math.round(n)
}
/** The list is over or the figures change under it: the nose is written down where the saddle's height has left it. */
export function settled(f: Form): Form {
  const nose = f.tune ? noseNow({ ...f, tune: { ...f.tune, key: keyOf(f) } }) : null
  return { ...f, tune: undefined, cur: nose === null ? f.cur : { ...f.cur, saddleBack: String(nose) } }
}
/** New figures typed in: only what was typed changes, and the list starts from there. */
export function typed(f: Form, cur: Cur): Form {
  const g = settled(f), own = Object.entries(cur).filter(([k, v]) => v !== f.cur[k as CurKey])
  return { ...g, cur: { ...g.cur, ...Object.fromEntries(own) } }
}
/** Where it ends up once the list is done. */
export function noseThen(f: Form): number | null {
  const t = tuneOf(f), l = itemsOf(f, t), fore = l.find((i) => i.key === 'fore'), now = noseAt(f), input = ownerInput(f)
  if (fore?.key === 'fore' && fore.to !== undefined) return fore.to
  const seat = l.find((i) => i.key === 'saddle' && !t.did.includes('saddle'))
  return now === null || !input || seat?.key !== 'saddle' || seat.now === undefined ? noseNow(f) : Math.round(now + (seat.to - seat.now) * cos(input.frame.sta))
}

/** The rider says where it hurts: that comes first, with what was already seen to kept apart from it. */
export function hurts(f: Form, ache: Symptom[]): Form {
  const t = tuneOf(f), nose = noseNow(f), from = modeOf(f) === 'rule'
  return {
    ...f, ache, back: undefined, byRule: undefined, trial: undefined, tune: undefined,
    // what was tried for a place that still hurts stays tried
    tried: f.tried?.filter((k) => ache.some((s) => k.startsWith(`${s}|`))),
    kept: from ? [...new Set([...(f.kept ?? []), ...t.did, ...t.skip])] : f.kept,
    cur: nose === null ? f.cur : { ...f.cur, saddleBack: String(nose) },
  }
}
/** From the cover: the questions again, and the whole list after them. A list part done stays part done. */
export const afresh = (f: Form): Form => ({ ...f, ache: undefined, tried: undefined, back: undefined, byRule: undefined, kept: undefined })

export type Answer = 'good' | 'same' | 'worse'
/**
 * After a few rides on a step of the whole list: fine, so on to the next one, or it hurts somewhere (`where`).
 * After a change made for something that hurt. Better: that place is done with. No change: the next thing to try.
 * Worse: put it back first. Once nothing hurts, what is left of the list; with nothing left the bike stays as it is.
 */
export function checkIn(f: Form, answer: Answer, where: Symptom[] = []): Form {
  const tr = f.trial, t = tuneOf(f)
  if (modeOf(f) !== 'pain' || !Array.isArray(f.ache) || !tr?.symptom) {
    if (where.length > 0) return hurts(f, where)
    return nextOf(itemsOf(f, t), t) ? { ...f, trial: undefined } : { ...settled(f), trial: undefined, byRule: undefined, ache: 'good' }
  }
  // not there yet: nothing is known until the last move
  if (answer === 'same' && t.begun) return { ...f, trial: undefined }
  // worse with the saddle: where the nose is once this move is undone
  const nose = noseNow(answer === 'worse' && tr.key === 'saddle' ? { ...f, cur: { ...f.cur, ...tr.before } } : f)
  const cur = nose === null ? f.cur : { ...f.cur, saddleBack: String(nose) }
  const next: Form = { ...f, cur, tune: undefined, trial: undefined, back: answer === 'worse' ? { key: tr.key, before: tr.before } : undefined }
  if (answer !== 'good') return { ...next, tried: [...(f.tried ?? []), triedKey({ symptom: tr.symptom, fix: tr.fix! })] }
  const left = f.ache.filter((s) => s !== tr.symptom), kept = [...new Set([...(f.kept ?? []), tr.key])]
  next.tried = (f.tried ?? []).filter((k) => !k.startsWith(`${tr.symptom}|`))
  if (left.length > 0) return { ...next, kept, ache: left }
  const on: Form = { ...next, kept, ache: undefined }
  return itemsOf(on, tuneOf(on)).length > 0 ? on : { ...on, ache: 'good' }
}
