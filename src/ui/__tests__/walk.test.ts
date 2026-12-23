// Random riders go through the whole list, and through pains that get better, stay or get worse.
// Nothing may contradict itself on the way: see each `say`.
import { expect, it } from 'vitest'
import { EMPTY_FORM, bikeReady, ownerInput, barProblem, type Form } from '../form'
import { checkIn, doneItem, hurts, itemsOf, nextOf, noseNow, noseThen, stuck, tuneOf, undoItem, modeOf, afresh } from '../tune'
import { saddleCheck, foreCheck } from '../../engine/owner'
import { computeFit } from '../../engine/fit'
import { planOf } from '../plan'
import { SYMPTOMS } from '../../engine/symptoms'
let s = 7; const rnd = () => ((s = (s * 16807) % 2147483647) / 2147483647), pick = <T,>(a: T[]) => a[Math.floor(rnd() * a.length)], int = (a: number, b: number) => Math.round(a + rnd() * (b - a))
const bad = new Map<string, { n: number; ex: string }>()
const say = (k: string, ex: unknown) => { const b = bad.get(k); if (b) b.n++; else bad.set(k, { n: 1, ex: JSON.stringify(ex).slice(0, 420) }) }
const rider = (): Form => {
  const h = int(1500, 1980), inseam = Math.round(h * (0.445 + rnd() * 0.065)), bars = rnd() < 0.6, m = (p: number, v: () => string) => (rnd() < p ? v() : '')
  const seat = Math.round(0.883 * inseam + int(-45, 25))
  return { ...EMPTY_FORM, owns: true, bars, clip: rnd() < 0.6, shoe: pick(['36', '39', '42', '44', '46', '48', '']), goal: bars ? pick(['comfort', 'endurance', 'race', 'aero']) : null, flex: bars ? pick([0, 1, 2, 3]) : null,
    v: { ...EMPTY_FORM.v, height: String(h), inseam: String(inseam), ...(bars ? { stack: String(int(500, 640)), reach: String(int(360, 410)), hta: String(int(700, 740) / 10), sta: String(int(725, 760) / 10) } : {}) },
    crank: m(0.4, () => pick(['165', '170', '172.5', '175'])),
    cur: { ...EMPTY_FORM.cur, saddleHeight: m(0.9, () => String(seat)), saddleTilt: m(0.6, () => String(int(-6, 8))), saddleBack: m(0.6, () => String(int(-20, 140))), ball: m(0.6, () => String(int(-25, 30))),
      ...(bars ? { stemLength: String(pick([60, 70, 80, 90, 100, 110, 120, 130, 140])), stemAngle: String(pick([-17, -10, -6, 0, 6, 17])), spacers: String(int(0, 8) * 5), hoodTurn: m(0.5, () => String(pick([-10, 0, 5, 10, 15]))) } : {}) } } as Form
}
const brief = (f: Form) => ({ v: f.v.height + '/' + f.v.inseam, cur: f.cur, ache: f.ache, clip: f.clip, shoe: f.shoe, crank: f.crank, kept: f.kept })
it('never contradicts itself for 150 made-up riders', () => {
  let ok = 0
  for (let i = 0; i < 150; i++) {
    let f = rider(); if (!bikeReady(f)) continue
    ok++
    const start = f, first = itemsOf(f, tuneOf(f)), n0 = first.length
    // the report says the same as the list
    { const input = ownerInput(f)!, seat = first.find((x) => x.key === 'saddle'), c = first.find((x) => x.key === 'cockpit'); const follow = seat?.key === 'saddle' && seat.follows ? seat.to : undefined
      const p = planOf(input, computeFit(input), true, undefined, noseThen(f) ?? undefined, follow)
      if (seat?.key === 'saddle' && p.saddle.to !== seat.to) say('report: other saddle height', [brief(f), p.saddle, seat])
      if (c?.key === 'cockpit' && p.bars.to && JSON.stringify(p.bars.to) !== JSON.stringify(c.to)) say('report: other bars', [p.bars, c])
      if (!Number.isFinite(p.fit.geometry.saddle.x + p.fit.geometry.saddle.y + p.fit.effectiveSta)) say('report: not a number', brief(f)) }
    // whole list
    let steps = 0
    for (let it = nextOf(itemsOf(f, tuneOf(f)), tuneOf(f)); it && steps < 40; it = nextOf(itemsOf(f, tuneOf(f)), tuneOf(f)), steps++) {
      const before = f, on = tuneOf(f).begun, len = itemsOf(f, tuneOf(f)).length
      f = doneItem(f, it)
      if (itemsOf(f, tuneOf(f)).length !== len) say('list changes length on done: ' + it.key, [brief(start), itemsOf(before, tuneOf(before)).map((x) => x.key), itemsOf(f, tuneOf(f)).map((x) => x.key)])
      const u = undoItem(f, it.key); if (!on && JSON.stringify(u.cur) !== JSON.stringify(before.cur)) say('undo differs: ' + it.key, [before.cur, u.cur])
      if (!bikeReady(f)) say('done makes the bike invalid: ' + it.key, [brief(before), it])
      for (const k of ['ball', 'saddleBack', 'stemLength', 'spacers', 'stemAngle'] as const) if ((f.cur[k] ?? '') !== '' && barProblem(k, f.cur[k]!) === 'invalid') say('out of limits: ' + k, [it])
      if (it.key === 'saddle' && it.now !== undefined && Math.abs(Number(f.cur.saddleHeight) - it.now) > 5) say('saddle: more than 5 mm at once', it)
      f = checkIn(f, 'good')
    }
    if (steps >= 40) { say('list never ends', brief(start)); continue }
    if (f.ache !== 'good' && n0 > 0) say('list done but not "good"', brief(f))
    // done: starting over must not ask for more of what was given
    const nose = noseNow(f), g = { ...afresh(f), tune: undefined, trial: undefined, cur: { ...f.cur, ...(nose === null ? {} : { saddleBack: String(nose) }) } } as Form
    for (const x of itemsOf(g, tuneOf(g))) if ('now' in x && x.now !== undefined) say('asked again after all was done: ' + x.key, [brief(start), brief(g), x])
    // pain, from a random point
    let p = start; if (rnd() < 0.5 && n0) p = doneItem(p, first[0])
    const where = [pick(SYMPTOMS).symptom, ...(rnd() < 0.3 ? [pick(SYMPTOMS).symptom] : [])]
    p = hurts(p, [...new Set(where)])
    const seat0 = saddleCheck(ownerInput(p)!)
    let k = 0
    while (k++ < 60) {
      const l = itemsOf(p, tuneOf(p)), nx = nextOf(l, tuneOf(p))
      if (modeOf(p) !== 'pain') break
      if (!nx) { if (!stuck(ownerInput(p)!, p) && l.length === 0) say('pain: nothing to do and no reason given', brief(p)); break }
      if (l.length > 1) say('pain: more than one thing', l)
      if ('now' in nx && 'to' in nx && nx.now !== undefined && JSON.stringify(nx.now) === JSON.stringify(nx.to)) say('pain: a step that changes nothing: ' + nx.key, [brief(p), nx])
      const was = p.cur
      const q = doneItem(p, nx)
      if (!bikeReady(q)) say('pain: makes the bike invalid ' + nx.key, [brief(p), nx])
      if (nx.back) { p = q; continue }
      const a = pick(['good', 'same', 'worse', 'worse'] as const)
      p = checkIn(q, a)
      if (a === 'worse') { const b = nextOf(itemsOf(p, tuneOf(p)), tuneOf(p)); if (!b?.back) say('worse: not put back', [brief(p), b]); else { const r = doneItem(p, b); for (const c of Object.keys(was) as (keyof typeof was)[]) if ((r.cur[c] ?? '') !== (was[c] ?? '') && c !== 'saddleBack') say('worse: not as it was: ' + c, [was, r.cur]) } }
      const sc = saddleCheck(ownerInput(p)!)
      if (seat0?.keep && sc && !sc.keep) say('pain: pushes a good saddle out of its range', [brief(start), where, sc])
      const fo = foreCheck(ownerInput(p)!), fo0 = foreCheck(ownerInput(start)!); if (fo0.keep && fo.now !== undefined && !fo.keep && nx.key === 'fore') say('pain: pushes a good fore-aft out of its range', [fo0, fo])
    }
    if (k >= 60) say('pain: goes round for ever', [brief(start), where])
  }
  expect(ok).toBeGreaterThan(100)
  expect([...bad].map(([k, v]) => `${v.n} ${k} ${v.ex}`)).toEqual([])
}, 60000)
