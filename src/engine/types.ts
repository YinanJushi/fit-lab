// All lengths mm, angles degrees. Coordinates: origin = bottom bracket, x forward, y up.

export type Goal = 'comfort' | 'endurance' | 'race' | 'aero'
/** 0 = cannot reach ankles, 1 = touches ankles, 2 = touches toes, 3 = past toes */
export type Flexibility = 0 | 1 | 2 | 3

export interface Point {
  x: number
  y: number
}

export interface BodyData {
  height: number
  inseam: number
  torso: number // greater trochanter -> acromion
  arm: number // acromion -> centre of closed fist
  shoulderWidth: number
  /** 1.5 = an average rider, for picking a frame size (sizing.ts) */
  flexibility: Flexibility | 1.5
}

export interface FrameGeometry {
  stack: number
  reach: number
  hta: number
  sta: number
}

export interface CurrentSetup {
  stemLength?: number
  stemAngle?: number
  spacers?: number
  barReach?: number
  crankLength?: number
  saddleHeight?: number
  /** setback of the seatpost on the bike now, so the rail figure is for that post */
  seatpostSetback?: number
  /** saddle length, to place its nose for the pro-report measurements */
  saddleLength?: number
  /** how far the saddle's nose sits behind the crank's centre, mm (minus = ahead of it) */
  saddleBack?: number
  /** rides with cleats; not set = not asked */
  clip?: boolean
  /** EU shoe size, one that is in the right row of the cleat table */
  shoe?: number
  /** how far the joint of the big toe sits ahead of the pedal's axle, mm (minus = behind it) */
  ball?: number
  /** degrees the saddle's nose points down (minus = up) */
  saddleTilt?: number
  /** degrees the brake hoods point inwards (minus = outwards) */
  hoodTurn?: number
}

/**
 * Optional adjustments for riders whose body works differently. All grade C: general
 * practitioner guidance (经验值，待验证), not a clinical prescription.
 */
export interface Adaptations {
  /** the shorter leg is this many mm shorter (0 = none): guidance only, no shim number */
  legLengthDiff?: number
  /** limited knee or hip bending: more upright, crank advice */
  limitedFlexion?: boolean
  /** back, neck or trunk limits: more upright */
  uprightBack?: boolean
  /** reduced grip, arm or hand function: weight off the hands */
  reducedUpperLimb?: boolean
  /** rides with a prosthesis */
  prosthesis?: boolean
  /** balance or stability comes first: notes only */
  stability?: boolean
}

export interface FitInput {
  body: BodyData
  goal: Goal
  frame: FrameGeometry
  current?: CurrentSetup
  adapt?: Adaptations
  /**
   * Hand position on the hoods (BB origin) copied from a bike the rider already finds comfortable.
   * When given, the cockpit is solved for it instead of the body model's target: a position the rider
   * has actually ridden beats an estimate from body proportions (see referenceHands).
   */
  handsTarget?: Point
}

export interface CockpitParams {
  stemLength: number
  stemAngle: number
  spacers: number
}

export type WarningCode =
  | 'frame_too_large'
  | 'frame_too_small'
  | 'flexibility_limited'
  | 'drop_capped'
  | 'saddle_change_large'
  | 'rail_out_of_range'
  | 'rail_out_no_post'
  | 'inseam_ratio'
  | 'adapt_upright'
  | 'hip_angle_limited'
  /** ordinary parts on the right frame leave the bars lower, higher, nearer or further than the body would like */
  | 'bars_low' | 'bars_high' | 'bars_near' | 'bars_far'

export interface FitWarning {
  code: WarningCode
  params?: Record<string, number | string>
}

export type FrameMismatch = 'too_large' | 'too_small' | null

export interface CockpitSolution extends CockpitParams {
  hands: Point
  error: number
  residual: Point // target - achieved
  hitBoundary: boolean
}

export interface Comparison {
  key: string
  current: number
  recommended: number
  delta: number
}

export interface FitResult {
  saddleHeight: number
  saddleSetback: number // total rearward shift vs. frame seat-tube line (negative = forward)
  seatpostSetback: number // 0 / 20 / 25
  railOffset: number // rearward from rail centre (negative = forward)
  /** true when seatpostSetback is the rider's own post, not one picked for them */
  seatpostOwn: boolean
  /** own post only: a post that brings the rail back in range, when theirs cannot */
  seatpostSuggested: number | null
  /** rail figure once the suggested post is fitted */
  railWithSuggested: number | null
  /** the crank the saddle height was worked out for */
  crankUsed: number
  /** true when the rider gave their crank length; false = REFERENCE_CRANK assumed */
  crankGiven: boolean
  stemLength: number
  stemAngle: number
  spacers: number
  barWidth: number
  crankLength: number
  frameMismatch: FrameMismatch
  /** distance (mm) between the hand position the frame can give and the wanted one */
  cockpitError: number
  /** how much the frame's stack / reach would have to change (mm, rounded to 5) for the wanted
   *  hands to be reached with an everyday cockpit (mid-length stem, −6°, a few spacers) */
  frameChange: { stack: number; reach: number }
  /** saddle top and hand position relative to the bottom bracket (mm, x forward, y up) — the
   *  coordinates fitters use to move a position from one bike to another */
  coords: { saddle: Point; hands: Point; bar: Point }
  /** the cockpit search got the hands within MISMATCH_ERROR of the target (stem figures are usable,
   *  even if a frameMismatch says they sit at the edge of the stock range) */
  reachable: boolean
  /** LeMond and Hamley heights for the same crank; `saddleHeight` is the lower one */
  saddleFormulas: [number, number]
  /** effective seat-tube angle of the saddle's fore-aft place (the middle of two measured groups of riders) */
  effectiveSta: number
  /** closed hip angle at the top of the stroke (°) */
  hipAngle: number
  /** saddle-to-hand drop the rider's flexibility allows (mm) */
  drop: number
  torsoAngle: number
  warnings: FitWarning[]
  notes: string[]
  comparison: Comparison[]
  /** joint / contact points for drawing */
  geometry: {
    saddle: Point
    hip: Point
    shoulder: Point
    targetHands: Point
    hands: Point
    stemClamp: Point
    headTop: Point
  }
}
