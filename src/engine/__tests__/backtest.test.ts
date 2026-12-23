// 1000 made-up riders against six bikes' own height charts, and against ordinary set-ups. The charts are coarse and
// go by height alone, so agreeing with them shows a sensible answer, not a proven fit. What this is for: a change
// to a constant must not quietly make things worse on the four bikes nothing here was tuned with.
// Charts: Giant 2017 (as in calibration.test.ts); Trek as listed by The Pro's Closet, Specialized as listed by
// Bikeroom (both read December 2026). Frames: the app's own database. Bodies: ANSUR II means and spreads.
import { beforeAll, describe, expect, it } from 'vitest'
import { computeFit } from '../fit'
import { cockpitCheck, foreCheck, saddleCheck } from '../owner'
import { evaluateSizes, sizeFlips, type RiderInput } from '../sizes'
import type { Flexibility, Goal } from '../types'

// size, height from–to (cm), stack, reach, head angle, seat angle, stock stem when known
type Row = [string, number, number, number, number, number, number, number?]
const BIKES: Record<string, { goals: Goal[]; rows: Row[] }> = {
  Defy: { goals: ['comfort', 'endurance'], rows: [['XS', 157, 167, 523, 365, 71, 74.5, 80], ['S', 167, 173, 546, 373, 72, 74, 90], ['M', 173, 178, 567, 377, 72.5, 73.5, 110], ['ML', 178, 183, 586, 381, 72.5, 73, 110], ['L', 183, 188, 605, 390, 72.5, 73, 110], ['XL', 188, 193, 624, 398, 72.5, 72.5, 120]] },
  TCR: { goals: ['race', 'aero'], rows: [['XS', 157, 167, 517, 372, 71, 74.5, 80], ['S', 167, 173, 529, 378, 72.5, 73.5, 90], ['M', 173, 178, 545, 383, 73, 73, 100], ['ML', 178, 183, 567, 398, 73, 73, 110], ['L', 183, 188, 581, 402, 73, 73, 110], ['XL', 188, 194, 595, 412, 73, 72, 120]] },
  Emonda: { goals: ['race', 'aero'], rows: [['47', 152, 158, 507, 373, 72.1, 74.6], ['50', 158, 163, 521, 378, 72.8, 74.6], ['52', 163, 168, 533, 383, 73.3, 74.2], ['54', 168, 174, 541, 386, 73.7, 73.7], ['56', 174, 180, 563, 391, 73.9, 73.3], ['58', 180, 185, 581, 396, 73.9, 73], ['60', 185, 190, 601, 399, 73.9, 72.8], ['62', 190, 195, 620, 403, 73.9, 72.5]] },
  Domane: { goals: ['comfort', 'endurance'], rows: [['47', 152, 158, 527, 364, 71, 74.6], ['50', 158, 163, 546, 368, 71.1, 74.6], ['52', 163, 168, 561, 371, 71.3, 74.2], ['54', 168, 174, 575, 374, 71.3, 73.7], ['56', 174, 180, 591, 377, 71.9, 73.3], ['58', 180, 185, 611, 380, 72, 73], ['60', 185, 190, 632, 383, 72.1, 72.8], ['62', 190, 195, 656, 386, 72.1, 72.5]] },
  Tarmac: { goals: ['race', 'aero'], rows: [['44', 150, 158, 501, 366, 70.5, 75.5], ['49', 155, 163, 514, 375, 71.75, 75.5], ['52', 161, 170, 527, 380, 72.5, 74], ['54', 167, 175, 544, 384, 73, 74], ['56', 173, 181, 565, 395, 73.5, 73.5], ['58', 179, 187, 591, 402, 73.5, 73.5], ['61', 185, 195, 612, 408, 74, 73]] },
  Roubaix: { goals: ['comfort', 'endurance'], rows: [['44', 150, 158, 543, 353, 70, 75.5], ['49', 155, 163, 549, 363, 71.3, 75.5], ['52', 161, 170, 566, 370, 72, 74], ['54', 167, 175, 585, 381, 72.3, 74], ['56', 173, 181, 605, 389, 73, 73.5], ['58', 179, 187, 630, 397, 73.5, 73.5], ['61', 185, 195, 665, 403, 73.5, 73], ['64', 196, 205, 685, 409, 73.5, 73]] },
}
const frames = (rows: Row[]) => rows.map((r) => ({ label: r[0], stack: r[3], reach: r[4], hta: r[5], sta: r[6] }))
/** The chart's size: of the ranges that hold this height, the one whose middle is nearest. */
function charted(rows: Row[], cm: number): number {
  const off = (r: Row) => Math.abs((r[1] + r[2]) / 2 - cm)
  return rows.reduce((at, r, i) => (cm >= r[1] && cm <= r[2] && (at < 0 || off(r) < off(rows[at])) ? i : at), -1)
}
const picked = (rows: Row[], who: RiderInput) => evaluateSizes(frames(rows), who).findIndex((r) => r.verdict === 'best')

let seed = 11
const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647
const gauss = () => Math.sqrt(-2 * Math.log(rnd())) * Math.cos(2 * Math.PI * rnd())
const clip = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v))
const one = <T,>(of: [T, number][]): T => { let x = rnd() * 100; return (of.find(([, w]) => (x -= w) < 0) ?? of[0])[0] }
function made(n: number): RiderInput[] {
  const out: RiderInput[] = []
  while (out.length < n) {
    const height = Math.round(rnd() < 0.63 ? 1756 + 68 * gauss() : 1629 + 64 * gauss())
    if (height < 1460 || height > 1990) continue
    // longer legs go with a shorter trunk
    const legs = clip(0.0149 * gauss(), -0.038, 0.038), torso = clip(0.305 - 0.7 * legs + 0.0116 * gauss(), 0.262, 0.344), arm = clip(0.397 + 0.0114 * gauss(), 0.37, 0.429)
    out.push({
      goal: one<Goal>([['comfort', 19], ['endurance', 40], ['race', 32], ['aero', 9]]),
      body: { height, inseam: Math.round((0.481 + legs) * height), torso: Math.round(torso * height), arm: Math.round(arm * height), shoulderWidth: Math.round(0.23 * height), flexibility: one<Flexibility>([[0, 15], [1, 35], [2, 35], [3, 15]]) },
    })
  }
  return out
}
const RIDERS = made(1000)
/** every rider on every bike made for how they ride, when its chart knows their height */
const pairs = () => RIDERS.flatMap((who) => Object.entries(BIKES).filter(([, b]) => b.goals.includes(who.goal)).map(([name, b]) => ({ who, name, rows: b.rows, chart: charted(b.rows, who.body.height / 10) })).filter((p) => p.chart >= 0))
const share = <T,>(l: T[], f: (x: T) => boolean) => l.filter(f).length / l.length

describe('1000 made-up riders', () => {
  let all: (ReturnType<typeof pairs>[number] & { at: number })[] = []
  beforeAll(() => { all = pairs().map((p) => ({ ...p, at: picked(p.rows, p.who) })) })
  const near = (p: { at: number; chart: number }) => p.at >= 0 && Math.abs(p.at - p.chart) <= 1

  it('get the size on the maker\'s chart or its neighbour (86 % when this was written; 65 % before)', () => {
    expect(share(all, near)).toBeGreaterThan(0.83)
    expect(share(all, (p) => p.at < 0)).toBeLessThan(0.04)
    for (const name of Object.keys(BIKES)) expect(share(all.filter((p) => p.name === name), near), name).toBeGreaterThan(0.72)
  })
  it('get one size whatever they answer about flexibility: that sets the bars', () => {
    for (const p of all.slice(0, 300)) for (const flexibility of [0, 3] as const) expect(picked(p.rows, { ...p.who, body: { ...p.who.body, flexibility } })).toBe(p.at)
  })
  it('are never told that the size just recommended is wrong, and get ordinary parts on it', () => {
    const fits = all.filter((p) => p.at >= 0).map((p) => computeFit({ ...p.who, frame: frames(p.rows)[p.at] }))
    expect(share(fits, (r) => r.frameMismatch !== null)).toBeLessThan(0.04)
    expect(share(fits, (r) => Math.abs(r.stemAngle) >= 17 || r.spacers >= 40 || r.stemLength <= 60 || r.stemLength >= 140)).toBeLessThan(0.08)
  })
  it('hear about their measuring only when it could mean quite another size', () => {
    expect(share(all.filter((_, i) => i % 6 === 0), (p) => sizeFlips(frames(p.rows), p.who).length > 0)).toBeLessThan(0.2)
  })
  it('on a standard bike of the right size are mostly left alone, and a stem 4 cm off is still found', () => {
    const own = all.filter((p) => p.rows[0][7] !== undefined && p.who.goal !== 'comfort')
    const keeps = (p: (typeof own)[number], off: number) => cockpitCheck({ ...p.who, frame: frames(p.rows)[p.chart], current: { stemLength: Math.max(40, p.rows[p.chart][7]! + off), stemAngle: -6, spacers: 20 } })!.keep
    expect(share(own, (p) => keeps(p, 0))).toBeGreaterThan(0.62)
    expect((share(own, (p) => keeps(p, 40)) + share(own, (p) => keeps(p, -40))) / 2).toBeLessThan(0.33)
  })
  it('are told when the saddle is 3 cm too low or too high, and get a fore-aft range they can use', () => {
    for (const { who, rows } of all.slice(0, 400)) {
      const frame = frames(rows)[2], h = computeFit({ ...who, frame }).saddleHeight
      expect(saddleCheck({ ...who, frame, current: { saddleHeight: h - 30 } })!.off).toBeLessThan(0)
      expect(saddleCheck({ ...who, frame, current: { saddleHeight: h + 32 } })!.off).toBeGreaterThan(0)
      const { band } = foreCheck({ ...who, frame })
      expect(band[1] - band[0]).toBeLessThan(45)
    }
  })
})
