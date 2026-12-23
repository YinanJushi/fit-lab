import { describe, expect, it } from 'vitest'
import { barProblem, bikeReady, wantsBars, BODY_FIELDS, BODY_OPTIONAL, EMPTY_FORM, EXAMPLE, FRAME_FIELDS, complete, exampleForm, status, toInput, validField, type Form } from '../form'

const example = (): Form => structuredClone({ ...EMPTY_FORM, ...EXAMPLE })

describe('measurement validation', () => {
  it.each([...BODY_FIELDS, ...FRAME_FIELDS])('rejects zero and negative %s before calculation', (key) => {
    for (const value of ['0', '-1', '', 'Infinity', 'NaN']) {
      const f = example()
      f.v[key] = value
      expect(complete(f, [key])).toBe(false)
      // the optional body measurements may be left blank: they are estimated from height
      const optional = (BODY_OPTIONAL as string[]).includes(key) && value.trim() === ''
      expect(toInput(f) === null).toBe(!optional)
    }
    expect(status(key, '0').kind).toBe('invalid')
  })
  it('rejects degenerate frame angles', () => {
    expect(validField('sta', '90')).toBe(false)
    expect(validField('hta', '180')).toBe(false)
  })
  it('takes unusual people', () => {
    const f = example()
    f.v.height = '1350'
    f.v.inseam = '630'
    f.v.torso = f.v.arm = f.v.shoulderWidth = ''
    expect(status('height', f.v.height).kind).toBe('ok')
    expect(toInput(f)).not.toBeNull()
  })
})

describe('example data', () => {
  it('clears previous bike, adaptations and current setup while retaining language and saved bikes', () => {
    const f = example()
    f.lang = 'zh'
    f.bike = { type: 'gravel', brand: 'Old', model: 'Old', size: 'L' }
    f.adapt.back = true
    f.cur.crankLength = '180'
    const result = exampleForm(f)
    expect(result.lang).toBe('zh')
    expect(result.customBikes).toEqual(f.customBikes)
    expect(result.bike).toEqual(EMPTY_FORM.bike)
    expect(toInput(result)?.adapt).toBeUndefined()
    expect(toInput(result)?.current?.saddleHeight).toBeUndefined()
    expect(result.step).toBe(1)
  })
})

describe('saddle only, or saddle and bars', () => {
  const owner = (cur: Partial<Form['cur']>, bars?: boolean): Form => { const f = example(); return { ...f, bars, cur: { ...f.cur, ...cur } } }
  const three = { stemLength: '100', stemAngle: '-6', spacers: '0' }
  it('asks for nothing more when only the saddle is adjusted', () => {
    expect(wantsBars(owner({}))).toBe(false)
    expect(bikeReady(owner({}))).toBe(true)
  })
  it('needs all three numbers once the bars are chosen, and takes 0 spacers', () => {
    expect(bikeReady(owner({}, true))).toBe(false)
    expect(bikeReady(owner({ ...three, spacers: '' }, true))).toBe(false)
    expect(bikeReady(owner(three, true))).toBe(true)
    expect(toInput(owner(three, true))?.current?.spacers).toBe(0)
  })
  it('keeps the numbers but leaves them out when the rider goes back to saddle only', () => {
    const f = owner(three, false)
    expect(toInput(f)?.current).toBeUndefined()
    expect(f.cur.stemLength).toBe('100')
    expect(bikeReady(f)).toBe(true)
  })
  it('reads older saves by what was filled in', () => {
    expect(wantsBars(owner(three))).toBe(true)
    expect(toInput(owner(three))?.current?.stemLength).toBe(100)
  })
  it('tells an empty box from a wrong number', () => {
    expect(barProblem('stemAngle', '')).toBe('empty')
    expect(barProblem('stemAngle', '-')).toBe('invalid')
    expect(barProblem('stemLength', '0')).toBe('invalid')
    expect(barProblem('spacers', '-5')).toBe('invalid')
  })
})
