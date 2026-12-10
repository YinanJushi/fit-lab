# Where every number comes from

Grades: **A** peer-reviewed study or published formula · **B** fitting-industry guidance that several sources agree on · **S** product standard or solver setting (not a rule about the body).

The big picture first. The 2024 systematic review by Husband et al. screened 16,578 studies and kept 47. None was rated good quality. It found consensus only on saddle height, and "no clear recommendations for crank length, handlebar height, Q factor or cleat position". So no app can give a study-backed formula for every part. Fit Lab labels each value with its grade instead of hiding that.

| Item | Code | Grade | Value | Source |
|---|---|---|---|---|
| Saddle height | `saddle.ts`, `LEMOND_FACTOR` | A | 0.883 × inseam, BB centre to saddle top; +1 mm per mm of crank shorter than 172.5 | LeMond & Gordis 1987. Peveler et al. 2005 found no significant difference from Hamley (p = 0.917). [Record](https://www.researchgate.net/publication/242268296_Comparing_methods_for_setting_saddle_height_in_trained_cyclists) |
| Second saddle formula | `HAMLEY_FACTOR` | A | 1.09 × inseam from the pedal spindle, so 1.09 × inseam − crank from the BB | Hamley & Thomas 1967 |
| Knee check | `KNEE_FLEXION_STATIC` | A | 25–35° static knee bend at the bottom of the stroke (30–40° dynamic) | Holmes et al. 1994; Peveler 2005/2008: 109 % fell outside 25–35° in 63 % of riders; Ferrer-Roca et al. 2012, J Strength Cond Res 26(11): 3025–3029 |
| Saddle fore-aft | `kopsSta` | B | Knee over pedal spindle with the crank level | Traditional fitter method; no empirical validation ([Cycling Weekly](https://www.cyclingweekly.com/fitness/bike-fit/just-how-important-is-saddle-setback-plus-how-to-tell-if-yours-is-too-far-forwards-or-backwards), [JSC setback study](https://www.jsc-journal.com/index.php/JSC/article/view/213)). Husband 2024: fore-aft changes hip and trunk angle |
| Leg and arm segment lengths | `SEGMENT` | A | Thigh 0.245 H, shank 0.246 H, ankle height 0.039 H, upper arm 0.186 H, forearm 0.146 H, hand 0.108 H | Drillis & Contini 1966, tabulated in Winter, *Biomechanics and Motor Control of Human Movement* |
| Elbow bend on the hoods | `ELBOW_FLEXION` | B | 20° | Burt 2014: 20–30° on the hoods; a 2021 study measured 19 ± 8° ([review table](https://pmc.ncbi.nlm.nih.gov/articles/PMC9219349)) |
| Torso angle by goal | `profiles.ts` | B | Comfort 50–55°, endurance 40–50°, race 35–45°, aero 30–35° | Fitness riders 40–50°, TT 30–45°, recreational riders more upright ([ACE PT](https://ace-pt.org/proper-bicycle-sizing/), [Pedalyze](https://pedalyze.bike/en/guides/road-bike-fit-angles), [bikefittr](https://www.bikefittr.com/blog/posts/road-bike-fitting/road-bike-fit-measurements)) |
| Shoulder angle | `profiles.ts` | B | Comfort 85°, endurance 90°, race and aero 95° | 80–100° centred on 90°; recreational 80–90°, road 90–100° (fitting guides above, clinic brochure) |
| Drop by flexibility | `MAX_DROP_BY_FLEXIBILITY` | B | 0 / 30 / 50 mm / open-ended | Recreational 0–3 cm, performance 3–7+ cm ([Competitive Cyclist FAQ](https://www.competitivecyclist.com/bulletin/bike-fit-faq)); hamstring flexibility predicts handlebar drop, p = 0.01 ([2021 study](https://www.researchgate.net/publication/349871968_Anthropometrics_flexibility_and_training_history_as_determinants_for_bicycle_configuration)). Spreading the four levels over that range is our mapping |
| Hip angle limit | `MIN_HIP_ANGLE` | B | ≥ 45° | Below about 45° restricts breathing (Pedalyze); TT fits around 45° |
| Stem, angle, spacers | `cockpit.ts` | S | Search all stock combinations for the hand position closest to the target | No formula exists. Online calculators use frame stack/reach plus a target position, with coefficients that disagree ([overview](https://www.theproscloset.com/blogs/news/whats-the-best-bike-fit-calculator)) |
| Bar width | `recommendBarWidth` | B | ≈ acromion-to-acromion width, 20 mm steps; aero one size narrower | [Competitive Cyclist](https://www.competitivecyclist.com/bulletin/how-to-choose-and-set-handlebar-width-and-hood-angle-comfort-and-control-checklist); Phil Burt ([Cycling Weekly](https://www.cyclingweekly.com/products/tech-question-were-used-to-racers-on-narrow-bars-but-are-they-more-comfortable-too)) |
| Crank length | `CRANK_INSEAM_RATIO` | A, disputed | 0.20 × inseam, nearest stock size | Martin & Spirduso 2001 (~20 % of leg length for maximal power); Husband et al. 2024: no clear recommendation |
| Leg length difference | notes only | B | No number: move the cleat first, shim only a confirmed structural difference | [BikeRadar](https://bikeradar.com/advice/fitness-and-training/how-to-deal-with-different-length-legs); fitter practice. No published shim formula |
| Upright options (back, grip, joint limits) | `ADAPT_*` | B | Torso ≥ 50° (comfort range), shoulder 80° (low end of range) | Same sources as the profiles |
| Hand on the hoods | `HOOD_FORWARD`, `HOOD_UP` | S | 25 mm ahead of and 30 mm above the bar's reach point | Riders on the hoods sit about an inch ahead of the bar ([Bike Forums](https://www.bikeforums.net/23258528-post29.html)); hood placement alone moves reach ~20 mm ([road.cc](https://road.cc/content/feature/why-your-bike-doesnt-fit-312971)). Checked against the 100–110 mm stems makers fit to size 56 / M for 175–180 cm riders. Before this offset the solver asked for a 140 mm stem on that bike (bug found in an outside review, Dec 2026) |
| Saddle range shown | `Result.tsx` | A | Between LeMond and Hamley, ± 0.883 × 10 mm | Slope of the LeMond formula: a 1 cm inseam error moves the saddle ≈ 9 mm |
| Post-ride feedback | `symptoms.ts` | A | Front knee → saddle up / back; rear knee or rocking hips → saddle down; side of knee → cleat float and stance; numb hands → less weight on hands; low back → higher bars, slight nose-down | Asplund C, St Pierre P. Knee pain and bicycling: fitting concepts for clinicians. *Phys Sportsmed* 2004. Silberman MR. Bicycling injuries. *Curr Sports Med Rep* 2013. Salai M et al. Effect of changing the saddle angle on the incidence of low back pain in recreational bicyclists. *Br J Sports Med* 1999. Patterson JM et al. Ulnar and median nerve palsy in long-distance cyclists. *Am J Sports Med* 2003 |
| Equipment ranges | `constants.ts` | S | Stems 60–140 mm, ±17°, spacers 0–40, seatpost setback 0/20/25, rail ±15 | Common products |
| Tire widths | `tires.ts` | — | By bike type and goal | General guidance only, not fit research |

## Modelling simplifications (stated, not tuned)

- The hip joint is taken at the saddle contact point. KOPS ties the hip to the pedal, so this choice moves where the saddle sits but not where the hands go.
- Hands on the hoods are taken 25 mm ahead of and 30 mm above the bar's reach point (see table).
- A slammed stem (no spacers) is not counted as a sign the frame is too big; only the shortest stem is.
- The foot is level with the pedal spindle under the ball of the foot, so knee-to-spindle = shank + ankle height.

## Systematic review

Husband SP, Wainwright B, Wilson F, et al. Cycling position optimisation – a systematic review of the impact of positional changes on biomechanical and physiological factors in cycling. *Journal of Sports Sciences*, 2024. [doi:10.1080/02640414.2024.2394752](https://doi.org/10.1080/02640414.2024.2394752)
