import { describe, expect, it } from 'vitest'
import { adviceFor, conflicting, SOURCE_URL, SYMPTOMS } from '../symptoms'

describe('post-ride feedback', () => {
  it('front knee pain points to a higher saddle first', () => {
    expect(adviceFor(['knee_front'])[0].fixes[0]).toBe('saddle_up')
  })
  it('rear knee pain and hip rocking point to a lower saddle', () => {
    expect(adviceFor(['knee_back'])[0].fixes[0]).toBe('saddle_down')
    expect(adviceFor(['hip_rock'])[0].fixes[0]).toBe('saddle_down_rock')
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
