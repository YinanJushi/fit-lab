// What was saved in the browser, made safe to use: an older version, another page on the same address or a
// save cut short can leave anything there, and one wrong shape would leave the whole page blank.
import { EMPTY_ADAPT, EMPTY_FORM, EMPTY_REF, type Form } from './form'

type Box = Record<string, unknown>
const isBox = (x: unknown): x is Box => typeof x === 'object' && x !== null && !Array.isArray(x)
const isText = (x: unknown): x is string => typeof x === 'string'
const oneOf = <T,>(x: unknown, all: readonly T[], or: T): T => (all.includes(x as T) ? (x as T) : or)

/** `x` with every field of `like` in the kind it has there; anything else in `x` stays. */
function shaped<T extends object>(x: unknown, like: T): T {
  if (!isBox(x)) return like
  const out: Box = { ...x }
  for (const [k, v] of Object.entries(like)) if (typeof out[k] !== typeof v) out[k] = v
  return out as T
}

export function mendForm(x: unknown, start: Form = EMPTY_FORM): Form {
  if (!isBox(x)) return start
  const f = { ...start, ...x } as Form
  const drop = (k: keyof Form, ok: boolean) => { if (!ok) delete f[k] }
  drop('bars', typeof f.bars === 'boolean')
  drop('clip', typeof f.clip === 'boolean')
  for (const k of ['shoe', 'crank', 'post', 'saddle', 'reportSaddle'] as const) drop(k, isText(f[k]))
  drop('report', isBox(f.report) && Object.values(f.report).every(isText))
  drop('sure', Array.isArray(f.sure) && f.sure.every(isText))
  drop('twice', isBox(f.twice) && Object.values(f.twice).every((p) => Array.isArray(p) && p.length === 2 && p.every(isText)))
  drop('ownFrame', isBox(f.ownFrame) && isBox(f.ownFrame.bike) && [f.ownFrame.stack, f.ownFrame.reach, f.ownFrame.hta, f.ownFrame.sta].every(isText))
  drop('tune', isBox(f.tune) && Array.isArray(f.tune.did) && Array.isArray(f.tune.skip) && isBox(f.tune.before) && isText(f.tune.key))
  drop('trial', isBox(f.trial) && isText(f.trial.key) && isBox(f.trial.before))
  drop('back', isBox(f.back) && isText(f.back.key) && isBox(f.back.before))
  drop('ache', f.ache === 'good' || (Array.isArray(f.ache) && f.ache.every(isText)))
  drop('tried', Array.isArray(f.tried) && f.tried.every(isText))
  drop('kept', Array.isArray(f.kept) && f.kept.every(isText))
  drop('ref', isBox(f.ref))
  return {
    ...f,
    lang: oneOf(f.lang, ['zh', 'en'] as const, start.lang),
    units: oneOf(f.units, ['mm', 'in'] as const, start.units),
    step: typeof f.step === 'number' ? f.step : 0,
    v: shaped(f.v, EMPTY_FORM.v),
    cur: shaped(f.cur, EMPTY_FORM.cur),
    flex: oneOf(f.flex, [0, 1, 2, 3, null] as const, null),
    goal: oneOf(f.goal, ['comfort', 'endurance', 'race', 'aero', null] as const, null),
    owns: oneOf(f.owns, [true, false, null, undefined] as const, null),
    bike: { ...shaped(f.bike, EMPTY_FORM.bike), type: oneOf(isBox(f.bike) ? f.bike.type : '', ['road', 'gravel', 'cyclocross', 'touring'] as const, 'road') },
    adapt: shaped(f.adapt, EMPTY_ADAPT),
    customBikes: Array.isArray(f.customBikes) ? f.customBikes.filter((b) => isBox(b) && isText(b.id) && isText(b.name) && [b.stack, b.reach, b.hta, b.sta].every((n) => typeof n === 'number')) : [],
    ...(f.ref ? { ref: shaped(f.ref, EMPTY_REF) } : {}),
  }
}

/** A saved fit opened again: the language, the units and the rider's own list of bikes are today's. */
export function reopened(saved: Form, now: Form): Form {
  const f = mendForm(saved), mine = new Set(now.customBikes.map((b) => b.id))
  // a bike deleted since comes back only when this fit was made on it
  return { ...f, lang: now.lang, units: now.units, customBikes: [...now.customBikes, ...f.customBikes.filter((b) => !mine.has(b.id) && f.bike.model === b.id)] }
}
