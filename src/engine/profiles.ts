// One entry per rider profile. Sources in RESEARCH.md.
//
// Evidence grades:
//   A = peer-reviewed / published formula
//   B = practitioner guidance (fitters, clinics) that several sources agree on
//   S = solver preference (only breaks ties between equally good stem/spacer choices)
import type { Goal } from './types'

export type Evidence = 'A' | 'B' | 'S'

export interface Profile {
  /** torso angle to horizontal (°); midpoint used. B: fitness 40–50, race/TT 30–45, upright riders above 50 */
  torsoAngle: [number, number]
  /** angle between torso and arm (°). B: 80–100 centred on 90; recreational 80–90, road 90–100 */
  shoulderAngle: number
  /** preferred spacer stack and stem length, used only to break near-ties. S */
  preferredSpacers: [number, number]
  preferredStem: [number, number]
  /** how much narrower than shoulder width the bars go (mm). B: aero riders go "slightly narrower" (one 20 mm size) */
  barNarrowing: number
  evidence: { saddle: Evidence; position: Evidence; cockpit: Evidence }
}

export const PROFILES: Record<Goal, Profile> = {
  comfort: {
    torsoAngle: [50, 55],
    shoulderAngle: 85,
    preferredSpacers: [20, 35],
    preferredStem: [70, 100],
    barNarrowing: 0,
    evidence: { saddle: 'A', position: 'B', cockpit: 'S' },
  },
  endurance: {
    torsoAngle: [40, 50],
    shoulderAngle: 90,
    preferredSpacers: [10, 25],
    preferredStem: [80, 110],
    barNarrowing: 0,
    evidence: { saddle: 'A', position: 'B', cockpit: 'S' },
  },
  race: {
    torsoAngle: [35, 45],
    shoulderAngle: 95,
    preferredSpacers: [5, 20],
    preferredStem: [90, 120],
    barNarrowing: 0,
    evidence: { saddle: 'A', position: 'B', cockpit: 'S' },
  },
  aero: {
    torsoAngle: [30, 35],
    shoulderAngle: 95,
    preferredSpacers: [0, 15],
    preferredStem: [100, 130],
    barNarrowing: 20,
    evidence: { saddle: 'A', position: 'B', cockpit: 'S' },
  },
}
