// What the report tells the rider to set: the same answers as the one-at-a-time screens, all at once,
// and the position on the bike once they are done. Nothing here is a new formula: it picks between
// the rider's own set-up and the engine's figures, so that every number in the report agrees.
import { DEFAULT_BAR_REACH, SADDLE_LENGTHS, SADDLE_STEP } from '../engine/constants'
import { handPosition, stemClampPoint } from '../engine/cockpit'
import { cockpitCheck, currentCockpit, saddleBand, saddleCheck, type Range } from '../engine/owner'
import type { CockpitParams, FitInput, FitResult } from '../engine/types'

export interface Plan {
  saddle: { now?: number; to: number; band: Range; /** first move, signed mm (0 = leave it) */ step: number }
  /**
   * change / keep: compared with the bars the owner has. leave: the answer would need parts at their
   * limits, so theirs stay. model: no bars to compare with, the engine's figures. none: no figures
   * worth giving. size: a shopper's frame that no stock cockpit makes fit.
   */
  bars: { state: 'change' | 'keep' | 'leave' | 'model' | 'none' | 'size'; now?: CockpitParams; to: CockpitParams | null }
  /** the engine's result with its points moved to this set-up */
  fit: FitResult
}

const rad = (d: number) => (d * Math.PI) / 180

/** `only`: the list was made from how the bike feels, so only what is on it changes; the rest stays. `follow`: the height that goes with moved cleats. `nose`: the rider's own saddle, mm its nose will sit behind the crank. */
export function planOf(input: FitInput, r: FitResult, owner: boolean, only?: { saddle?: number; bars?: CockpitParams }, nose?: number, follow?: number): Plan {
  const check = owner ? saddleCheck(input) : null
  const band = saddleBand(r).map(Math.round) as Range
  const saddle = check && only
    ? { now: check.now, to: only.saddle ?? check.now, band, step: Math.sign((only.saddle ?? check.now) - check.now) * Math.min(SADDLE_STEP, Math.abs((only.saddle ?? check.now) - check.now)) }
    : check
    ? { now: check.now, to: follow ?? check.now - check.off, band, step: follow === undefined ? check.step : Math.sign(follow - check.now) * Math.min(SADDLE_STEP, Math.abs(follow - check.now)) }
    : { to: Math.round(r.saddleHeight), band, step: 0 }

  const model: CockpitParams = { stemLength: r.stemLength, stemAngle: r.stemAngle, spacers: r.spacers }
  const now = owner ? currentCockpit(input) ?? undefined : undefined
  const atLimit = r.frameMismatch !== null || Math.abs(r.stemAngle) >= 17
  const c = now ? cockpitCheck(input) : null
  const bars: Plan['bars'] = !owner
    ? (r.frameMismatch !== null && !r.reachable ? { state: 'size', to: null } : { state: 'model', to: model })
    : !now || !c ? (atLimit ? { state: 'none', to: null } : { state: 'model', to: model })
    : only ? { state: only.bars ? 'change' : 'keep', now, to: only.bars ?? now }
    : c.keep ? { state: 'keep', now, to: now }
    : !c.change ? { state: 'leave', now, to: now }
    : { state: 'change', now, to: c.change }

  // the saddle moves along the seat tube; its place on the rails stays
  const up = saddle.to - r.saddleHeight
  const half = (input.current?.saddleLength ?? SADDLE_LENGTHS.regular) / 2
  const seat = nose !== undefined ? { x: -(nose + half), y: Math.sqrt(saddle.to ** 2 - (nose + half) ** 2) } : { x: r.geometry.saddle.x - up * Math.cos(rad(input.frame.sta)), y: r.geometry.saddle.y + up * Math.sin(rad(input.frame.sta)) }
  const held = bars.to ?? model
  const fit: FitResult = {
    ...r,
    saddleHeight: saddle.to,
    effectiveSta: Math.round((Math.atan2(seat.y, -seat.x) * 1800) / Math.PI) / 10,
    geometry: {
      ...r.geometry,
      saddle: seat,
      hands: handPosition(input.frame, held, input.current?.barReach ?? DEFAULT_BAR_REACH),
      stemClamp: stemClampPoint(input.frame, held),
    },
  }
  return { saddle, bars, fit }
}
