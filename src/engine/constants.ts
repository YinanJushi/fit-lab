// Every empirical parameter lives here, each with its source. Grades:
//   A = peer-reviewed study or published formula
//   B = practitioner / fitting-industry guidance (several sources agree)
//   S = product standard or algorithm setting (not a body rule)
// Full citations: RESEARCH.md.
import type { Flexibility } from './types'

// ---- Saddle height -------------------------------------------------------------
/** LeMond: saddle height = 0.883 × inseam, BB centre -> saddle top along the seat tube. A (LeMond & Gordis 1987; Peveler et al. 2005) */
export const LEMOND_FACTOR = 0.883
/** Hamley: 109 % of inseam, pedal spindle (crank in line with seat tube) -> saddle top. A (Hamley & Thomas 1967) */
export const HAMLEY_FACTOR = 1.09
/** The two formulas agree within this (mm) for the medium leg lengths both were made for. S */
export const FORMULA_AGREE = 10
/** Crank length the LeMond formula was derived with. A */
export const REFERENCE_CRANK = 172.5
/** Static knee flexion to check at the bottom of the stroke (°). A (Holmes et al. 1994; Peveler 2008) */
export const KNEE_FLEXION_STATIC: [number, number] = [25, 35]
/** Knee flexion at the bottom of the stroke WHILE PEDALLING (°), as read from side-on video. Dynamic angles run larger
 *  than static ones (pelvic rock, ankle drop), so the static band does not apply to video. B (Ferrer-Roca et al.,
 *  ISBS 2011, 2D video, citing Price & Donne 1997: 30–40°; Bini & Hume 2019 review: 30–40° high, 33–43° low intensity) */
export const KNEE_FLEXION_DYNAMIC: [number, number] = [30, 40]
/** How far (°) outside a band a markerless video reading must be before it is acted on. Single-camera MediaPipe
 *  knee angles carry errors of the order of 15° RMSE across tasks (Yue et al., JMIR Rehabil Assist Technol 2026),
 *  largest at deep flexion; 10° near full extension is our judgement. S */
export const VIDEO_ANGLE_MARGIN = 10
/** Less than this out of a range is no step of its own, mm: nobody measures a saddle or a cleat that closely. S */
export const WORTH = 3
/** Largest single saddle change before advising staged adjustment. B (common fitter advice: ≤5 mm steps) */
export const SADDLE_STEP_LIMIT = 10
/** One saddle-height change at a time, then ride before the next. B (common fitter advice: ≤5 mm steps; see the note shown with every saddle height) */
export const SADDLE_STEP = 5

// ---- Body segment proportions (fraction of standing height) ------------------
/** Drillis & Contini 1966, as tabulated in Winter, Biomechanics and Motor Control of Human Movement. A */
export const SEGMENT = {
  thigh: 0.245, // hip joint -> knee
  shank: 0.246, // knee -> ankle
  ankleHeight: 0.039, // ankle -> sole
  upperArm: 0.186, // shoulder -> elbow
  forearm: 0.146, // elbow -> wrist
  hand: 0.108, // wrist -> fingertip
}
/** Standing height of the hip joint (greater trochanter) as a fraction of stature. A (Drillis & Contini 1966, via Winter) */
export const SEGMENT_HIP_HEIGHT = 0.53
/** Average tape measurements ÷ stature: ANSUR II, 6,068 adults measured by trained staff (Gordon et al. 2014). A */
export const TAPE_MEAN = { inseam: 0.481, torso: 0.305, arm: 0.397 }
/** The same average person in the segment table's joint-to-joint lengths (Drillis & Contini): trunk = shoulder
 *  0.818 H − hip 0.530 H; arm to the centre of the fist. A tape runs between bony points, so it reads longer;
 *  a rider's own tape figure is scaled by the ratio of the two averages before it enters the model. A / S (the scaling) */
export const JOINT_MEAN = { torso: 0.288, arm: SEGMENT.upperArm + SEGMENT.forearm + SEGMENT.hand / 2 }
/** Elbow flexion on the hoods (°). B (Burt 2014: 20–30°; measured mean 19 ± 8° in a 2021 study). 25 is the middle of
 *  Burt's band; chosen with the shoulder angles by checking against makers' stock stems (calibration.test.ts). */
export const ELBOW_FLEXION = 25
/** Elbow bend band used to check a photo (°). B (Burt 2014: 20–30°; 2021 study 19 ± 8°), widened to 15 at the low end */
export const ELBOW_FLEXION_RANGE: [number, number] = [15, 30]

// ---- Position limits ------------------------------------------------------------
/** Saddle-top-to-bar-centre drop allowed per flexibility level, as a fraction of saddle height (BB to top).
 *  A for the figures: 50 well-trained riders on their own pain-free set-ups measured 13.0 ± 3.6 % (range
 *  1.7–21.5 %), and hamstring flexibility predicted it (Holliday & Swart 2021). S for the mapping: touching
 *  the toes was average in that group, so for the race goals that level gets the mean and each level
 *  one SD; the stiffest level gets two SD less for every goal, as comfort does. (It had three, 2 % of saddle
 *  height or 16 mm: the very end of the range, which called for a flat-bar position on every road bike.) */
export const DROP_MEAN = 0.13
export const DROP_SD = 0.036
const drop = (sd: number) => DROP_MEAN + sd * DROP_SD
export const MAX_DROP_RACE: Record<Flexibility, number> = { 0: drop(-2), 1: drop(-1), 2: drop(0), 3: drop(1) }
/** Where the bar sits differs between riders of one build by this much fore and aft, as a share of stature; up and
 *  down by DROP_SD of the saddle height. A for the figures (the same 50 riders: reach 35.9 ± 1.2 % of stature). S for
 *  the use: anywhere within one SD of the model's point is as right as the point itself. */
export const REACH_SD = 0.012
/** Everyone else sits half an SD higher than those trained racers: with that, an average rider's makers'-standard
 *  endurance bike (stock stem, 20 mm of spacers) needs no change (calibration.test.ts). S */
export const MAX_DROP_EVERYDAY: Record<Flexibility, number> = { 0: drop(-2), 1: drop(-1.5), 2: drop(-0.5), 3: drop(0.5) }
/** Comfort: two SD above the mean rider, the high end of what was measured. S mapping of the same figures */
export const MAX_DROP_COMFORT = drop(-2)
/** Closed hip angle (torso vs thigh at top of stroke) should stay above this (°). B (below ~45° restricts breathing; Pedalyze, bikefittr) */
export const MIN_HIP_ANGLE = 45
/** Most upright torso angle we try before giving up (°). S */
export const MAX_TORSO_ANGLE = 70

// ---- Equipment and solver --------------------------------------------------------
/** Seatpost setback options (mm) and saddle-rail adjustment range. S (common products) */
export const SEATPOST_SETBACKS = [0, 20, 25]
export const RAIL_RANGE = 15
/** Saddle nose behind the BB ÷ saddle height (BB to top): 10.3 ± 2.3 % in 50 well-trained men on their own
 *  pain-free set-ups. A (Holliday & Swart 2021, Sports Med Health Sci, doi:10.1016/j.smhs.2021.02.007) */
export const NOSE_SETBACK = 0.103
export const NOSE_SETBACK_SD = 0.023
/** Horizontal distance from saddle centre to the forward pedal axle in 34 recreational riders' preferred
 *  position (cm): 0.421·height + 0.278·(saddle height + crank) − 0.509·inseam + 0.068·foot − 21.960.
 *  R² 0.84, RMSE 0.96 cm. A (Encarnación-Martínez et al. 2025, Sci Rep, doi:10.1038/s41598-025-09649-w) */
export const SETBACK_MODEL = { height: 0.421, saddle: 0.278, inseam: -0.509, foot: 0.068, constant: -21.96 }
/** Ball of the foot to heel ÷ stature: 0.7 of a 0.152 H foot. A (Drillis & Contini) / S; moves the result < 1 mm per cm of foot */
export const BALL_TO_HEEL = 0.106
/** Most a single first step may lift the bar (mm): flipping a steep stem moves it 5 cm or more at once. S */
export const MAX_BAR_RISE = 30
/** Half the stem's clamp height, added to the spacer stack (stems clamp ~40 mm of steerer). S */
export const STEM_HALF_CLAMP = 20
/** Bar reach assumed when the user gave none (typical compact road bar 75–85 mm). S */
export const DEFAULT_BAR_REACH = 80
/** Saddle length (mm) for placing the nose, which pro fit reports measure reach and setback to.
 *  S (common products: classic road saddles ~270–280 mm, short-nose saddles ~240–250 mm). */
export const SADDLE_LENGTHS = { regular: 275, short: 245 } as const
/** Bar centre to bar top: half a 31.8 mm clamp diameter. Pro reports measure drop to the bar top. S */
export const BAR_TOP = 16
/** Where a hand on the hoods sits relative to the bar's reach point: forward along the lever
 *  body and up on top of it (mm). S (fitters report riders sit ~25 mm ahead of the bar on the
 *  hoods and that hood placement alone moves reach ~20 mm; cross-checked against the 100–110 mm
 *  stems makers fit to size 56 / M for 175–180 cm riders). */
export const HOOD_FORWARD = 25
export const HOOD_UP = 30

export const STEM_LENGTHS = [60, 70, 80, 90, 100, 110, 120, 130, 140]
export const STEM_ANGLES = [-17, -10, -6, 0, 6, 10, 17]
/** Stems this steep are special parts (°). S */
export const STEEP = 17
export const SPACER_STACKS = [0, 5, 10, 15, 20, 25, 30, 35, 40]
export const STEM_MIN = 60
export const STEM_MAX = 140
export const SPACER_MIN = 0
export const SPACER_MAX = 40
/** Solver settings. S */
export const PREFERRED_MAX_ANGLE = 6
export const TIE_TOLERANCE = 3
export const MISMATCH_ERROR = 15

// ---- Bars and cranks ---------------------------------------------------------------
/** Bar width ≈ acromion-to-acromion width, in 20 mm market steps. B (Competitive Cyclist; Phil Burt) */
export const BAR_WIDTH_STEP = 20
export const BAR_WIDTH_MIN = 360
export const BAR_WIDTH_MAX = 460
/** Crank ≈ 20 % of leg (inseam) length. A (Martin & Spirduso 2001), but the 2024 systematic review
 *  (Husband et al.) finds no clear recommendation, so it is shown as a reference only. */
export const CRANK_INSEAM_RATIO = 0.2
export const CRANK_SIZES = [160, 165, 170, 172.5, 175]

// ---- Adaptive riding ----------------------------------------------------------------
/** Back, neck, grip or joint limits use the comfort profile's upright torso (≥50°) and the low end
 *  of the 80–100° shoulder range. B (same sources as the profiles) */
export const ADAPT_MIN_TORSO = 50
export const ADAPT_SHOULDER_ANGLE = 80
/** Low end of the 80–100° shoulder-angle band; used when bars are raised for flexibility. B (same sources as the profiles) */
export const MIN_SHOULDER_ANGLE = 80

/** Sanity range for inseam / height. S (from the project brief, only triggers a re-measure prompt) */
export const INSEAM_RATIO_RANGE: [number, number] = [0.4, 0.52]
