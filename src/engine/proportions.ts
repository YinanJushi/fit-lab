// Is a body measurement plausible for this height? Ranges are the 0.5th–99.5th percentiles of each
// measurement divided by stature in ANSUR II (US Army anthropometric survey 2012, 4,082 men and
// 1,986 women, measured by trained staff; Gordon et al. 2014, NATICK/TR-15/007; public data from
// Penn State OpenLab). Grade A. A value outside is not wrong, only rare: the rider is asked to
// measure again, never blocked.
//
// How the app's measurements map onto ANSUR II:
//   inseam         crotch height
//   torso          acromial height − trochanterion height
//   arm            acromion–radiale + radiale–stylion + ½ hand length (to the centre of the fist)
//   shoulderWidth  biacromial breadth

import { TAPE_MEAN } from './constants'

export type BodyKey = 'inseam' | 'torso' | 'arm' | 'shoulderWidth'

/** measurement ÷ stature, [0.5th, 99.5th] percentile, men and women together (n = 6,068). A */
export const BODY_RATIO: Record<BodyKey, [number, number]> = {
  inseam: [0.445, 0.522],
  torso: [0.262, 0.344],
  arm: [0.370, 0.429],
  shoulderWidth: [0.202, 0.261],
}

/**
 * Average measurement ÷ stature for a rider who leaves it out: what a tape would read on the average person
 * in the same survey, so a blank box and an average measurement give the same fit. Using an average in
 * place of a measurement is our choice (S), and the report says so.
 */
export const BODY_MEAN = { torso: TAPE_MEAN.torso, arm: TAPE_MEAN.arm, shoulderWidth: 0.23 } as const
export type EstimatedKey = keyof typeof BODY_MEAN

/**
 * A measurement the rider left out (mm). The shoulder stands at the same height whatever the legs do, so
 * a rider with longer legs than average (0.481 H) gets a torso shorter by the same amount
 * (S), never below the ANSUR II band.
 */
export function estimateBody(key: EstimatedKey, heightMm: number, inseamMm: number): number {
  const ratio = key === 'torso' ? Math.min(BODY_RATIO.torso[1], Math.max(BODY_RATIO.torso[0], BODY_MEAN.torso + TAPE_MEAN.inseam - inseamMm / heightMm)) : BODY_MEAN[key]
  return Math.round(ratio * heightMm)
}

/** Stature range of the same people, mm. */
export const HEIGHT_RANGE: [number, number] = [1409, 1993]

export type ProportionCheck =
  | { kind: 'ok' }
  /** the number fits if it was typed in cm (×10) or inches (×25.4), or in mm into a cm box (÷10) */
  | { kind: 'unit'; unit: 'cm' | 'in' | 'mm'; mm: number }
  /** rare for this height: expected range in mm, and how far outside (mm, + = longer) */
  | { kind: 'odd'; lo: number; hi: number; off: number }

const inside = (v: number, [lo, hi]: [number, number]) => v >= lo && v <= hi

/** A unit slip: the figure only makes sense in cm or inches. */
function unitSlip(v: number, band: [number, number]): ProportionCheck | null {
  if (inside(v, band)) return null
  if (inside(v * 10, band)) return { kind: 'unit', unit: 'cm', mm: Math.round(v * 10) }
  if (inside(v * 25.4, band)) return { kind: 'unit', unit: 'in', mm: Math.round(v * 25.4) }
  if (inside(v / 10, band)) return { kind: 'unit', unit: 'mm', mm: Math.round(v / 10) }
  return null
}

export function checkHeight(heightMm: number): ProportionCheck {
  // a little wider than the survey: children and very tall riders use the app too
  const band: [number, number] = [1300, 2150]
  return unitSlip(heightMm, band) ?? { kind: 'ok' }
}

export function checkProportion(key: BodyKey, valueMm: number, heightMm: number): ProportionCheck {
  const [rlo, rhi] = BODY_RATIO[key]
  const band: [number, number] = [rlo * heightMm, rhi * heightMm]
  if (inside(valueMm, band)) return { kind: 'ok' }
  const slip = unitSlip(valueMm, band)
  if (slip) return slip
  const lo = Math.round(band[0])
  const hi = Math.round(band[1])
  return { kind: 'odd', lo, hi, off: Math.round(valueMm < lo ? valueMm - lo : valueMm - hi) }
}
