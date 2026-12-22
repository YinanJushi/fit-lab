import type { Adaptations, FitInput, Flexibility, Goal, Point } from '../engine/types'
import { SADDLE_LENGTHS } from '../engine/constants'
import { estimateBody, type EstimatedKey } from '../engine/proportions'
import { referenceHands } from '../engine/sizes'
import type { Tune } from './tune'
import type { BikeType } from '../data/bikes'
import type { Units } from './units'
import type { Key } from '../i18n'

export type FieldKey =
  | 'height' | 'inseam' | 'torso' | 'arm' | 'shoulderWidth'
  | 'stack' | 'reach' | 'hta' | 'sta'
export type CurKey = 'saddleHeight' | 'stemLength' | 'stemAngle' | 'spacers' | 'barReach' | 'crankLength'

/** Plausible ranges used only to prompt a re-measure, never to block. */
export const RANGES: Record<FieldKey, [number, number]> = {
  height: [1400, 2100],
  inseam: [600, 1000],
  torso: [400, 700],
  arm: [450, 800],
  shoulderWidth: [300, 550],
  stack: [440, 720],
  reach: [320, 470],
  hta: [66, 77],
  sta: [70, 77],
}

export const BODY_FIELDS: FieldKey[] = ['height', 'inseam', 'torso', 'arm', 'shoulderWidth']
/** Asked of everyone; the other body measurements are estimated from height when left blank. */
export const BODY_REQUIRED: FieldKey[] = ['height', 'inseam']
export const BODY_OPTIONAL: EstimatedKey[] = ['torso', 'arm', 'shoulderWidth']
export const FRAME_FIELDS: FieldKey[] = ['stack', 'reach', 'hta', 'sta']
export const CUR_FIELDS: CurKey[] = ['saddleHeight', 'stemLength', 'stemAngle', 'spacers']
/** Quick picks for the parts on the bike now; any other value can be typed. */
export const CRANK_PICKS = [165, 170, 172.5, 175]
export const POST_PICKS = [0, 15, 20, 25]
export const BAR_REACH_PICKS = [70, 75, 80, 85]
export type SaddleType = '' | 'regular' | 'short'
export type ReportKey = 'saddleHeight' | 'saddleSetback' | 'barStack' | 'barReach' | 'crank' | 'handlebarReach'
export const REPORT_FIELDS: ReportKey[] = ['saddleHeight', 'saddleSetback', 'barStack', 'barReach']
export const REPORT_OPTIONAL: ReportKey[] = ['crank', 'handlebarReach']
export const isAngle = (k: FieldKey) => k === 'hta' || k === 'sta'

export interface CustomBike {
  id: string
  name: string
  type: BikeType
  stack: number
  reach: number
  hta: number
  sta: number
}

/** A bike the shopper already rides comfortably, used to size the new one (strings as typed). */
export interface RefForm {
  on: boolean
  type: BikeType
  brand: string
  model: string
  year?: number
  size: string
  stack: string
  reach: string
  hta: string
  sta: string
  stem: string
  angle: string
  spacers: string
}

export const EMPTY_REF: RefForm = {
  on: false, type: 'road', brand: '', model: '', size: '', stack: '', reach: '', hta: '', sta: '', stem: '', angle: '', spacers: '',
}

/** Hands on the reference bike, or null when it is off or not filled in. Shoppers only. */
export function refHands(f: Form): Point | null {
  const r = f.ref
  if (!r?.on || ownsBike(f) !== false) return null
  const v = [r.stack, r.reach, r.hta, r.sta, r.stem, r.angle, r.spacers].map(num)
  if (v.some((x) => x === null)) return null
  const [stack, reach, hta, sta, stemLength, stemAngle, spacers] = v as number[]
  if (stack <= 0 || reach <= 0 || hta <= 0 || hta >= 90 || sta <= 0 || sta >= 90 || stemLength <= 0 || spacers < 0) return null
  // shoppers' input leaves the bar at its default reach, so the same bar is assumed on both bikes
  return referenceHands({ stack, reach, hta, sta }, { stemLength, stemAngle, spacers })
}

export interface AdaptForm {
  legDiff: string
  flexion: boolean
  back: boolean
  upper: boolean
  prosthesis: boolean
  stability: boolean
}

export const EMPTY_ADAPT: AdaptForm = { legDiff: '', flexion: false, back: false, upper: false, prosthesis: false, stability: false }

export function adaptFrom(a: AdaptForm): Adaptations | undefined {
  const diff = num(a.legDiff) ?? 0
  const out: Adaptations = {
    legLengthDiff: diff > 0 ? diff : undefined,
    limitedFlexion: a.flexion || undefined,
    uprightBack: a.back || undefined,
    reducedUpperLimb: a.upper || undefined,
    prosthesis: a.prosthesis || undefined,
    stability: a.stability || undefined,
  }
  return Object.values(out).some((x) => x !== undefined) ? out : undefined
}

export interface Form {
  lang: 'zh' | 'en'
  /** display units only; every stored value stays in millimetres */
  units: Units
  step: number
  v: Record<FieldKey, string>
  cur: Record<CurKey, string>
  flex: Flexibility | null
  goal: Goal | null
  bike: { type: BikeType; brand: string; model: string; size: string; year?: number }
  /** true: adjust the bike they ride; false: help them choose one; null: not answered yet */
  owns?: boolean | null
  /** the owner's own bike and frame, kept aside while they look at choosing one */
  ownFrame?: { bike: Form['bike']; stack: string; reach: string; hta: string; sta: string }
  /** crank on the bike now, mm ('' = not given) */
  crank?: string
  /** seatpost setback on the bike now, mm ('' = not known) */
  post?: string
  /** saddle on the bike now ('' = not known, a regular one is assumed) */
  saddle?: SaddleType
  /** pro-report path: numbers from a measured fit, mm (strings as typed) */
  report?: Partial<Record<ReportKey, string>>
  /** saddle the pro report was measured with (its setback runs to that saddle's nose) */
  reportSaddle?: SaddleType
  customBikes: CustomBike[]
  adapt: AdaptForm
  /** shoppers: a bike they already find comfortable */
  ref?: RefForm
  /** how far the owner is through the one-at-a-time adjustments */
  tune?: Tune
}

const blank = <K extends string>(keys: K[]) => Object.fromEntries(keys.map((k) => [k, ''])) as Record<K, string>

export const EMPTY_FORM: Form = {
  lang: 'en',
  units: 'mm',
  step: 0,
  v: blank([...BODY_FIELDS, ...FRAME_FIELDS]),
  cur: blank(CUR_FIELDS),
  flex: null,
  goal: null,
  bike: { type: 'road', brand: '', model: '', size: '' },
  owns: null,
  crank: '',
  post: '',
  saddle: '',
  customBikes: [],
  adapt: EMPTY_ADAPT,
}

export const EXAMPLE: Pick<Form, 'v' | 'flex' | 'goal' | 'owns'> = {
  owns: true,
  v: { height: '1750', inseam: '810', torso: '505', arm: '660', shoulderWidth: '400', stack: '560', reach: '385', hta: '73', sta: '73.5' },
  flex: 2,
  goal: 'endurance',
}

export const num = (s: string): number | null => {
  if (s.trim() === '') return null
  const n = Number(s)
  return Number.isFinite(n) ? n : null
}

// Reject impossible dimensions while keeping unusual but positive measurements usable.
export const validField = (k: FieldKey, s: string): boolean => {
  const n = num(s)
  return n !== null && n > 0 && (!isAngle(k) || n < 90)
}

export function exampleForm(f: Form): Form {
  return { ...EMPTY_FORM, ...EXAMPLE, lang: f.lang, units: f.units, customBikes: f.customBikes, step: 1 }
}

export type FieldStatus = { kind: 'invalid' } | { kind: 'empty' } | { kind: 'range'; min: number; max: number } | { kind: 'ok' }

export function status(k: FieldKey, s: string): FieldStatus {
  const n = num(s)
  if (n === null) return { kind: 'empty' }
  if (!validField(k, s)) return { kind: 'invalid' }
  const [min, max] = RANGES[k]
  return n < min || n > max ? { kind: 'range', min, max } : { kind: 'ok' }
}

export const complete = (f: Form, keys: FieldKey[]) => keys.every((k) => validField(k, f.v[k]))

/** Height and inseam given, and nothing impossible typed in the optional boxes. */
export const bodyReady = (f: Form) => complete(f, BODY_REQUIRED) && BODY_OPTIONAL.every((k) => f.v[k].trim() === '' || validField(k, f.v[k]))

/** Body measurements the rider left blank, filled in from height. */
export const estimatedFields = (f: Form): EstimatedKey[] => BODY_OPTIONAL.filter((k) => f.v[k].trim() === '')

function bodyOf(f: Form): FitInput['body'] | null {
  if (!bodyReady(f) || f.flex === null) return null
  const height = num(f.v.height)!
  const inseam = num(f.v.inseam)!
  const g = (k: EstimatedKey) => num(f.v[k]) ?? estimateBody(k, height, inseam)
  return { height, inseam, torso: g('torso'), arm: g('arm'), shoulderWidth: g('shoulderWidth'), flexibility: f.flex }
}

/** Saved forms from before the question: a filled-in frame means they own the bike. */
export const ownsBike = (f: Form): boolean | null =>
  f.owns !== undefined && f.owns !== null ? f.owns : complete(f, FRAME_FIELDS) ? true : null

/** Everything but the frame, for riders who have no bike yet. */
export function toRider(f: Form): Omit<FitInput, 'frame'> | null {
  const body = bodyOf(f)
  if (!body || f.goal === null) return null
  return {
    body,
    goal: f.goal,
    adapt: adaptFrom(f.adapt ?? EMPTY_ADAPT),
    handsTarget: refHands(f) ?? undefined,
  }
}

export function toInput(f: Form): FitInput | null {
  const g = (k: FieldKey) => num(f.v[k])
  const body = bodyOf(f)
  if (!body || !complete(f, FRAME_FIELDS) || f.goal === null) return null
  const [stack, reach, hta, sta] = [g('stack'), g('reach'), g('hta'), g('sta')] as number[]
  const c = (k: CurKey) => num(f.cur[k] ?? '') ?? undefined
  const current = {
    saddleHeight: c('saddleHeight'), stemLength: c('stemLength'), stemAngle: c('stemAngle'),
    spacers: c('spacers'),
    barReach: ownsBike(f) === false ? undefined : c('barReach'),
    // older saved forms kept the crank with the optional set-up
    // parts on the bike only count when it is the rider's own bike
    crankLength: ownsBike(f) === false ? undefined : num(f.crank ?? '') ?? c('crankLength'),
    seatpostSetback: ownsBike(f) === false ? undefined : num(f.post ?? '') ?? undefined,
    saddleLength: ownsBike(f) === false || !f.saddle ? undefined : SADDLE_LENGTHS[f.saddle],
  }
  const any = Object.values(current).some((x) => x !== undefined)
  return {
    body,
    goal: f.goal,
    frame: { stack, reach, hta, sta },
    current: any ? current : undefined,
    adapt: adaptFrom(f.adapt ?? EMPTY_ADAPT),
    handsTarget: refHands(f) ?? undefined,
  }
}

export const fieldLabel = (k: FieldKey): Key => `f.${k}`
export const fieldHow = (k: FieldKey): Key => `f.${k}.how` as Key

/**
 * A saved form names a bike and size and carries that size's geometry. Data updates or old saves
 * can leave the two out of step (the page says 54 but works with 56): the database wins when the
 * size still exists, and the bike name is dropped (the frame figures kept) when it no longer does.
 */
export function syncSavedBike(f: Form, find: (b: Form['bike']) => { sizes: { label: string; stack: number; reach: number; hta: number; sta: number }[] } | undefined, mine: string): Form {
  const b = f.bike
  if (!b.model || !b.size || b.brand === mine) return f
  const size = find(b)?.sizes.find((s) => s.label === b.size)
  if (!size) return { ...f, bike: { ...b, brand: '', model: '', year: undefined, size: '' } }
  const same = (['stack', 'reach', 'hta', 'sta'] as const).every((k) => num(f.v[k]) === size[k])
  if (same) return f
  return { ...f, v: { ...f.v, stack: String(size.stack), reach: String(size.reach), hta: String(size.hta), sta: String(size.sta) } }
}

/** Switch between "adjust my bike" and "help me choose". Choosing starts from an empty frame, but the
 *  rider's own bike is kept aside and comes back when they switch back. */
export function setOwns(f: Form, owns: boolean): Form {
  if (owns === (f.owns ?? null)) return f
  if (owns) {
    const back = f.ownFrame
    return back
      ? { ...f, owns: true, ownFrame: undefined, bike: back.bike, v: { ...f.v, stack: back.stack, reach: back.reach, hta: back.hta, sta: back.sta } }
      : { ...f, owns: true }
  }
  const has = FRAME_FIELDS.some((k) => f.v[k] !== '') || !!f.bike.model
  return {
    ...f,
    owns: false,
    ownFrame: f.owns !== false && has
      ? { bike: f.bike, stack: f.v.stack, reach: f.v.reach, hta: f.v.hta, sta: f.v.sta }
      : f.ownFrame,
    bike: { ...f.bike, brand: '', model: '', year: undefined, size: '' },
    v: { ...f.v, stack: '', reach: '', hta: '', sta: '' },
  }
}
