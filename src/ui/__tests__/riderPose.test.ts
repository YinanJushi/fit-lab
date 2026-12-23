import { describe, expect, it } from 'vitest'
import { kneeFor, legOf } from '../../engine/body'
import { saddleHeight } from '../../engine/saddle'
import type { BodyData, Point } from '../../engine/types'
import { riderBody, sit } from '../riderPose'

const body = (height: number, inseam: number): BodyData => ({ height, inseam, torso: height * 0.305, arm: height * 0.397, shoulderWidth: 400, flexibility: 1 })
const angle = (a: Point, b: Point, c: Point) => {
  const u = { x: a.x - b.x, y: a.y - b.y }, v = { x: c.x - b.x, y: c.y - b.y }
  return (Math.acos((u.x * v.x + u.y * v.y) / (Math.hypot(u.x, u.y) * Math.hypot(v.x, v.y))) * 180) / Math.PI
}
const seat = (h: number): Point => ({ x: -h * Math.cos((73.5 * Math.PI) / 180), y: h * Math.sin((73.5 * Math.PI) / 180) })
const LOW = -73.5, HAND = { x: 545, y: 640 }

describe('the pictured rider', () => {
  it('has the engine\'s knee at the calculated saddle height, whatever the picture\'s size', () => {
    for (const [h, i] of [[1500, 690], [1750, 840], [1950, 930]]) for (const shown of [saddleHeight(i), 735]) {
      const b = body(h, i), own = saddleHeight(i), low = { x: -seat(172.5).x, y: -seat(172.5).y }
      const engine = angle(seat(own), kneeFor(seat(own), low, legOf(b)), low)
      const j = sit(riderBody(b, shown), seat(shown), HAND, LOW)
      expect(angle(j.hip, j.legs[0].knee, j.legs[0].ankle)).toBeCloseTo(engine, 0)
    }
  })
  it('straightens the knee when the saddle goes up', () => {
    const b = riderBody(body(1750, 840), 735)
    const knee = [700, 715, 735, 750].map((h) => { const j = sit(b, seat(h), HAND, LOW); return angle(j.hip, j.legs[0].knee, j.legs[0].ankle) })
    expect(knee).toEqual([...knee].sort((x, y) => x - y))
    expect(knee[3] - knee[0]).toBeGreaterThan(10)
  })
  it('keeps every bone its length all the way round, knees forward and elbows down', () => {
    for (const [h, i] of [[1450, 640], [1750, 840], [2050, 1000]]) {
      const b = riderBody(body(h, i), 735)
      for (const lean of [undefined, 36, 52]) for (let a = 0; a < 360; a += 15) {
        const j = sit({ ...b, lean }, seat(735), HAND, a)
        for (const l of j.legs) {
          expect(Math.hypot(l.knee.x - j.hip.x, l.knee.y - j.hip.y)).toBeCloseTo(b.thigh, 0)
          expect(Math.hypot(l.knee.x - l.ankle.x, l.knee.y - l.ankle.y)).toBeCloseTo(b.shank, 0)
          expect(l.knee.x).toBeGreaterThan(j.hip.x)
        }
        expect(j.elbow.y).toBeLessThan(j.shoulder.y)
        expect(Math.hypot(j.elbow.x - j.hand.x, j.elbow.y - j.hand.y)).toBeCloseTo(b.fore, -1)
      }
    }
  })
  it('sits lower for aero than for comfort', () => {
    const b = riderBody(body(1750, 840), 735)
    expect(sit({ ...b, lean: 36.5 }, seat(735), HAND, LOW).torso).toBeLessThan(sit({ ...b, lean: 52.5 }, seat(735), HAND, LOW).torso)
  })
})
