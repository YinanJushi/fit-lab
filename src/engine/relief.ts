// What to try for something that hurts, one move at a time. The fixes and their order come from symptoms.ts (B);
// here each gets a figure from the rider's own set-up, or is passed over when it would push a part the wrong way.
import { SADDLE_STEP } from './constants'
import { TILT_BAND, tiltCheck } from './details'
import { computeFit } from './fit'
import { foreCheck, currentCockpit, nextStep, saddleCheck } from './owner'
import { conflicting, SYMPTOMS, type Symptom } from './symptoms'
import type { CockpitParams, FitInput } from './types'

export type Move =
  | { part: 'saddle'; now?: number; to: number }
  /** mm the nose sits behind the crank; without `now` only the way to go is known (+ = back) */
  | { part: 'fore'; now?: number; to?: number; by: number }
  | { part: 'tilt'; now?: number; to: number }
  | { part: 'cockpit'; now: CockpitParams; to: CockpitParams }
  /** cleats, gloves, another saddle: nothing to put a figure on */
  | { part: 'care' }
export interface Lead { symptom: Symptom; fix: string; move: Move }

/** The saddle's height first (best evidence), then the bars, then what has no figure. */
const ORDER: Symptom[] = ['knee_front', 'knee_back', 'hip_rock', 'low_back', 'neck_shoulder', 'knee_side', 'saddle_numb', 'hand_numb', 'foot_numb']
export const triedKey = (l: { symptom: Symptom; fix: string }) => `${l.symptom}|${l.fix}`

/** Null: this fix does not apply to the bike as it stands. */
export function moveFor(fix: string, input: FitInput): Move | null {
  const seat = saddleCheck(input)
  const height = (dir: 1 | -1, onlyIfOff = false): Move | null => {
    if (!seat) return { part: 'saddle', to: Math.round(computeFit(input).saddleHeight) }
    const { now, off } = seat
    // out of its range the other way: more of the same would do harm
    if (off * dir > 0) return null
    // out of its range this way: the whole amount, in small moves
    if (off !== 0) return { part: 'saddle', now, to: now - off }
    return onlyIfOff ? null : { part: 'saddle', now, to: now + dir * SADDLE_STEP }
  }
  const along = (dir: 1 | -1): Move | null => {
    const c = foreCheck(input)
    if (c.now === undefined) return { part: 'fore', by: dir * SADDLE_STEP }
    return c.off * dir > 0 ? null : { part: 'fore', now: c.now, to: c.now + dir * SADDLE_STEP, by: dir * SADDLE_STEP }
  }
  const bars = (s: 'low_back' | 'neck_shoulder'): Move | null => {
    const now = currentCockpit(input)
    if (!now) return { part: 'care' }
    const step = nextStep([s], input)
    if (step?.to === undefined) return null
    const k = step.kind === 'flip_stem' ? 'stemAngle' : step.kind === 'spacers_up' ? 'spacers' : 'stemLength'
    return { part: 'cockpit', now, to: { ...now, [k]: step.to } }
  }
  const tilt = input.current?.saddleTilt
  switch (fix) {
    case 'saddle_up': return height(1)
    case 'saddle_down': case 'saddle_down_rock': case 'saddle_down_lateral': return height(-1)
    case 'saddle_not_high': return height(-1, true)
    case 'saddle_back': return along(1)
    case 'saddle_forward': return along(-1)
    case 'saddle_level': { const c = tiltCheck(tilt); return c.keep ? null : { part: 'tilt', now: tilt, to: c.to } }
    case 'saddle_nose_down': return tilt === undefined ? { part: 'tilt', to: 1 } : tilt < TILT_BAND[1] ? { part: 'tilt', now: tilt, to: TILT_BAND[1] } : null
    case 'bars_higher': case 'less_weight_hands': return bars('low_back')
    case 'reach_shorter': return bars('neck_shoulder')
    default: return { part: 'care' }
  }
}

/**
 * The one thing to try now. 'conflict': what hurts pulls the saddle both ways and nothing else is left to do
 * first. Null: everything on the list has been tried.
 */
export function leadFor(ache: Symptom[], tried: string[], input: FitInput): Lead | 'conflict' | null {
  const both = conflicting(ache)
  const saddle: Symptom[] = ['knee_front', 'knee_back', 'hip_rock']
  for (const symptom of ORDER) {
    if (!ache.includes(symptom) || (both && saddle.includes(symptom))) continue
    for (const fix of SYMPTOMS.find((r) => r.symptom === symptom)!.fixes) {
      if (tried.includes(triedKey({ symptom, fix }))) continue
      const move = moveFor(fix, input)
      if (move) return { symptom, fix, move }
    }
  }
  return both ? 'conflict' : null
}
