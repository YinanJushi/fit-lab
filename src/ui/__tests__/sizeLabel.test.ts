import { describe, expect, it } from 'vitest'
import { sizeLabel } from '../sizeLabel'

describe('size labels for display', () => {
  it('tidies the common spellings', () => {
    expect(sizeLabel('xs')).toBe('XS')
    expect(sizeLabel('47CM')).toBe('47cm')
    expect(sizeLabel('51 cm')).toBe('51cm')
    expect(sizeLabel('450')).toBe('450mm')
    expect(sizeLabel('S (52cm)')).toBe('S (52cm)')
    expect(sizeLabel('R420')).toBe('R420')
    expect(sizeLabel('54')).toBe('54')
  })
})

import { EMPTY_FORM, syncSavedBike, type Form } from '../form'

describe('a saved bike and its frame figures', () => {
  const sizes = [{ label: '54', stack: 550, reach: 380, hta: 73, sta: 73.5 }, { label: '56', stack: 570, reach: 390, hta: 73.5, sta: 73.5 }]
  const find = () => ({ sizes })
  const saved = (size: string, stack: string): Form => ({
    ...EMPTY_FORM,
    bike: { type: 'road', brand: 'X', model: 'Y', size },
    v: { ...EMPTY_FORM.v, stack, reach: '390', hta: '73.5', sta: '73.5' },
  })
  it('takes the database geometry when the saved figures belong to another size', () => {
    const f = syncSavedBike(saved('54', '570'), find, '__mine__')
    expect(f.v.stack).toBe('550')
    expect(f.v.reach).toBe('380')
  })
  it('drops the bike name when the size no longer exists, keeping the frame', () => {
    const f = syncSavedBike(saved('52', '570'), find, '__mine__')
    expect(f.bike.model).toBe('')
    expect(f.v.stack).toBe('570')
  })
})
