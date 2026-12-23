import { describe, expect, it } from 'vitest'
import { conflicting, SOURCE_URL, SYMPTOMS } from '../symptoms'

const first = (s: string) => SYMPTOMS.find((r) => r.symptom === s)!.fixes[0]

describe('post-ride feedback', () => {
  it('front knee pain points to a higher saddle first', () => {
    expect(first('knee_front')).toBe('saddle_up')
  })
  it('rear knee pain and hip rocking point to a lower saddle', () => {
    expect(first('knee_back')).toBe('saddle_down')
    expect(first('hip_rock')).toBe('saddle_down_rock')
  })
  it('every rule cites a source that has a link', () => {
    for (const r of SYMPTOMS) {
      expect(r.sources.length).toBeGreaterThan(0)
      for (const s of r.sources) expect(SOURCE_URL[s]).toMatch(/^https:\/\/doi\.org\/10\./)
      expect(r.grade).toBe('B')
    }
  })
  it('flags front plus rear knee pain as conflicting', () => {
    expect(conflicting(['knee_front', 'knee_back'])).toBe(true)
    expect(conflicting(['knee_front', 'hand_numb'])).toBe(false)
  })
})
