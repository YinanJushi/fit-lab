import { describe, expect, it } from 'vitest'
import { EMPTY_FORM, setOwns, type Form } from '../form'

const owner: Form = {
  ...EMPTY_FORM,
  owns: true,
  bike: { type: 'road', brand: 'Giant', model: 'TCR', size: 'M', year: 2024 },
  v: { ...EMPTY_FORM.v, stack: '560', reach: '390', hta: '73', sta: '73.5' },
}

describe('setOwns', () => {
  it('starts shoppers from an empty frame', () => {
    const f = setOwns(owner, false)
    expect(f.owns).toBe(false)
    expect([f.v.stack, f.v.reach, f.v.hta, f.v.sta, f.bike.model]).toEqual(['', '', '', '', ''])
  })
  it("brings the rider's own bike back when they switch back", () => {
    const f = setOwns(setOwns(owner, false), true)
    expect(f.owns).toBe(true)
    expect(f.bike.model).toBe('TCR')
    expect([f.v.stack, f.v.reach, f.v.hta, f.v.sta]).toEqual(['560', '390', '73', '73.5'])
    expect(f.ownFrame).toBeUndefined()
  })
  it('does not overwrite the kept bike with a shopping pick', () => {
    const shopping = setOwns(owner, false)
    const picked = { ...shopping, bike: { ...shopping.bike, model: 'Defy', size: 'S' }, v: { ...shopping.v, stack: '580' } }
    expect(setOwns(picked, true).bike.model).toBe('TCR')
  })
  it('changes nothing when the answer is the same', () => {
    expect(setOwns(owner, true)).toBe(owner)
  })
})
