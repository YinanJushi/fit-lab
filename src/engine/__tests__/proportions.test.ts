import { describe, expect, it } from 'vitest'
import { checkHeight, checkProportion } from '../proportions'

describe('plausible body measurements (ANSUR II)', () => {
  it('accepts an average 175 cm rider', () => {
    expect(checkProportion('inseam', 0.48 * 1750, 1750).kind).toBe('ok')
    expect(checkProportion('torso', 505, 1750).kind).toBe('ok')
    expect(checkProportion('arm', 0.397 * 1750, 1750).kind).toBe('ok')
    expect(checkProportion('shoulderWidth', 400, 1750).kind).toBe('ok')
  })
  it('spots a value typed in cm or inches', () => {
    expect(checkProportion('inseam', 81, 1750)).toEqual({ kind: 'unit', unit: 'cm', mm: 810 })
    expect(checkProportion('inseam', 32, 1750)).toEqual({ kind: 'unit', unit: 'in', mm: 813 })
    expect(checkHeight(175)).toEqual({ kind: 'unit', unit: 'cm', mm: 1750 })
    expect(checkHeight(69)).toEqual({ kind: 'unit', unit: 'in', mm: 1753 })
  })
  it('flags a rare value with how far outside it is', () => {
    const r = checkProportion('arm', 560, 1750)
    expect(r.kind).toBe('odd')
    if (r.kind === 'odd') {
      expect(r.lo).toBe(648)
      expect(r.off).toBe(560 - 648)
    }
    const t = checkProportion('torso', 650, 1750)
    expect(t.kind === 'odd' && t.off > 0).toBe(true)
  })
})
