import { describe, expect, it } from 'vitest'
import { computeFit } from '../fit'
import { proReport } from '../report'
import { transferFit, type ReportPosition } from '../transfer'
import { handPosition, stemClampPoint } from '../cockpit'
import type { FitInput, FrameGeometry } from '../types'

const body = { height: 1750, inseam: 810, torso: 505, arm: 660, shoulderWidth: 400, flexibility: 2 as const }
const frameA: FrameGeometry = { stack: 560, reach: 385, hta: 73, sta: 73.5 }
const frameB: FrameGeometry = { stack: 545, reach: 393, hta: 73.5, sta: 73 }

function reportOf(input: FitInput): ReportPosition {
  const r = computeFit(input)
  const rows = proReport(input, r).rows
  const v = (k: string) => rows.find((x) => x.key === k)!.value
  const [s, re] = v('barStackReach') as [number, number]
  return { saddleHeight: r.saddleHeight, saddleSetback: v('saddleSetback') as number, barStack: s, barReach: re,
    crank: input.current?.crankLength, handlebarReach: input.current?.barReach }
}

describe('moving a pro fit report onto another bike', () => {
  const input: FitInput = { body, goal: 'endurance', frame: frameA, current: { crankLength: 172.5, barReach: 80, saddleLength: 275, seatpostSetback: 20 } }

  it('gives back the same set-up on the same bike', () => {
    const r = computeFit(input)
    const t = transferFit(reportOf(input), frameA, { crank: 172.5, seatpostSetback: 20, saddleLength: 275, handlebarReach: 80 })
    expect(t.saddleHeight).toBe(r.saddleHeight)
    expect(Math.abs(t.railOffset - r.railOffset)).toBeLessThanOrEqual(2)
    // the bar centre lands where it was (two stem/spacer combinations can put it in the same place)
    const was = stemClampPoint(frameA, r)
    expect(Math.hypot(t.bar.x - was.x, t.bar.y - was.y)).toBeLessThanOrEqual(3)
  })

  it('keeps the bar centre within a stem step on a different frame', () => {
    const t = transferFit(reportOf(input), frameB, { crank: 172.5, handlebarReach: 80 })
    expect(t.barError).toBeLessThanOrEqual(10)
    // the bar point the solver reports is the stem clamp of its own answer
    const c = stemClampPoint(frameB, t)
    expect(Math.round(c.x)).toBe(t.bar.x)
  })

  it('keeps the saddle in the same place whatever seatpost the new bike has', () => {
    const rep = reportOf(input)
    const a = transferFit(rep, frameB, { seatpostSetback: 0 })
    const b = transferFit(rep, frameB, { seatpostSetback: 25 })
    expect(a.seatpostSetback + a.railOffset).toBeCloseTo(b.seatpostSetback + b.railOffset, 6)
  })

  it('lowers the saddle by the crank difference', () => {
    const rep = { ...reportOf(input), crank: 170 }
    expect(Math.abs(transferFit(rep, frameB, { crank: 172.5 }).saddleHeight - (rep.saddleHeight - 2.5))).toBeLessThanOrEqual(0.5)
  })

  it('moves the bar centre so the hoods stay put with a shorter-reach bar', () => {
    const rep = reportOf(input)
    const same = transferFit(rep, frameB, { handlebarReach: 80 })
    const short = transferFit(rep, frameB, { handlebarReach: 70 })
    expect(short.barShift).toBe(10)
    expect(short.barTarget.x - same.barTarget.x).toBe(10)
    // the hoods land in the same place within a stem step
    const hs = handPosition(frameB, short, 70), h0 = handPosition(frameB, same, 80)
    expect(Math.abs(hs.x - h0.x)).toBeLessThanOrEqual(10)
  })

  it('keeps the saddle centre when the new saddle is shorter, and moves the nose figure', () => {
    const rep = { ...reportOf(input), saddleLength: 275 }
    const same = transferFit(rep, frameB, { seatpostSetback: 20, saddleLength: 275 })
    const short = transferFit(rep, frameB, { seatpostSetback: 20, saddleLength: 245 })
    // the sit-bone area (saddle centre) and so the rails stay where they were
    expect(short.railOffset).toBeCloseTo(same.railOffset, 6)
    // the shorter nose ends 15 mm further back
    expect(same.saddleSetback - short.saddleSetback).toBe(15)
    expect(short.saddleChanged).toBe(true)
    expect(same.saddleChanged).toBe(false)
  })

  it('leaves the saddle height alone when the old crank is unknown', () => {
    const rep = { ...reportOf(input), crank: undefined }
    const t = transferFit(rep, frameB, { crank: 170 })
    expect(t.crankShift).toBe(0)
    expect(t.saddleHeight).toBe(Math.round(rep.saddleHeight))
  })

  it('suggests a seatpost only when it brings the rails in range, and gives the rail for it', () => {
    const rep = reportOf(input)
    const t = transferFit({ ...rep, saddleSetback: rep.saddleSetback + 150 }, frameB, { seatpostSetback: 20 })
    expect(t.railOutOfRange).toBe(true)
    expect(t.seatpostSuggested).toBeNull()
    const near = transferFit({ ...rep, saddleSetback: rep.saddleSetback + 25 }, frameB, { seatpostSetback: 25 })
    if (near.seatpostSuggested !== null) expect(Math.abs(near.railWithSuggested!)).toBeLessThanOrEqual(15)
  })
})
