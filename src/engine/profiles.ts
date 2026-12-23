// One entry per rider profile. Sources in RESEARCH.md.
//
// Evidence grades:
//   A = peer-reviewed / published formula
//   B = practitioner guidance (fitters, clinics) that several sources agree on
//   S = solver preference (only breaks ties between equally good stem/spacer choices)
import { MAX_DROP_COMFORT } from './constants'
import type { Goal } from './types'

export type Evidence = 'A' | 'B' | 'S'

export interface Profile {
  /** torso angle to horizontal (°); midpoint used. B: fitness 40–50, race/TT 30–45, upright riders above 50 */
  torsoAngle: [number, number]
  /** angle between torso and arm (°). B: 80–100 centred on 90; recreational 80–90, road 90–100.
   *  Fit Lab uses the lower half of the band (80 / 83 / 86 / 88), set by checking an average rider against
   *  makers' stock stems and size charts (calibration.test.ts); aero follows race, no chart covers it. */
  shoulderAngle: number
  /** preferred spacer stack and stem length, used only to break near-ties. S */
  preferredSpacers: [number, number]
  preferredStem: [number, number]
  /** largest saddle-to-bar drop the goal itself allows, as a fraction of saddle height, on top of the flexibility limit */
  maxDrop?: number
  /** smallest saddle-to-bar drop for the goal (mm): comfort bars sit level with the saddle or lower.
   *  B: recreational 0–3 cm (Competitive Cyclist fit FAQ) */
  minDrop?: number
  /** stem angle of an everyday cockpit for this goal, used to say how far a frame is off. S
   *  (comfort bikes usually ship with rising stems; the others with −6°) */
  everydayStemAngle?: number
  /** how much narrower than shoulder width the bars go (mm). B: aero riders go "slightly narrower" (one 20 mm size) */
  barNarrowing: number
  evidence: { saddle: Evidence; position: Evidence; cockpit: Evidence }
}

export const PROFILES: Record<Goal, Profile> = {
  comfort: {
    torsoAngle: [50, 55],
    maxDrop: MAX_DROP_COMFORT,
    minDrop: 15,
    everydayStemAngle: 6,
    shoulderAngle: 80,
    preferredSpacers: [20, 35],
    preferredStem: [70, 100],
    barNarrowing: 0,
    evidence: { saddle: 'A', position: 'B', cockpit: 'S' },
  },
  endurance: {
    torsoAngle: [40, 50],
    shoulderAngle: 83,
    preferredSpacers: [10, 25],
    preferredStem: [80, 120],
    barNarrowing: 0,
    evidence: { saddle: 'A', position: 'B', cockpit: 'S' },
  },
  race: {
    torsoAngle: [35, 45],
    shoulderAngle: 86,
    preferredSpacers: [5, 20],
    preferredStem: [90, 120],
    barNarrowing: 0,
    evidence: { saddle: 'A', position: 'B', cockpit: 'S' },
  },
  aero: {
    // 30–35° is a drops / TT-bar torso. Fit Lab sets riders up on the hoods, so aero takes the low
    // end of the race band instead. B (same sources; TT figures belong to the drops)
    torsoAngle: [35, 38],
    shoulderAngle: 88,
    preferredSpacers: [0, 15],
    preferredStem: [100, 130],
    barNarrowing: 20,
    evidence: { saddle: 'A', position: 'B', cockpit: 'S' },
  },
}
