import type { Adaptations, FitInput, Flexibility, Goal, Point } from '../engine/types'
import { SADDLE_LENGTHS } from '../engine/constants'
import { bodyLimit, FRAME_LIMITS, HEIGHT_LIMIT, PART_LIMITS, saddleDoubt, within, type SaddleDoubt } from '../engine/limits'
import { saddleBand } from '../engine/owner'
import { saddleHeight, saddleHeightHamley, saddleHeightLemond } from '../engine/saddle'
import { checkHeight, checkProportion, estimateBody, type EstimatedKey } from '../engine/proportions'
import { referenceHands } from '../engine/sizes'
import type { Asked, Trial, Tune } from './tune'
import type { BikeType } from '../data/bikes'
import type { Units } from './units'
import type { Key } from '../i18n'

export type FieldKey =
  | 'height' | 'inseam' | 'torso' | 'arm' | 'shoulderWidth'
  | 'stack' | 'reach' | 'hta' | 'sta'
export type CurKey = 'saddleHeight' | 'stemLength' | 'stemAngle' | 'spacers' | 'barReach' | 'crankLength' | 'saddleTilt' | 'hoodTurn' | 'saddleBack' | 'ball'

/** Height and frame: nothing outside is taken (engine/limits.ts). The other body figures are judged against the height: bodyDoubt. */
export const RANGES: Record<FieldKey, [number, number]> = {
  height: [...HEIGHT_LIMIT],
  inseam: [600, 1000],
  torso: [400, 700],
  arm: [450, 800],
  shoulderWidth: [300, 550],
  stack: [...FRAME_LIMITS.stack],
  reach: [...FRAME_LIMITS.reach],
  hta: [...FRAME_LIMITS.hta],
  sta: [...FRAME_LIMITS.sta],
}

export const BODY_FIELDS: FieldKey[] = ['height', 'inseam', 'torso', 'arm', 'shoulderWidth']
/** Asked of everyone; the other body measurements are estimated from height when left blank. */
export const BODY_REQUIRED: FieldKey[] = ['height', 'inseam']
export const BODY_OPTIONAL: EstimatedKey[] = ['torso', 'arm', 'shoulderWidth']
export const FRAME_FIELDS: FieldKey[] = ['stack', 'reach', 'hta', 'sta']
export const CUR_FIELDS: CurKey[] = ['saddleHeight', 'stemLength', 'stemAngle', 'spacers', 'saddleTilt', 'hoodTurn', 'saddleBack', 'ball']
/** What the bar check needs, all of it: where the hands are now follows from these three. */
export const BAR_FIELDS: CurKey[] = ['stemLength', 'stemAngle', 'spacers']
/** How far "turned in" and "turned out" stand for, in degrees: nobody measures it. */
export const HOOD_PICKS = { out: -6, straight: 0, in: 6 }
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
  const frame = { stack, reach, hta, sta }, parts = { stemLength, stemAngle, spacers }
  if (Object.entries(frame).some(([k, n]) => !within(n, FRAME_LIMITS[k as keyof typeof frame])) || Object.entries(parts).some(([k, n]) => !within(n, PART_LIMITS[k as keyof typeof parts]))) return null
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

export interface Form extends Asked {
  lang: 'zh' | 'en'
  /** display units only; every stored value stays in millimetres */
  units: Units
  step: number
  v: Record<FieldKey, string>
  cur: Record<CurKey, string>
  /** owners: check the bars as well as the saddle; not set = saved before the question was asked */
  bars?: boolean
  flex: Flexibility | null
  goal: Goal | null
  bike: { type: BikeType; brand: string; model: string; size: string; year?: number }
  /** true: adjust the bike they ride; false: help them choose one; null: not answered yet */
  owns?: boolean | null
  /** the owner's own bike and frame, kept aside while they look at choosing one */
  ownFrame?: { bike: Form['bike']; stack: string; reach: string; hta: string; sta: string }
  /** owners: rides clipped in; not set = saved before the question was asked */
  clip?: boolean
  /** EU shoe size: the first size of its row in the cleat table; '' = not known, not set = not answered */
  shoe?: string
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
  /** "measured again, it is right": the numbers it was said about */
  sure?: string[]
  /** how far the owner is through the list of adjustments */
  tune?: Tune
  /** a change waiting for the rider's word on how it rides */
  trial?: Trial
  /** both readings of a figure that is measured twice, as typed (mm); the one in use is their middle */
  twice?: Partial<Record<TwiceKey, [string, string]>>
}

/** The two figures the saddle height rests on. */
export type TwiceKey = 'inseam' | 'saddleHeight'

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
  // the average person of 175 cm (ANSUR II means) on a size M endurance frame
  v: { height: '1750', inseam: '840', torso: '535', arm: '695', shoulderWidth: '400', stack: '567', reach: '377', hta: '72.5', sta: '73.5' },
  flex: 2,
  goal: 'endurance',
}

export const num = (s: string): number | null => {
  if (s.trim() === '') return null
  const n = Number(s)
  return Number.isFinite(n) ? n : null
}

/** A number that can be a height or a frame at all. Other body measurements also need the height: see bodyOk. */
export const validField = (k: FieldKey, s: string): boolean => {
  const n = num(s)
  return n !== null && n > 0 && (k === 'height' || k in FRAME_LIMITS ? within(n, RANGES[k]) : true)
}
/** no: impossible for someone this tall. odd: rare, so to be measured again and confirmed. */
export type BodyDoubt = { kind: 'unit'; mm: number } | { kind: 'no' | 'odd'; lo: number; hi: number }
const isSure = (f: Form, key: string) => Array.isArray(f.sure) && f.sure.includes(key)
/** "Measured again, it is right", said about these very numbers. */
export const addSure = (f: Form, key: string): Partial<Form> => ({ sure: [...(Array.isArray(f.sure) ? f.sure : []), key].slice(-12) })
export const bodyKey = (f: Form, k: FieldKey) => `${k}|${f.v[k]}|${f.v.height}`

export function bodyDoubt(f: Form, k: FieldKey): BodyDoubt | null {
  const n = num(f.v[k]), h = num(f.v.height)
  if (n === null || n <= 0) return null
  if (k === 'height') { const c = checkHeight(n); return c.kind === 'unit' ? { kind: 'unit', mm: c.mm } : null }
  if (h === null || !within(h, HEIGHT_LIMIT) || k in FRAME_LIMITS) return null
  const key = k as EstimatedKey | 'inseam', c = checkProportion(key, n, h)
  if (c.kind === 'unit') return { kind: 'unit', mm: c.mm }
  if (c.kind !== 'odd' || isSure(f, bodyKey(f, k))) return null
  return { kind: within(n, bodyLimit(key, h)) ? 'odd' : 'no', lo: c.lo, hi: c.hi }
}
export const bodyOk = (f: Form, k: FieldKey): boolean => validField(k, f.v[k]) && bodyDoubt(f, k) === null

export function exampleForm(f: Form): Form {
  return { ...EMPTY_FORM, ...EXAMPLE, lang: f.lang, units: f.units, bars: f.bars, customBikes: f.customBikes, twice: { inseam: ['840', '840'] }, clip: true, shoe: '42', step: 1 }
}

/** Readings further apart than this are done again, mm. 10 is the inseam error the saddle's range already allows for
 *  (MEASURE_ERROR); 5 is one move of the saddle. S */
export const TWICE_OFF: Record<TwiceKey, number> = { inseam: 10, saddleHeight: 5 }
const inUse = (k: TwiceKey, [a, b]: [string, string]) => {
  const x = num(a), y = num(b)
  return x !== null && y !== null && Math.abs(x - y) <= TWICE_OFF[k] ? String(Math.round((x + y) / 2)) : a
}
const figure = (f: Form, k: TwiceKey) => (k === 'inseam' ? f.v.inseam : f.cur.saddleHeight)
/** Both readings; when the figure has come from elsewhere since (the camera, a change made), it is the first. */
export function takes(f: Form, k: TwiceKey): [string, string] {
  const t = f.twice?.[k]
  return t && inUse(k, t) === figure(f, k) ? t : [figure(f, k), '']
}
export function putTake(f: Form, k: TwiceKey, i: 0 | 1, s: string): Partial<Form> {
  const t = takes(f, k), both: [string, string] = i === 0 ? [s, t[1]] : [t[0], s], n = inUse(k, both)
  return { twice: { ...f.twice, [k]: both }, ...(k === 'inseam' ? { v: { ...f.v, inseam: n } } : { cur: { ...f.cur, saddleHeight: n } }) }
}
const onceKey = (f: Form, k: TwiceKey) => `once|${k}|${takes(f, k)[0]}`
/** "Once is enough", said about this very reading. */
export const sureOnce = (f: Form, k: TwiceKey) => addSure(f, onceKey(f, k))
/** again: only one reading so far. apart: the two do not agree. */
export function twiceProblem(f: Form, k: TwiceKey): 'again' | 'apart' | null {
  const [a, b] = takes(f, k).map(num)
  if (a === null) return null
  if (b === null) return isSure(f, onceKey(f, k)) ? null : 'again'
  return Math.abs(a - b) > TWICE_OFF[k] ? 'apart' : null
}

export type FieldStatus = { kind: 'invalid' } | { kind: 'empty' } | { kind: 'range'; min: number; max: number } | { kind: 'ok' }

export function status(k: FieldKey, s: string): FieldStatus {
  const n = num(s)
  if (n === null) return { kind: 'empty' }
  if (n <= 0 || (isAngle(k) && n >= 90)) return { kind: 'invalid' }
  const [min, max] = RANGES[k]
  return n < min || n > max ? { kind: 'range', min, max } : { kind: 'ok' }
}

export const complete = (f: Form, keys: FieldKey[]) => keys.every((k) => validField(k, f.v[k]))

const extrasOk = (f: Form) => BODY_OPTIONAL.every((k) => f.v[k].trim() === '' || bodyOk(f, k))
/** Height and inseam given and possible. Shoppers have the optional boxes on the same page; owners meet them with the bars. */
export const bodyReady = (f: Form) => BODY_REQUIRED.every((k) => bodyOk(f, k)) && (ownsBike(f) !== false || extrasOk(f))

/** Body measurements the rider left blank, filled in from height. */
export const estimatedFields = (f: Form): EstimatedKey[] => BODY_OPTIONAL.filter((k) => f.v[k].trim() === '')

function bodyOf(f: Form): FitInput['body'] | null {
  if (!bodyReady(f) || !extrasOk(f) || f.flex === null) return null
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

/** Older saves have no answer: any of the three numbers filled in means the bars were being checked. */
export const wantsBars = (f: Form): boolean => f.bars ?? BAR_FIELDS.some((k) => (f.cur[k] ?? '').trim() !== '')

/** What is wrong with one of the three bar numbers; null when it can be used. Zero spacers is an answer. */
export function barProblem(k: CurKey, s: string): 'empty' | 'invalid' | null {
  const n = num(s)
  if (n === null) return s.trim() === '' ? 'empty' : 'invalid'
  return within(n, PART_LIMITS[k as 'stemLength' | 'stemAngle' | 'spacers' | 'saddleBack' | 'ball']) ? null : 'invalid'
}

/** A part typed by hand that no bike has: said beside the box, and left out of the sums. */
export const partOk = (k: 'crankLength' | 'barReach', s: string | undefined): boolean => { const n = num(s ?? ''); return n === null || within(n, PART_LIMITS[k]) }
export const partNum = (k: 'crankLength' | 'barReach', s: string | undefined) => (partOk(k, s) ? num(s ?? '') ?? undefined : undefined)

/** Is the saddle height typed possible for these legs? Null when it is, or when nothing was typed. `band`: the usual heights. */
export function saddleProblem(f: Form): { doubt: SaddleDoubt; band: [number, number]; /** the rider measured again and stands by it */ sure: boolean } | null {
  const now = num(f.cur.saddleHeight), inseam = num(f.v.inseam)
  if (now === null || inseam === null || inseam <= 0) return null
  const crank = partNum('crankLength', f.crank)
  const b = saddleBand({ saddleFormulas: [saddleHeightLemond(inseam, crank), saddleHeightHamley(inseam, crank)] })
  const band: [number, number] = [Math.round(b[0]), Math.round(b[1])]
  const doubt = saddleDoubt(now, saddleHeight(inseam, crank), band)
  return doubt && { doubt, band, sure: doubt.kind === 'far' && isSure(f, sureKey(f)) }
}
export const sureKey = (f: Form) => `saddle|${f.cur.saddleHeight}|${f.v.inseam}`
/** Nothing typed about the saddle, or something to work with. */
export const saddleOk = (f: Form): boolean => { const p = saddleProblem(f); return p === null || p.sure }

/** Clipped in or not, and with what size of shoe. */
export const feetReady = (f: Form): boolean => f.clip === false || (f.clip === true && f.shoe !== undefined && barProblem('ball', f.cur.ball ?? '') !== 'invalid')
/** The bike is known: picked with its size, or its geometry typed in. */
export const frameReady = (f: Form): boolean => complete(f, FRAME_FIELDS)
/** The set-up step is done: all three bar numbers are in when the bars are to be checked. */
export const bikeReady = (f: Form): boolean => ownerInput(f) !== null && saddleOk(f) && barProblem('saddleBack', f.cur.saddleBack ?? '') !== 'invalid' && (!wantsBars(f) || (extrasOk(f) && BAR_FIELDS.every((k) => barProblem(k, f.cur[k] ?? '') === null)))

/**
 * Saddle height only needs the inseam, so someone who sets just the saddle is not asked for the frame,
 * flexibility or goal. The sums need something there: an ordinary frame, whose figures are never shown
 * (toInput stays null, and with it the full report).
 */
export function ownerInput(f: Form): FitInput | null {
  if (ownsBike(f) === false || wantsBars(f)) return toInput(f)
  // torso and arm play no part in the saddle height, and are not on the page to be put right
  if (!extrasOk(f)) f = { ...f, v: { ...f.v, torso: '', arm: '', shoulderWidth: '' } }
  const full = toInput(f)
  if (full) return full
  const { stack, reach, hta, sta } = EXAMPLE.v
  return toInput({ ...f, flex: f.flex ?? EXAMPLE.flex, goal: f.goal ?? EXAMPLE.goal, v: frameReady(f) ? f.v : { ...f.v, stack, reach, hta, sta } })
}

export function toInput(f: Form): FitInput | null {
  const g = (k: FieldKey) => num(f.v[k])
  const body = bodyOf(f)
  if (!body || !complete(f, FRAME_FIELDS) || f.goal === null) return null
  const [stack, reach, hta, sta] = [g('stack'), g('reach'), g('hta'), g('sta')] as number[]
  const c = (k: CurKey) => num(f.cur[k] ?? '') ?? undefined
  const bar = (k: CurKey) => (wantsBars(f) ? c(k) : undefined)
  const current = {
    saddleHeight: c('saddleHeight'), stemLength: bar('stemLength'), stemAngle: bar('stemAngle'),
    spacers: bar('spacers'), saddleTilt: c('saddleTilt'), saddleBack: ownsBike(f) === false ? undefined : c('saddleBack'), hoodTurn: bar('hoodTurn'),
    barReach: ownsBike(f) === false ? undefined : partNum('barReach', f.cur.barReach),
    // older saved forms kept the crank with the optional set-up
    // parts on the bike only count when it is the rider's own bike
    crankLength: ownsBike(f) === false ? undefined : partNum('crankLength', f.crank) ?? partNum('crankLength', f.cur.crankLength),
    seatpostSetback: ownsBike(f) === false ? undefined : num(f.post ?? '') ?? undefined,
    saddleLength: ownsBike(f) === false || !f.saddle ? undefined : SADDLE_LENGTHS[f.saddle],
  }
  const feet = ownsBike(f) === false || f.clip === undefined ? {} : !f.clip ? { clip: false } : { clip: true, shoe: num(f.shoe ?? '') ?? undefined, ball: barProblem('ball', f.cur.ball ?? '') === null ? c('ball') : undefined }
  const any = Object.values({ ...current, ...feet }).some((x) => x !== undefined)
  return {
    body,
    goal: f.goal,
    frame: { stack, reach, hta, sta },
    current: any ? { ...current, ...feet } : undefined,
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
