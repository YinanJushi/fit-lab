// Post-ride feedback: what a rider feels -> which part to change first, and by how much.
// Every rule comes from a clinical / bike-fit review (grade A) or repeated fitter advice (B).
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
  grade: 'A' | 'B'
}

export const SYMPTOMS: SymptomRule[] = [
  { symptom: 'knee_front', fixes: ['saddle_up', 'saddle_back', 'crank_shorter'], sources: ['asplund', 'silberman'], grade: 'A' },
  { symptom: 'knee_back', fixes: ['saddle_down', 'saddle_forward'], sources: ['asplund', 'silberman'], grade: 'A' },
  { symptom: 'knee_side', fixes: ['cleat_float', 'stance_width', 'saddle_down_lateral'], sources: ['asplund', 'silberman'], grade: 'A' },
  { symptom: 'hip_rock', fixes: ['saddle_down_rock'], sources: ['asplund'], grade: 'A' },
  { symptom: 'saddle_numb', fixes: ['saddle_level', 'saddle_not_high', 'saddle_shape'], sources: ['silberman'], grade: 'A' },
  { symptom: 'hand_numb', fixes: ['less_weight_hands', 'move_hands', 'gloves'], sources: ['patterson', 'silberman'], grade: 'A' },
  { symptom: 'neck_shoulder', fixes: ['reach_shorter', 'bars_higher'], sources: ['silberman'], grade: 'A' },
  { symptom: 'low_back', fixes: ['bars_higher', 'saddle_nose_down'], sources: ['salai', 'silberman'], grade: 'A' },
  { symptom: 'foot_numb', fixes: ['cleat_back', 'shoes_looser'], sources: ['silberman'], grade: 'A' },
]

export const SOURCE_URL: Record<SourceKey, string> = {
  asplund: 'https://pubmed.ncbi.nlm.nih.gov/?term=Asplund+St+Pierre+knee+pain+and+bicycling+fitting+concepts',
  silberman: 'https://pubmed.ncbi.nlm.nih.gov/?term=Silberman+bicycling+injuries+Curr+Sports+Med+Rep+2013',
  salai: 'https://pubmed.ncbi.nlm.nih.gov/?term=Salai+saddle+angle+low+back+pain+recreational+bicyclists',
  patterson: 'https://pubmed.ncbi.nlm.nih.gov/?term=Patterson+ulnar+median+nerve+palsy+long-distance+cyclists',
}

/** Rules for the ticked symptoms, in the order of SYMPTOMS. */
export function adviceFor(picked: Symptom[]): SymptomRule[] {
  return SYMPTOMS.filter((r) => picked.includes(r.symptom))
}

/** Two symptoms that pull the saddle opposite ways mean the rider should not change it blindly. */
export function conflicting(picked: Symptom[]): boolean {
  return picked.includes('knee_front') && (picked.includes('knee_back') || picked.includes('hip_rock'))
}
