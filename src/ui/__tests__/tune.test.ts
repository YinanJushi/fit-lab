import { describe, expect, it } from 'vitest'
import { EMPTY_FORM, EXAMPLE, estimatedFields, toInput, toRider, type Form } from '../form'
import { doneItem, nextItem, rodeIt, skipItem, startTune, undoTune, type Tune } from '../tune'
import { typedToMm } from '../units'
import { checkHeight, estimateBody } from '../../engine/proportions'
import { evaluateSizes } from '../../engine/sizes'

const base: Form = { ...EMPTY_FORM, ...EXAMPLE }
const withCur = (cur: Partial<Form['cur']>): Form => {
  const f = { ...base, cur: { ...base.cur, ...cur } }
  return { ...f, tune: startTune(f) }
}
const remains = (f: Form, t: Tune) => nextItem(toInput(f)!, t) !== null

describe('optional body measurements', () => {
  it('estimates blank ones from height and says which', () => {
    const f: Form = { ...base, v: { ...base.v, torso: '', arm: '', shoulderWidth: '' } }
    expect(estimatedFields(f)).toEqual(['torso', 'arm', 'shoulderWidth'])
    expect(toRider(f)!.body.torso).toBe(estimateBody('torso', 1750, Number(f.v.inseam)))
    expect(toRider({ ...f, v: { ...f.v, torso: '505' } })!.body.torso).toBe(505)
  })
  it('leaves saddle height the same: it only depends on inseam', () => {
    const f: Form = { ...base, v: { ...base.v, torso: '', arm: '' } }
    expect(nextItem(toInput(f)!, startTune(f))!.to).toBe(nextItem(toInput(base)!, startTune(base))!.to)
  })
  it('refuses an impossible optional value', () => {
    expect(toRider({ ...base, v: { ...base.v, arm: '0' } })).toBeNull()
  })
  it('takes centimetres, and spots millimetres typed into a centimetre box', () => {
    expect(typedToMm('168', 'mm', true)).toBe('1680')
    expect(checkHeight(Number(typedToMm('1680', 'mm', true)))).toEqual({ kind: 'unit', unit: 'mm', mm: 1680 })
  })
})

describe('one adjustment at a time', () => {
  it('gives the calculated height when none was entered', () => {
    const f = withCur({})
    const item = nextItem(toInput(f)!, f.tune!)!
    expect(item).toEqual({ key: 'saddle', to: 715, off: 0 })
  })
  it('moves a low saddle up at most 5 mm at a time, and gets there', () => {
    let f = withCur({ saddleHeight: '680' })
    let n = 0
    for (; n < 20; n++) {
      const item = nextItem(toInput(f)!, f.tune!)
      if (!item || item.key !== 'saddle') break
      expect(item.to - item.now!).toBeGreaterThan(0)
      expect(item.to - item.now!).toBeLessThanOrEqual(5)
      f = doneItem(f, f.tune!, item, remains)
      if (f.tune!.ride) f = rodeIt(f, f.tune!, false)
    }
    expect(n).toBeGreaterThan(1)
    expect(n).toBeLessThan(20)
    expect(f.tune!.end).toBe(true)
    expect(f.tune!.before.saddleHeight).toBe('680')
  })
  it('does not offer a skipped item again, and Back brings it back', () => {
    const f = withCur({ saddleHeight: '680' })
    const s = skipItem(f, f.tune!, nextItem(toInput(f)!, f.tune!)!)
    expect(nextItem(toInput(s)!, s.tune!)).toBeNull()
    expect(nextItem(toInput(undoTune(s, s.tune!)!)!, undoTune(s, s.tune!)!.tune!)!.key).toBe('saddle')
  })
  it('undoes a change of the set-up', () => {
    const f = withCur({ saddleHeight: '680' })
    const d = doneItem(f, f.tune!, nextItem(toInput(f)!, f.tune!)!, remains)
    expect(d.cur.saddleHeight).toBe('685')
    expect(undoTune(d, d.tune!)!.cur.saddleHeight).toBe('680')
    expect(undoTune(f, f.tune!)).toBeNull()
  })
  it('offers the bars once at most', () => {
    const f = withCur({ saddleHeight: '715', stemLength: '130', stemAngle: '-6', spacers: '0' })
    const item = nextItem(toInput(f)!, f.tune!)
    expect(item?.key).toBe('cockpit')
    const d = doneItem(f, f.tune!, item!, remains)
    expect(d.tune!.end).toBe(true)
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
