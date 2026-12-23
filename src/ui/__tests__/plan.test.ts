import { describe, expect, it } from 'vitest'
import { stemClampPoint } from '../../engine/cockpit'
import { computeFit } from '../../engine/fit'
import { proReport } from '../../engine/report'
import type { FitInput } from '../../engine/types'
import { EMPTY_FORM, EXAMPLE, toInput } from '../form'
import { planOf } from '../plan'

const base = toInput({ ...EMPTY_FORM, ...EXAMPLE })!
const plan = (current?: FitInput['current'], owner = true) => { const input = { ...base, current }; return planOf(input, computeFit(input), owner) }
const model = computeFit(base)

describe('report plan', () => {
  it('keeps a saddle inside the band and moves one outside it to the edge, 5 mm at a time', () => {
    const { band } = plan().saddle
    expect(plan({ saddleHeight: band[0] + 3 }).saddle).toMatchObject({ now: band[0] + 3, to: band[0] + 3, step: 0 })
    expect(plan({ saddleHeight: band[0] - 12 }).saddle).toMatchObject({ to: band[0], step: 5 })
    expect(plan({ saddleHeight: band[1] + 3 }).saddle).toMatchObject({ to: band[1], step: -3 })
  })
  it('gives every measurement for the set-up it recommends, not for the model’s own', () => {
    const kept = { stemLength: model.stemLength, stemAngle: model.stemAngle, spacers: model.spacers }
    const p = plan({ saddleHeight: Math.round(model.saddleHeight) + 4, ...kept })
    expect(p.bars.state).toBe('keep')
    expect(p.fit.geometry.stemClamp).toEqual(stemClampPoint(base.frame, kept))
    const { x, y } = p.fit.geometry.saddle
    expect(Math.abs(Math.hypot(x, y) - p.saddle.to)).toBeLessThan(0.5)
    expect(proReport(base, p.fit).rows.find((r) => r.key === 'saddleHeight')!.value).toBe(p.saddle.to)
  })
  it('changes bars that are far off, and leaves the model alone when there is nothing to compare', () => {
    const far = plan({ stemLength: 130, stemAngle: -6, spacers: 0 })
    expect(['change', 'leave']).toContain(far.bars.state)
    expect(far.bars.now?.stemLength).toBe(130)
    expect(plan().bars.state).toBe('model')
    expect(plan({ stemLength: 130, stemAngle: -6, spacers: 0 }, false).bars.now).toBeUndefined()
  })
})
