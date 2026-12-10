// Post-ride feedback: what a rider feels -> which part to change first, and by how much.
// Grade B for every rule: the sources are narrative reviews and one non-randomised study, and a
// systematic review (Bini & Flores Bini 2018) finds the evidence on knee pain factors limited and
// retrospective. They are good starting points, not proven treatments.
// Sources (full citations in RESEARCH.md):
//   asplund = Asplund & St Pierre 2004, "Knee pain and bicycling: fitting concepts for clinicians", Phys Sportsmed
//   silberman = Silberman 2013, "Bicycling injuries", Curr Sports Med Rep
//   salai = Salai et al. 1999, saddle angle and low back pain, Br J Sports Med
//   patterson = Patterson et al. 2003, ulnar and median nerve palsy in long-distance cyclists, Am J Sports Med

export type Symptom =
  | 'knee_front'
  | 'knee_back'
  | 'knee_side'
  | 'hip_rock'
  | 'saddle_numb'
  | 'hand_numb'
  | 'neck_shoulder'
  | 'low_back'
  | 'foot_numb'

export type SourceKey = 'asplund' | 'silberman' | 'salai' | 'patterson'

export interface SymptomRule {
  symptom: Symptom
  /** likely causes, most likely first; each is an i18n key suffix */
  fixes: string[]
  sources: SourceKey[]
  grade: 'B'
}

export const SYMPTOMS: SymptomRule[] = [
  { symptom: 'knee_front', fixes: ['saddle_up', 'saddle_back', 'crank_shorter'], sources: ['asplund', 'silberman'], grade: 'B' },
  { symptom: 'knee_back', fixes: ['saddle_down', 'saddle_forward'], sources: ['asplund', 'silberman'], grade: 'B' },
  { symptom: 'knee_side', fixes: ['cleat_float', 'stance_width', 'saddle_down_lateral'], sources: ['asplund', 'silberman'], grade: 'B' },
  { symptom: 'hip_rock', fixes: ['saddle_down_rock'], sources: ['asplund'], grade: 'B' },
  { symptom: 'saddle_numb', fixes: ['saddle_level', 'saddle_not_high', 'saddle_shape'], sources: ['silberman'], grade: 'B' },
  { symptom: 'hand_numb', fixes: ['less_weight_hands', 'move_hands', 'gloves'], sources: ['patterson', 'silberman'], grade: 'B' },
  { symptom: 'neck_shoulder', fixes: ['reach_shorter', 'bars_higher'], sources: ['silberman'], grade: 'B' },
  { symptom: 'low_back', fixes: ['bars_higher', 'saddle_nose_down'], sources: ['salai', 'silberman'], grade: 'B' },
  { symptom: 'foot_numb', fixes: ['cleat_back', 'shoes_looser'], sources: ['silberman'], grade: 'B' },
]

/** Fixed DOI links (PubMed IDs checked through NCBI E-utilities, Dec 2026). */
export const SOURCE_URL: Record<SourceKey, string> = {
  asplund: 'https://doi.org/10.3810/psm.2004.04.201', // PMID 20086406
  silberman: 'https://doi.org/10.1249/JSR.0b013e3182a4bab7', // PMID 24030309
  salai: 'https://doi.org/10.1136/bjsm.33.6.398', // PMID 10597848
  patterson: 'https://doi.org/10.1177/03635465030310041801', // PMID 12860549
}

/** Rules for the ticked symptoms, in the order of SYMPTOMS. */
export function adviceFor(picked: Symptom[]): SymptomRule[] {
  return SYMPTOMS.filter((r) => picked.includes(r.symptom))
}

/** Two symptoms that pull the saddle opposite ways mean the rider should not change it blindly. */
export function conflicting(picked: Symptom[]): boolean {
  return picked.includes('knee_front') && (picked.includes('knee_back') || picked.includes('hip_rock'))
}
