# Where every number comes from

Grades: **A** peer-reviewed study or published formula · **B** fitting-industry guidance that several sources agree on · **S** product standard or solver setting (not a rule about the body).

The big picture first. The 2024 systematic review by Husband et al. screened 16,578 studies and kept 47. None was rated good quality. It found consensus only on saddle height, and "no clear recommendations for crank length, handlebar height, Q factor or cleat position". So no app can give a study-backed formula for every part. Fit Lab labels each value with its grade instead of hiding that.

| Item | Code | Grade | Value | Source |
|---|---|---|---|---|
| Saddle height | `saddle.ts`, `LEMOND_FACTOR` | A | 0.883 × inseam, BB centre to saddle top; +1 mm per mm of crank shorter than 172.5 | LeMond & Gordis 1987. Peveler et al. 2005 found no significant difference from Hamley (p = 0.917). [Record](https://www.researchgate.net/publication/242268296_Comparing_methods_for_setting_saddle_height_in_trained_cyclists) |
| Second saddle formula | `HAMLEY_FACTOR` | A | 1.09 × inseam from the pedal spindle, so 1.09 × inseam − crank from the BB | Hamley & Thomas 1967 |
| Knee check | `KNEE_FLEXION_STATIC` | A | 25–35° static knee bend at the bottom of the stroke (30–40° dynamic) | Holmes et al. 1994; Peveler 2005/2008: 109 % fell outside 25–35° in 63 % of riders; Ferrer-Roca et al. 2012, J Strength Cond Res 26(11): 3025–3029 |
| Saddle fore-aft | `kopsSta` | B | Knee over pedal spindle with the crank level | Traditional fitter method; no empirical validation ([Cycling Weekly](https://www.cyclingweekly.com/fitness/bike-fit/just-how-important-is-saddle-setback-plus-how-to-tell-if-yours-is-too-far-forwards-or-backwards), [JSC setback study](https://www.jsc-journal.com/index.php/JSC/article/view/213)). Husband 2024: fore-aft changes hip and trunk angle |
| Leg and arm segment lengths | `SEGMENT`, `SEGMENT_HIP_HEIGHT` | A | Thigh 0.245 H, shank 0.246 H, ankle height 0.039 H, upper arm 0.186 H, forearm 0.146 H, hand 0.108 H | Drillis & Contini 1966, tabulated in Winter, *Biomechanics and Motor Control of Human Movement* |
| Elbow bend on the hoods | `ELBOW_FLEXION` | B | 25° (middle of Burt's band; picked with the shoulder angles by the size-chart calibration below) | Burt 2014: 20–30° on the hoods; a 2021 study measured 19 ± 8° ([review table](https://pmc.ncbi.nlm.nih.gov/articles/PMC9219349)) |
| Torso angle by goal | `profiles.ts` | B | Comfort 50–55°, endurance 40–50°, race 35–45°, aero 35–38° (30–35° is a drops / TT-bar torso; Fit Lab sets riders up on the hoods) | Fitness riders 40–50°, TT 30–45°, recreational riders more upright ([ACE PT](https://ace-pt.org/proper-bicycle-sizing/), [Pedalyze](https://pedalyze.bike/en/guides/road-bike-fit-angles), [bikefittr](https://www.bikefittr.com/blog/posts/road-bike-fitting/road-bike-fit-measurements)) |
| Shoulder angle | `profiles.ts` | B | Comfort 80°, endurance 85°, race 87.5°, aero 90° (lower half of the band: the upper half put hands 20–60 mm too far forward against makers' stock stems). When the torso is raised for flexibility the angle closes, down to 80°, so the hands keep their fore-aft place | 80–100° centred on 90°; recreational 80–90°, road 90–100° (fitting guides above, clinic brochure) |
| Drop by flexibility | `MAX_DROP_BY_FLEXIBILITY` | B | 0 / 30 / 50 / 100 mm, saddle top to bar centre. Goal caps on top: comfort ≤ 30, endurance ≤ 70; comfort also leans forward (within its own torso band) to at least 15 mm, the middle of the 0–3 cm recreational range. The 100 mm cap is ours (S): good flexibility allows a low bar, it does not call for one | Recreational 0–3 cm, performance 3–7+ cm ([Competitive Cyclist FAQ](https://www.competitivecyclist.com/bulletin/bike-fit-faq)); hamstring flexibility predicts handlebar drop, p = 0.01 ([2021 study](https://www.researchgate.net/publication/349871968_Anthropometrics_flexibility_and_training_history_as_determinants_for_bicycle_configuration)). Spreading the four levels over that range is our mapping |
| Hip angle limit | `MIN_HIP_ANGLE` | B | ≥ 45° | Below about 45° restricts breathing (Pedalyze); TT fits around 45° |
| Stem, angle, spacers | `cockpit.ts` | S | Search all stock combinations for the hand position closest to the target | No formula exists. Online calculators use frame stack/reach plus a target position, with coefficients that disagree ([overview](https://www.theproscloset.com/blogs/news/whats-the-best-bike-fit-calculator)) |
| Bar width | `recommendBarWidth` | B | ≈ acromion-to-acromion width, 20 mm steps; aero one size narrower | [Competitive Cyclist](https://www.competitivecyclist.com/bulletin/how-to-choose-and-set-handlebar-width-and-hood-angle-comfort-and-control-checklist); Phil Burt ([Cycling Weekly](https://www.cyclingweekly.com/products/tech-question-were-used-to-racers-on-narrow-bars-but-are-they-more-comfortable-too)) |
| Crank length | `CRANK_INSEAM_RATIO` | A, disputed | 0.20 × inseam, nearest stock size | Martin & Spirduso 2001 (~20 % of leg length for maximal power); Husband et al. 2024: no clear recommendation |
| Leg length difference | notes only | B | No number: move the cleat first, shim only a confirmed structural difference | [BikeRadar](https://bikeradar.com/advice/fitness-and-training/how-to-deal-with-different-length-legs); fitter practice. No published shim formula |
| Upright options (back, grip, joint limits) | `ADAPT_*` | B | Torso ≥ 50° (comfort range), shoulder 80° (low end of range) | Same sources as the profiles |
| Hand on the hoods | `HOOD_FORWARD`, `HOOD_UP` | S | 25 mm ahead of and 30 mm above the bar's reach point | Riders on the hoods sit about an inch ahead of the bar ([Bike Forums](https://www.bikeforums.net/23258528-post29.html)); hood placement alone moves reach ~20 mm ([road.cc](https://road.cc/content/feature/why-your-bike-doesnt-fit-312971)). Checked against the 100–110 mm stems makers fit to size 56 / M for 175–180 cm riders. Before this offset the solver asked for a 140 mm stem on that bike (bug found in an outside review, Dec 2026) |
| Saddle range shown | `Result.tsx` | A | Between LeMond and Hamley, ± 0.883 × 10 mm | Slope of the LeMond formula: a 1 cm inseam error moves the saddle ≈ 9 mm |
| Post-ride feedback | `symptoms.ts` | B | Front knee → saddle up / back; rear knee or rocking hips → saddle down; side of knee → cleat float and stance; numb hands → less weight on hands; low back → higher bars, slight nose-down | Asplund C, St Pierre P. Knee pain and bicycling: fitting concepts for clinicians. *Phys Sportsmed* 2004. Silberman MR. Bicycling injuries. *Curr Sports Med Rep* 2013. Salai M et al. Effect of changing the saddle angle on the incidence of low back pain in recreational bicyclists. *Br J Sports Med* 1999. Patterson JM et al. Ulnar and median nerve palsy in long-distance cyclists. *Am J Sports Med* 2003. Graded B, not A: these are narrative reviews and one non-randomised study, and Bini & Flores Bini 2018 (*Open Access J Sports Med*, [doi:10.2147/OAJSM.S136653](https://doi.org/10.2147/OAJSM.S136653)) finds the evidence on knee-pain factors limited and retrospective |
| Equipment ranges | `constants.ts` | S | Stems 60–140 mm, ±17°, spacers 0–40, seatpost setback 0/20/25, rail ±15 | Common products |
| Tire widths | `tires.ts` | — | By bike type and goal | General guidance only, not fit research |

## Calibration against makers' size charts

`calibration.test.ts` builds a rider from height alone (Drillis & Contini proportions, inseam 0.46 H) for the middle of each size's height range on Giant's official sizing pages (Defy Advanced 1 and TCR Advanced 1, 2017: height range, stack, reach, angles and stock stem on the same page), and checks the stem Fit Lab picks:

- Defy, endurance rider: all six sizes within 10 mm of the stock stem, no frame warning.
- TCR, race rider: no frame warning; the stem is 10–30 mm longer than stock. This gap is left as it is: stock stems suit an average buyer, and the parameters already sit inside their cited ranges, so pushing further would be fitting to the chart rather than to riders.

Before this check the model was tuned to one saved example whose arm was short (600 mm at 175 cm against ~665 mm from the proportions). Against the size charts that version asked every size for 130–140 mm stems.

### Size ranking

`evaluateSizes` (size table, size tips) and `matchBikes` ("Bikes that fit you") pick the size whose cockpit is closest to an everyday one for the goal: stem length counts fully, spacers a quarter, stem angle half a point per degree beyond ±6° (S). Fitters size the frame by reach and set bar height with spacers and angle; between neighbouring sizes reach changes ~5 mm but stack 15–20 mm, so the earlier score, which weighted the solver's leftover error and stack like reach, let bar height alone pick the size and pushed riders one or two sizes up. Ties within 2 points go to the smaller frame (bars can be raised, a long frame cannot be shortened).

`calibration.test.ts` checks the ranking against Giant's height charts: for Defy (endurance) and TCR (race), flexibility 1 and 2, a rider at the middle of each size's height range is sent to that size or a neighbour. Race shoulder angle 87.5° (inside the 80–100° band) was chosen with this check and puts TCR stems within 10 mm of stock; with 90° the race goal sent riders one or two sizes up.

### Sizing from a bike the rider already finds comfortable

`referenceHands` (sizes.ts) puts the hands where they are on the shopper's comfortable bike (that frame's stack, reach and head angle with its stem, stem angle and spacers, same cockpit maths as everywhere else), and `handsTarget` makes the size table, the bike finder and the result solve for that point instead of the body model's. The rider's body is then only used to draw them and for saddle height, bar width and crank. Grade **B**: matching a new frame to a known position through stack and reach, then making up the difference with stem and spacers, is the standard way to move a fit between frames ([Lennard Zinn, "Using stack and reach to address bike fit issues"](https://lennardzinn.substack.com/p/using-stack-and-reach-to-address); [BikeRadar, sizing guide](https://www.bikeradar.com/advice/buyers-guides/how-to-measure-a-bike-frame-our-complete-guide-to-sizing-a-bike); [Cyclingnews bike fit guide](https://www.cyclingnews.com/features/bike-fit-guide/)). Same bar on both bikes is assumed. Not modelled: headset top caps of different heights (up to ~3 cm of effective stack, per the sources above), and bar shape.

Two sizes are called equal (`close`) when the second scores within one 10 mm stem step of the best (`CLOSE_SCORE`, S) and needs an everyday cockpit (stem within ±6°). The rider is then told the smaller frame is the safe pick when flexibility is limited, the same tie rule the ranking already uses.

Size letters are each brand's own (a Sunpeed Invincible XL, 546/390, is a Giant TCR M, 545/383), so the finder shows stack and reach next to every size.

## Pro fit report terms

The result page also lists its numbers in the terms a pro fit report uses (Retül and similar): saddle height and setback, saddle-to-bar and saddle-to-hood reach and drop, BB-to-hood reach, bar stack/reach, frame stack/reach, bar reach and grip width (`report.ts`). They add no new formula: each is a distance between points the fit already works out (BB, saddle top, bar centre at the stem, hand on the hoods), with the reports' conventions (X forward, Y up from the BB; horizontal distances from the saddle go to its nose; minus = behind the BB or below the saddle).

| Item | Grade | Basis |
|---|---|---|
| Saddle nose = saddle centre + half the saddle length | S | Classic road saddles ~270–280 mm, short-nose ~240–250 mm (common products). Marked "estimate" unless the rider picks a saddle type |
| Bar reach 80 mm when not given | S | Typical compact road bars 75–85 mm (`DEFAULT_BAR_REACH`); now asked on the bike step |
| Saddle angle: start level, slight nose-down with low-back pain | B | Salai M et al. 1999, *Br J Sports Med* (see post-ride feedback above). Shown as a reference, not calculated |
| Hood angle | — | Preference only; the page explains how it is measured and gives no number |

Handlebar drop is measured to the bar top, as the reports do: bar centre at the stem + 16 mm (half a 31.8 mm clamp, `BAR_TOP`, S). The hand position on the hoods (`HOOD_FORWARD` 25 mm ahead of where the hoods attach, `HOOD_UP` 30 mm) is modelled, so grip reach, grip drop and BB-to-grip reach are always marked as estimates. Bar reach ends at the hood clamp and the hand rests on the lever body ahead of it, so the two are not double-counted, but the 25 mm has not been checked against real reports yet.

### Moving a pro fit report to another bike

`transfer.ts` takes four numbers from a measured fit (saddle height, saddle setback to the nose, handlebar stack and reach to the bar centre) and the new frame, and keeps the saddle and bar centre in the same place relative to the BB. It uses no body model, only geometry already in the app: the saddle sits on the line from the BB at the report's angle (nose → centre by half the saddle length, S), the seatpost and rail split is the same as elsewhere, and the stem, angle and spacers come from the same cockpit solver aimed at the report's bar centre (1 mm tie tolerance instead of the usual comfort preferences). Two corrections, both plain geometry: a different crank changes saddle height by the crank difference (as in the LeMond saddle formula), and a bar with different reach moves the bar centre by the difference so the hoods stay put. A round-trip test turns a fit into report numbers and moves them back onto the same frame, landing within 3 mm. A third: when the new saddle is a different length from the one the report was measured with, the saddle centre (the sit-bone area) is kept, using the old saddle's length to find it, and the nose setback is worked out again for the new saddle and shown (S: no source gives a rule for moving between saddle lengths; keeping the centre matches how the app places the saddle everywhere else). A positive setback, which is almost never right on a road report, gets a missing-minus-sign hint and no result until it is fixed. The crank correction is applied only when both cranks are known; with the old one blank, both bikes are taken to have the same crank.

### Known issue: awaiting calibration data

Not tuned further until there is a calibration set (pro fit reports plus makers' stock stem, angle and spacer per size), because each fix to one example has moved others:

- With flexibility 0–2 the race goal lands at the top of its torso band (44.5–45°, ~5 cm drop) because the flexibility drop cap binds first, so race comes out close to endurance. Race stems run short (80–100 mm for 175 cm on a 56 where makers fit 100–120) and the size finder leans to the smallest sizes for race.
- Comfort on race frames often finds no size within range for 165–175 cm riders.
- Until then, an owner whose result needs the cockpit at its limits is told to keep their stem and spacers; only saddle, crank and bar-width figures are shown. The cockpit figures are withheld everywhere the result appears for that owner: the 2D and 3D drawings, the current-vs-recommended table, the copied summary, saved results and the pro-report lines that depend on the stem. Shoppers whose frame is off see those pro-report lines marked "at the limit, reference only". Size picks (the size table, "bikes that fit you", the bike comparison and the size tip in the warnings) carry a note that they are still being calibrated and can be off by a size or more, and the top pick is labelled "model's pick" rather than "best fit". Where users notice the bias most: "bikes that fit you" for a 175 cm rider with the race goal fills its top places with small sizes of endurance frames (Roubaix 44/49, Scultura Endurance XXS, Cervélo C2 51). Left as is until the calibration data arrives. Models sharing one frame (same brand, identical geometry in every size) are listed once, with the others named alongside.

## Video: checking the position while riding, and measuring from a short clip

Markerless only (MediaPipe pose landmarks, in the browser; nothing is uploaded). Marker stickers were considered and left out.

| Item | Value | Source | Grade |
|---|---|---|---|
| Knee flexion at the bottom of the stroke **while pedalling** | 30–40° (`KNEE_FLEXION_DYNAMIC`) | Ferrer-Roca, Roig, Galilea & García-López, "Static versus dynamic evaluation in bike fitting", ISBS 2011 (Portuguese J Sport Sci 11 Suppl 2: 227–230), 2D video, single camera square to the bike, 50 Hz, citing Price & Donne 1997; Bini & Hume, Curr Sports Med Rep 2019;18(12):490–496: 30–40° at high intensity, 33–43° at low | B |
| Why dynamic and static bands differ | Lateral pelvic tilt adds about 5–6° of knee flexion over static goniometry (Farrell et al. 2003, cited by Ferrer-Roca 2011); static vs dynamic differences of hip 5 ± 1°, knee 8 ± 2°, ankle 9 ± 2° (Bini & Hume, cited in later work) | B |
| Saddle change per degree of knee | Ferrer-Roca 2011 eq. 1: SH = 22.1 + 0.896·E − 0.15·KA (cm) → 1.5 mm per degree across riders. The app keeps its leg geometry (`saddleChangeForKnee`, Drillis & Contini segments), which gives about 2.2 mm per degree near the band; same order, tested in `rideVideo.test.ts` | B / S |
| Markerless error | Single-camera MediaPipe BlazePose knee angles: about 15.5° RMSE against goniometry across tasks, larger at deep flexion (Yue, Gu & Yu, JMIR Rehabil Assist Technol 2026;13:e102399). No cycling-specific MediaPipe error figure could be read (Sport Sci Health 2023, doi 10.1007/s11332-023-01075-7, is behind a paywall) | — |
| Acting on a reading | Only when it is at least 10° outside a band (`VIDEO_ANGLE_MARGIN`); smaller misses are shown with "within the video's error, no change yet". Our judgement from the error above | S |
| Torso, shoulder, elbow bands | The same bands as the photo check (goal profiles; Burt 2014 for the elbow) | B |
| Ankle, top-of-stroke knee, most closed hip | Shown for comparing videos only. Holliday & Swart 2021 (Sports Med Health Sci) give means for freely chosen positions (knee 36 ± 7°, elbow 19 ± 8°, hip 77 ± 5°, shoulder 112 ± 7°), but their landmark definitions differ from MediaPipe's, so no band is drawn | — |

How a clip is read (`rideVideo.ts`): 25 frames per second over up to 16 s (first 2 s skipped); near-side joints per frame; the stroke length from the autocorrelation of the knee angle (30–150 rpm); one straightest-knee frame per stroke; medians over strokes (knee) or over all frames (upper body). The clip is refused for advice with fewer than 5 strokes, fewer than 8 frames per stroke, or the rider missing from 40 % of frames (S). Because the landmark error is largely the same in two clips filmed the same way, saved videos are compared with the one before.

Standing measurement from a short clip (`combineMeasurements`): 15 frames 200 ms apart, each measured on its own, medians taken; a problem counts when at least half the frames show it, and a middle-half spread above 15 mm is reported as movement (S). This removes frame-to-frame jitter, not the fixed offset between joint centres and the bony points a tape uses, so the existing correction factors stay "to be verified".

## Checking the answers

### Plausible body measurements (`proportions.ts`)

Each body measurement is compared with the rider's height using ANSUR II, the 2012 US Army anthropometric survey (4,082 men and 1,986 women measured by trained staff; Gordon et al. 2014, NATICK/TR-15/007; [public data, Penn State OpenLab](https://www.openlab.psu.edu/ansur2/)). Grade **A**. The band is the 0.5th–99.5th percentile of measurement ÷ stature, men and women together, computed from the public files on 14 Dec 2026:

| App field | ANSUR II measure | Band (× height) |
|---|---|---|
| Inseam | crotch height | 0.445–0.522 |
| Torso | acromial height − trochanterion height | 0.262–0.344 |
| Arm | acromion–radiale + radiale–stylion + ½ hand length | 0.370–0.429 |
| Shoulder width | biacromial breadth | 0.202–0.261 |

A value outside the band asks for a re-measure and never blocks. A value that only fits when multiplied by 10 or 25.4 is shown as a likely cm or inch slip, with a one-tap fix. Book-method inseam reads slightly higher than anthropometric crotch height (the book presses up); no figure for that was found, so the band is not shifted.

### Measurements the rider leaves out (`estimateBody`)

Only height and inseam are required. A blank torso, arm or shoulder width is filled in from height: torso 0.288 H (acromion 0.818 H − hip 0.530 H), arm 0.386 H (upper arm + forearm + half the hand), shoulder width 0.23 H. Grade **A** for the ratios (Drillis & Contini, via Winter; the shoulder width is the figure the calibration uses, S), **S** for using them in place of a measurement; the report marks each one as an estimate and the stem screen asks for a real measurement before buying parts. They are the proportions `calibration.test.ts` checks against Giant's size charts. The ANSUR II means (torso 0.305 H, arm 0.397 H) were tried first and rejected: fed to this model, a 175 cm rider was sent to a Tarmac SL8 61. Saddle height does not use any of them. The torso is shortened by however much the inseam exceeds 0.46 H (shoulder height stays 0.818 H; S). **Remaining bias:** with an average measured inseam (0.481 H) the size pick still lands about one size above makers' charts, sometimes two, because the flexibility drop cap ties bar height to saddle height. That is the model issue listed under "awaiting calibration data"; the size screen says so and points to the maker's chart.

### Is the size pick stable? (`sizeFlips`)

The size ranking is re-run with inseam ±10 mm, torso and arm ±20 mm and flexibility one step either way (`MEASURE_ERROR`, S: the inseam figure is the same 1 cm the saddle range uses; torso and arm run from bony landmarks that untrained people find hard to locate, so twice that). If any of these changes the best size, the size table says which measurement the pick hinges on and suggests measuring again or sizing from a comfortable bike. In testing a 175 cm endurance rider moved from S to M with 1 cm more inseam and to ML with 2 cm more torso, so this is common, not an edge case. Not shown when a reference bike sets the hands.

### Choosing a goal

No study ties the riding goal to weekly hours, racing or experience (searched December 2026). Practitioner guides agree only that beginners should start more upright and go lower as flexibility allows ([Anders Torger, DIY bike fit](https://www.torger.se/anders/bikefit/): "better to be more relaxed than more aggressive"; [Pedalyze, road bike fit angles](https://pedalyze.bike/en/guides/road-bike-fit-angles): a low position is earned through hamstring and hip flexibility). Grade **B**. So the goal step only carries that advice; no questionnaire suggests a goal.

## Riders adjusting their own bike (`owner.ts`)

The set-up a rider already rides is the starting point; the body model only says whether it is clearly off.

| Item | Rule | Grade |
|---|---|---|
| Saddle: keep or change | Keep when the current height is within the result's saddle range (LeMond to Hamley, widened by a 1 cm inseam error, as before). Outside, the first step is at most 5 mm towards the range (`SADDLE_STEP`) | A (formulas) / B (5 mm steps, common fitter advice) |
| Cockpit: keep or change | The fit is re-run with inseam ±10 mm, torso and arm ±20 mm and flexibility ±1 (`MEASURE_ERROR`); the hands' spread over those runs is the range (about 28 × 24 mm for a 175 cm endurance rider). Keep when the current hands are within it plus 5 mm of solver grid noise (`BAND_TOLERANCE`). Outside, the smallest change of parts (fewest swaps; a new stem counts most, angle next, spacers least; parts at the limit of what is sold count against a choice) that brings the hands to the nearest edge | S |
| Change needs extreme parts | Keep, and adjust by feel: more likely the model or the frame than the set-up | S |
| One step for what hurts (`nextStep`) | The first fix of each symptom in `symptoms.ts`, with numbers from the current set-up. Saddle before bars (saddle height is the only item with research consensus). Knee front: saddle +5 mm; knee back or rocking hips: −5 mm; both: no saddle change. Low back: a negative stem is flipped first, else 10 mm of spacers moved from above the stem; neck and shoulders: stem 10 mm shorter. How far the bar moves is the same stem geometry as everywhere else | B (rules) / geometry |

Symptoms outrank the range: a rider in pain gets the symptom step even when the range says keep.

## Modelling simplifications (stated, not tuned)

- For the leg (saddle height, KOPS, knee angles) the hip is taken at the saddle contact point. For the upper body the torso starts at the hip joint, placed above the saddle by standing trochanter height (0.530 H, Drillis & Contini) minus the rider's inseam, about 11–12 cm for an average rider. Without it every rider's bars came out 5–15 cm too low and almost everyone hit the flexibility limit.
- Raising the torso for flexibility only produces a warning when it leaves the goal's own torso band.
- Hands on the hoods are taken 25 mm ahead of and 30 mm above the bar's reach point (see table).
- A slammed stem (no spacers) is not counted as a sign the frame is too big; only the shortest stem is.
- The foot is level with the pedal spindle under the ball of the foot, so knee-to-spindle = shank + ankle height.

## Systematic review

Husband SP, Wainwright B, Wilson F, et al. Cycling position optimisation – a systematic review of the impact of positional changes on biomechanical and physiological factors in cycling. *Journal of Sports Sciences*, 2024. [doi:10.1080/02640414.2024.2394752](https://doi.org/10.1080/02640414.2024.2394752)
