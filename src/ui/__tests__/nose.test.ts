import { describe, expect, it } from 'vitest'
import { computeFit } from '../../engine/fit'
import { proReport } from '../../engine/report'
import { EMPTY_FORM, EXAMPLE, ownerInput, type Form } from '../form'
import { planOf } from '../plan'
import { doneItem, itemsOf, noseNow, noseThen, tuneOf } from '../tune'

const f: Form = { ...EMPTY_FORM, ...EXAMPLE, bars: false, cur: { ...EMPTY_FORM.cur, saddleHeight: '713', saddleBack: '50', saddleTilt: '1' } }

describe('the nose of the rider’s own saddle', () => {
  it('goes back as the saddle goes up, once, wherever it is asked', () => {
    const then = noseThen(f)!, step = (g: Form) => doneItem(g, itemsOf(g, tuneOf(g))[0])
    let d = f
    while (!tuneOf(d).did.includes('saddle')) { d = step(d); expect(noseThen(d)).toBe(then) }
    expect(then - 50).toBe(Math.round((Number(d.cur.saddleHeight) - 713) * Math.cos((73.5 * Math.PI) / 180)))
    expect([noseNow(d), noseThen(d)]).toEqual([then, then])
  })
  it('is the one in the report', () => {
    const input = ownerInput(f)!, r = computeFit(input), p = planOf(input, r, true, undefined, noseThen(f)!)
    const rows = proReport(input, p.fit).rows, of = (k: string) => rows.find((x) => x.key === k)!.value
    expect([of('saddleSetback'), of('saddleHeight')]).toEqual([-noseThen(f)!, p.saddle.to])
    expect(Math.hypot(p.fit.geometry.saddle.x, p.fit.geometry.saddle.y)).toBeCloseTo(p.saddle.to, 3)
  })
})
