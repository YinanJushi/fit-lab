import { describe, expect, it } from 'vitest'
import { analyseRide, extensionFrames, kneeCheck, kneeSeries, strokeLength, type RideFrame } from '../rideVideo'
import { SEGMENT } from '../constants'
import { saddleChangeForKnee, type SidePoints } from '../photoCheck'

const H = 1750
const T = SEGMENT.thigh * H
const S = SEGMENT.shank * H

/** A rider pedalling on a trainer, drawn side-on in pixels (y down), with a little landmark jitter. */
function ride({ rpm = 80, fps = 30, seconds = 12, saddle = 700, crank = 172.5, jitter = 2 } = {}) {
  let seed = 7
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647 - 0.5) * 2 * jitter
  const sta = (73.5 * Math.PI) / 180
  const hip = { x: -saddle * Math.cos(sta), y: saddle * Math.sin(sta) }
  const px = (p: { x: number; y: number }) => ({ x: 500 + p.x * 0.5 + rnd(), y: 700 - p.y * 0.5 + rnd() })
  const frames: RideFrame[] = []
  let trueMin = Infinity
  for (let i = 0; i < seconds * fps; i++) {
    const a = (2 * Math.PI * rpm * (i / fps)) / 60
    // ankle sits above and a little behind the pedal spindle
    const ankle = { x: crank * Math.sin(a) - 20, y: -crank * Math.cos(a) + 70 }
    const dx = ankle.x - hip.x, dy = ankle.y - hip.y
    const d = Math.min(Math.hypot(dx, dy), T + S - 0.01)
    const k = Math.acos((T * T + d * d - S * S) / (2 * T * d))
    const base = Math.atan2(dy, dx)
    const knee = { x: hip.x + T * Math.cos(base + k), y: hip.y + T * Math.sin(base + k) }
    const flex = 180 - (Math.acos((T * T + S * S - d * d) / (2 * T * S)) * 180) / Math.PI
    trueMin = Math.min(trueMin, flex)
    const shoulder = { x: hip.x + 420, y: hip.y + 330 }
    const p: SidePoints = {
      hip: px(hip), knee: px(knee), ankle: px(ankle), heel: px({ x: ankle.x - 60, y: ankle.y - 30 }), toe: px({ x: ankle.x + 150, y: ankle.y - 40 }),
      shoulder: px(shoulder), elbow: px({ x: shoulder.x + 150, y: shoulder.y - 230 }), wrist: px({ x: shoulder.x + 380, y: shoulder.y - 250 }),
    }
    frames.push({ t: i / fps, p, farGap: 5, vis: 0.9 })
  }
  return { frames, trueMin }
}

describe('reading a riding position from video', () => {
  it('finds every pedal stroke and the cadence', () => {
    const { frames } = ride({ rpm: 80, fps: 30, seconds: 12 })
    const knee = kneeSeries(frames)
    const stroke = strokeLength(knee, 30)!
    expect(Math.abs((60 * 30) / stroke - 80)).toBeLessThanOrEqual(4)
    // 16 strokes in 12 s, less the ones cut off at the ends
    expect(extensionFrames(knee, stroke).length).toBeGreaterThanOrEqual(14)
  })

  it('reads the straightest knee angle of the stroke within a couple of degrees', () => {
    const { frames, trueMin } = ride({ saddle: 700 })
    const r = analyseRide(frames, 30, 'endurance', H)!
    expect(r.blocking).toBe(false)
    expect(Math.abs(r.knee.median - trueMin)).toBeLessThan(3)
    expect(r.cadence).toBeGreaterThanOrEqual(76)
    expect(r.cadence).toBeLessThanOrEqual(84)
  })

  it('reads a lower saddle as more knee bend', () => {
    const high = analyseRide(ride({ saddle: 720 }).frames, 30, 'endurance', H)!
    const low = analyseRide(ride({ saddle: 680 }).frames, 30, 'endurance', H)!
    expect(low.knee.median).toBeGreaterThan(high.knee.median + 5)
  })

  it('refuses a clip with too few strokes', () => {
    const r = analyseRide(ride({ seconds: 3 }).frames, 30, 'endurance', H)
    expect(r === null || r.blocking).toBe(true)
  })

  it('acts on the knee only well outside the dynamic band', () => {
    expect(kneeCheck(35, H).status).toBe('ok')
    expect(kneeCheck(44, H).advice).toBe('video_unsure')
    const low = kneeCheck(55, H)
    expect(low.advice).toBe('saddle_up')
    expect(low.amount).toBeLessThanOrEqual(10)
    expect(kneeCheck(15, H).advice).toBe('saddle_down')
  })

  it('is close to Ferrer-Roca on how much saddle a degree of knee is worth', () => {
    // Ferrer-Roca et al. 2011, eq. 1: SH = 22.1 + 0.896·E − 0.15·KA (cm) → 1.5 mm per degree across
    // riders; the leg geometry used here gives about 2.2 mm per degree near the band (same order)
    const perDeg = saddleChangeForKnee(36, H, 35) - saddleChangeForKnee(35, H, 35)
    expect(perDeg).toBeGreaterThan(1.2)
    expect(perDeg).toBeLessThan(3)
  })
})
