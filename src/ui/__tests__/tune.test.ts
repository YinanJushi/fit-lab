import { describe, expect, it } from 'vitest'
import { EMPTY_FORM, EXAMPLE, estimatedFields, toRider, type Form } from '../form'
import { checkIn, doneItem, isLook, itemsOf, nextOf, skipItem, startTune, tuneOf, undoItem } from '../tune'
import { typedToMm } from '../units'
import { checkHeight, estimateBody } from '../../engine/proportions'
import { evaluateSizes } from '../../engine/sizes'

const base: Form = { ...EMPTY_FORM, ...EXAMPLE }
const withCur = (cur: Partial<Form['cur']>): Form => {
  const f = { ...base, cur: { ...base.cur, ...cur } }
  return { ...f, tune: startTune(f) }
}
const items = (f: Form) => itemsOf(f, tuneOf(f))
const next = (f: Form) => nextOf(items(f), tuneOf(f))
/** The next part to its end: a saddle goes in moves of 5 mm. */
const whole = (f: Form): Form => { const k = next(f)!.key; let g = f; for (let i = next(g); i?.key === k; i = next(g)) g = doneItem(g, i); return g }

describe('optional body measurements', () => {
  it('estimates blank ones from height and says which', () => {
    const f: Form = { ...base, v: { ...base.v, torso: '', arm: '', shoulderWidth: '' } }
    expect(estimatedFields(f)).toEqual(['torso', 'arm', 'shoulderWidth'])
    expect(toRider(f)!.body.torso).toBe(estimateBody('torso', 1750, Number(f.v.inseam)))
    expect(toRider({ ...f, v: { ...f.v, torso: '505' } })!.body.torso).toBe(505)
  })
  it('leaves saddle height the same: it only depends on inseam', () => {
    const f: Form = { ...base, v: { ...base.v, torso: '', arm: '' } }
    expect(next(f)).toEqual(next(base))
  })
  it('refuses an impossible optional value', () => {
    expect(toRider({ ...base, v: { ...base.v, arm: '0' } })).toBeNull()
  })
  it('takes centimetres, and spots millimetres typed into a centimetre box', () => {
    expect(typedToMm('168', 'mm', true)).toBe('1680')
    expect(checkHeight(Number(typedToMm('1680', 'mm', true)))).toEqual({ kind: 'unit', unit: 'mm', mm: 1680 })
  })
})

describe('the list of changes', () => {
  const low = { saddleHeight: '700', saddleTilt: '0', saddleBack: '55' }
  it('gives the calculated height when none was entered', () => {
    expect(next(withCur({}))).toEqual({ key: 'saddle', to: 742, off: 0, times: 1 })
  })
  it('names the whole saddle change at once, in moves of at most 5 mm', () => {
    const f = withCur(low), i = next(f)!
    expect(i).toMatchObject({ key: 'saddle', now: 700 })
    if (i.key !== 'saddle') return
    expect(i.to).toBeGreaterThan(700)
    expect(i.times).toBe(Math.max(1, Math.ceil((i.to - 702) / 5)))
    const d = whole(f)
    expect(next(d)).toBeNull()
    // done stays in the list, with the same figures
    expect(items(d)).toHaveLength(1)
    expect(items(d)[0]).toMatchObject({ now: 700, to: i.to })
    expect(tuneOf(d).before.saddleHeight).toBe('700')
  })
  it('writes down each 5 mm move as it is made, not the whole way at once', () => {
    let f = withCur(low)
    const to = (next(f) as { to: number }).to
    for (const seat of ['705', '710', '715']) {
      f = doneItem(f, next(f)!)
      expect(f.cur.saddleHeight).toBe(seat)
      expect(items(f)).toHaveLength(1)
      expect(next(f)).toMatchObject({ key: 'saddle', now: Number(seat), to })
      expect(f.trial?.before.saddleHeight).toBe(String(Number(seat) - 5))
      f = checkIn(f, 'good')
    }
    // halfway and happy: it stays there, and counts as done
    const stay = skipItem(f, next(f)!)
    expect([stay.cur.saddleHeight, tuneOf(stay).did, next(stay)]).toEqual(['715', ['saddle'], null])
    expect(undoItem(f, 'saddle').cur.saddleHeight).toBe('700')
    f = whole(f)
    expect([f.cur.saddleHeight, tuneOf(f).did, tuneOf(f).before.saddleHeight]).toEqual([String(to), ['saddle'], '700'])
  })
  it('counts only what is known to be off as a step; the rest is a look', () => {
    const f = withCur({ ...low, saddleTilt: '', saddleBack: '' })
    expect(items(f).filter((i) => !isLook(i)).map((i) => i.key)).toEqual(['saddle'])
    expect(items(f).filter(isLook).map((i) => i.key)).toEqual(['fore', 'tilt'])
  })
  it('is never longer than one step per part, and does not grow while it is worked through', () => {
    let f = withCur({ saddleHeight: '700', saddleBack: '0', saddleTilt: '-3', stemLength: '130', stemAngle: '-6', spacers: '0', hoodTurn: '-6' })
    const all = items(f).map((i) => i.key)
    expect(all).toEqual(['saddle', 'fore', 'tilt', 'cockpit', 'hoods'])
    for (const k of all) {
      expect(next(f)!.key).toBe(k)
      f = whole(f)
      expect(items(f).map((i) => i.key)).toEqual(all)
    }
    expect(next(f)).toBeNull()
  })
  it('passes a skipped step, and can still do it later', () => {
    const f = withCur(low), s = skipItem(f, next(f)!)
    expect(next(s)).toBeNull()
    const d = whole(doneItem(s, items(s)[0]))
    expect([tuneOf(d).skip, tuneOf(d).did]).toEqual([[], ['saddle']])
  })
  it('undoes one part without touching the others', () => {
    let f = withCur({ ...low, saddleTilt: '-3' })
    f = whole(whole(f))
    const u = undoItem(f, 'saddle')
    expect([u.cur.saddleHeight, u.cur.saddleTilt]).toEqual(['700', '0'])
    expect(next(u)!.key).toBe('saddle')
  })
  it('starts again when the answers change, and with an older save', () => {
    const f = withCur(low), d = whole(f)
    expect(tuneOf(d).did).toEqual(['saddle'])
    expect(tuneOf({ ...d, v: { ...d.v, inseam: '860' } }).did).toEqual([])
    const old = { ...f, tune: { did: ['saddle'], skip: [], ride: true, end: false, before: f.cur, past: [] } } as unknown as Form
    expect(tuneOf(old).did).toEqual([])
  })
  it('shows what is on the bike when a done part was changed again after a ride', () => {
    let f = withCur(low)
    f = whole(f)
    f = { ...f, cur: { ...f.cur, saddleHeight: '736' } }
    expect(items(f)[0]).toMatchObject({ now: 700, to: 736 })
  })
})

describe('the fine settings', () => {
  const good = { saddleHeight: '742', saddleBack: '55', stemLength: '100', stemAngle: '-6', spacers: '20' }
  const run = (cur: Partial<Form['cur']>) => {
    let f = withCur({ ...good, ...cur })
    f = { ...f, tune: { ...f.tune!, skip: ['cockpit'] } }
    const out: string[] = []
    for (let i = next(f); i && out.length < 9; i = next(f)) { out.push(i.key); f = doneItem(f, i) }
    return { out, f }
  }
  it('describes both once when the rider has not measured them, and writes no figure down', () => {
    const { out, f } = run({})
    expect(out).toEqual(['tilt', 'hoods'])
    expect(f.cur.saddleTilt).toBe('')
  })
  it('levels a nose that points up and straightens hoods turned out', () => {
    const { out, f } = run({ saddleTilt: '-3', hoodTurn: '-6' })
    expect(out).toEqual(['tilt', 'hoods'])
    expect([f.cur.saddleTilt, f.cur.hoodTurn]).toEqual(['0', '0'])
  })
  it('leaves good ones alone, and the hoods out when only the saddle is being set', () => {
    expect(run({ saddleTilt: '2', hoodTurn: '6' }).out).toEqual([])
    const f = { ...withCur({ saddleHeight: '742', saddleBack: '55', saddleTilt: '1' }), bars: false }
    expect(items({ ...f, tune: startTune(f) })).toEqual([])
  })
})

describe('sizes from height and inseam alone', () => {
  // Giant Defy Advanced 1 and TCR Advanced 1 charts, as in engine/__tests__/calibration.test.ts
  const sizes = (rows: [string, number, number, number, number, number][]) => rows.map(([label, cm, stack, reach, hta, sta]) => ({ label, cm, stack, reach, hta, sta }))
  const defy = sizes([['XS', 162, 523, 365, 71, 74.5], ['S', 170, 546, 373, 72, 74], ['M', 175.5, 567, 377, 72.5, 73.5], ['ML', 180.5, 586, 381, 72.5, 73], ['L', 185.5, 605, 390, 72.5, 73], ['XL', 190.5, 624, 398, 72.5, 72.5]])
  it('stays within one size of the maker\'s chart', () => {
    for (const s of defy) {
      const f: Form = { ...base, goal: 'endurance', flex: 2, v: { ...base.v, height: String(s.cm * 10), inseam: String(Math.round(s.cm * 4.6)), torso: '', arm: '', shoulderWidth: '' } }
      const best = evaluateSizes(defy, toRider(f)!).find((r) => r.verdict === 'best')?.label
      expect(Math.abs(defy.findIndex((d) => d.label === best) - defy.indexOf(s))).toBeLessThanOrEqual(1)
    }
  })
})
