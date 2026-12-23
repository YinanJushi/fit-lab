// The two fine settings after height and reach: how far the saddle tips, and which way the brake
// hoods point. No study gives a formula for either, so these are ranges from fitters, not results.
// Sources and grades: RESEARCH.md, "Saddle angle and hood direction".

/** Nose down from level (°), measured along the whole saddle. B (Cycling Weekly fit guide 2023: 0–2° for a flat saddle). */
export const TILT_BAND: [number, number] = [0, 2]
/** A saddle with a raised tail reads steeper: up to this is still normal. B (same guide: 2–5°). */
export const TILT_MAX = 5
/** Hoods may turn in this far at most. B (UCI lever check since 2024: 10°). */
export const HOOD_IN_MAX = 10

export interface DetailCheck { now?: number; keep: boolean; /** what to set, in the same degrees as `now` */ to: number }

/** + is nose down. Undefined `now`: the rider has not measured it, so the setting is only described. */
export function tiltCheck(now?: number): DetailCheck {
  if (now === undefined) return { keep: false, to: 1 }
  if (now < TILT_BAND[0]) return { now, keep: false, to: TILT_BAND[0] }
  if (now > TILT_MAX) return { now, keep: false, to: TILT_BAND[1] }
  return { now, keep: true, to: now }
}

/** + is turned in. Straight, or a little in for narrow shoulders; never out. B (MyVeloFit hood guide 2021). */
export function hoodCheck(now?: number): DetailCheck {
  if (now === undefined) return { keep: false, to: 0 }
  if (now < 0) return { now, keep: false, to: 0 }
  if (now > HOOD_IN_MAX) return { now, keep: false, to: HOOD_IN_MAX }
  return { now, keep: true, to: now }
}
