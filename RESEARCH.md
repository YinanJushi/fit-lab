# Where every number comes from

Grades: **A** peer-reviewed study or published formula · **B** fitting-industry guidance that several sources agree on · **S** product standard or solver setting (not a rule about the body).

The big picture first. The 2024 systematic review by Husband et al. screened 16,578 studies and kept 47. None was rated good quality. It found consensus only on saddle height, and "no clear recommendations for crank length, handlebar height, Q factor or cleat position". So no app can give a study-backed formula for every part. Fit Lab labels each value with its grade instead of hiding that.

| Item | Code | Grade | Value | Source |
|---|---|---|---|---|
| Saddle height | `saddleHeight` | A | The lower of 0.883 × inseam (LeMond) and 1.09 × inseam − crank (Hamley); +1 mm per mm of shorter crank. They cross at an inseam of about 83 cm | LeMond & Gordis 1987; Hamley & Thomas 1967. Which one for which legs: Millour et al. 2021, 26 riders in three inseam groups, found them equal for 80–88 cm, Hamley better below and the 0.88 method better above ([doi](https://doi.org/10.1080/14763141.2018.1556324)). Checked against a third equation, Gatti et al. 2022, 40 adults, R² 0.97 ([doi](https://doi.org/10.1080/17461391.2021.1902570)): within 2.3 cm (two of its standard errors) for inseams of 68–92 cm. Reading its height as measured from the pedal is our inference |
| Saddle range shown | `saddleBand` | A / S | From the recommended height to the other formula, at most 10 mm above it (`FORMULA_AGREE`), ± 9 mm for a 1 cm inseam error | Beyond medium legs the higher formula runs too high (Millour 2021), so it no longer widens the range |
| Knee check | `KNEE_FLEXION_STATIC` | A | 25–35° static knee bend at the bottom of the stroke (30–40° dynamic) | Holmes et al. 1994; Peveler 2005/2008: 109 % fell outside 25–35° in 63 % of riders; Ferrer-Roca et al. 2012, J Strength Cond Res 26(11): 3025–3029 |
| Saddle fore-aft | `startSta`, `reachableSta` | A / S | Middle of two measured groups. (1) Saddle centre behind the forward pedal axle, cm = 0.421·height + 0.278·(saddle height + crank) − 0.509·inseam + 0.068·foot − 21.96. (2) Saddle nose behind the BB = 10.3 ± 2.3 % of saddle height. Taking the middle is ours (S), and so is using the end of the rails when the middle lies less than one SD past it | (1) Encarnación-Martínez et al. 2025, 34 recreational riders' preferred position, R² 0.84 ([doi](https://doi.org/10.1038/s41598-025-09649-w)). (2) Holliday & Swart 2021, 50 trained men on their own pain-free bikes ([paper](https://pmc.ncbi.nlm.nih.gov/articles/PMC9219349)). Knee over pedal spindle, used before, has no empirical validation and put long-legged riders up to 10 cm too far forward; it is still shown in the photo check as a reference |
| Leg and arm segment lengths | `SEGMENT`, `SEGMENT_HIP_HEIGHT` | A | Thigh 0.245 H, shank 0.246 H, ankle height 0.039 H, upper arm 0.186 H, forearm 0.146 H, hand 0.108 H | Drillis & Contini 1966, tabulated in Winter, *Biomechanics and Motor Control of Human Movement* |
| Elbow bend on the hoods | `ELBOW_FLEXION` | B | 25° (middle of Burt's band; picked with the shoulder angles by the size-chart calibration below) | Burt 2014: 20–30° on the hoods; a 2021 study measured 19 ± 8° ([review table](https://pmc.ncbi.nlm.nih.gov/articles/PMC9219349)) |
| Torso angle by goal | `profiles.ts` | B | Comfort 50–55°, endurance 40–50°, race 35–45°, aero 35–38° (30–35° is a drops / TT-bar torso; Fit Lab sets riders up on the hoods) | Fitness riders 40–50°, TT 30–45°, recreational riders more upright ([ACE PT](https://ace-pt.org/proper-bicycle-sizing/), [Pedalyze](https://pedalyze.bike/en/guides/road-bike-fit-angles), [bikefittr](https://www.bikefittr.com/blog/posts/road-bike-fitting/road-bike-fit-measurements)) |
| Arm angle | `profiles.ts` | B | Comfort 80°, endurance 83°, race 86°, aero 88°, from the trunk to the hand. Lower part of the band, set with the size-chart check below. When the torso is raised for flexibility the angle closes, down to 80°. The photo check measures the same angle (it used the elbow before, which reads about 13° less with the elbow bent, so a rider set up as advised was told to reach further) | 80–100° (fitting guides above, clinic brochure). No published norm says whether the angle runs to the elbow or the hand |
| Drop by flexibility | `MAX_DROP_RACE`, `MAX_DROP_EVERYDAY` | A figures / S mapping | Fraction of saddle height, race and aero: 6 / 9 / 13 / 17 % for the four levels; comfort and endurance half an SD less: 6 / 8 / 11 / 15 %. Comfort is capped two SD above the mean rider, about 6 % (some 4 cm); comfort leans forward to at least 15 mm | 50 riders measured 13.0 ± 3.6 % (range 1.7–21.5 %), and hamstring flexibility predicted it ([Holliday & Swart 2021](https://pmc.ncbi.nlm.nih.gov/articles/PMC9219349)). That group touched its toes on average, so that level gets the mean. The old 0 / 30 / 50 / 100 mm table held an average flexible racer to 5 cm where riders measured about 12 |
| Hip angle limit | `MIN_HIP_ANGLE` | B | ≥ 45° | Below about 45° restricts breathing (Pedalyze); TT fits around 45° |
| Stem, angle, spacers | `cockpit.ts` | S | Search all stock combinations for the hand position closest to the target | No formula exists. Online calculators use frame stack/reach plus a target position, with coefficients that disagree ([overview](https://www.theproscloset.com/blogs/news/whats-the-best-bike-fit-calculator)) |
| Bar width | `recommendBarWidth` | B | ≈ acromion-to-acromion width, 20 mm steps; aero one size narrower | [Competitive Cyclist](https://www.competitivecyclist.com/bulletin/how-to-choose-and-set-handlebar-width-and-hood-angle-comfort-and-control-checklist); Phil Burt ([Cycling Weekly](https://www.cyclingweekly.com/products/tech-question-were-used-to-racers-on-narrow-bars-but-are-they-more-comfortable-too)) |
| Crank length | `CRANK_INSEAM_RATIO` | A, disputed | 0.20 × inseam, nearest stock size | Martin & Spirduso 2001 (~20 % of leg length for maximal power); Husband et al. 2024: no clear recommendation |
| Cleat fore and aft | `cleatBand` | B | Base joint of the big toe 7–16 mm ahead of the pedal axle, by shoe size | One fitter's table; see "Cleats" below. Husband et al. 2024: no clear recommendation |
| Leg length difference | notes only | B | No number: move the cleat first, shim only a confirmed structural difference | [BikeRadar](https://bikeradar.com/advice/fitness-and-training/how-to-deal-with-different-length-legs); fitter practice. No published shim formula |
| Upright options (back, grip, joint limits) | `ADAPT_*` | B | Torso ≥ 50° (comfort range), shoulder 80° (low end of range) | Same sources as the profiles |
| Hand on the hoods | `HOOD_FORWARD`, `HOOD_UP` | S | 25 mm ahead of and 30 mm above the bar's reach point | Riders on the hoods sit about an inch ahead of the bar ([Bike Forums](https://www.bikeforums.net/23258528-post29.html)); hood placement alone moves reach ~20 mm ([road.cc](https://road.cc/content/feature/why-your-bike-doesnt-fit-312971)). Checked against the 100–110 mm stems makers fit to size 56 / M for 175–180 cm riders. Before this offset the solver asked for a 140 mm stem on that bike (bug found in an outside review, Dec 2026) |
| Post-ride feedback | `symptoms.ts` | B | Front knee → saddle up / back; rear knee or rocking hips → saddle down; side of knee → cleat float and stance; numb hands → less weight on hands; low back → higher bars, slight nose-down | Asplund C, St Pierre P. Knee pain and bicycling: fitting concepts for clinicians. *Phys Sportsmed* 2004. Silberman MR. Bicycling injuries. *Curr Sports Med Rep* 2013. Salai M et al. Effect of changing the saddle angle on the incidence of low back pain in recreational bicyclists. *Br J Sports Med* 1999. Patterson JM et al. Ulnar and median nerve palsy in long-distance cyclists. *Am J Sports Med* 2003. Graded B, not A: these are narrative reviews and one non-randomised study, and Bini & Flores Bini 2018 (*Open Access J Sports Med*, [doi:10.2147/OAJSM.S136653](https://doi.org/10.2147/OAJSM.S136653)) finds the evidence on knee-pain factors limited and retrospective |
| Equipment ranges | `constants.ts` | S | Stems 60–140 mm, ±17°, spacers 0–40, seatpost setback 0/20/25, rail ±15 | Common products |
| Tire widths | `tires.ts` | — | By bike type and goal | General guidance only, not fit research |

## Calibration against makers' size charts

`calibration.test.ts` takes the average person of each size's height range (ANSUR II tape means: inseam 0.481 H, torso 0.305 H, arm 0.397 H) on Giant's official sizing pages (Defy Advanced 1 and TCR Advanced 1, 2017: height range, stack, reach, angles and stock stem on the same page), and checks the stem Fit Lab picks:

- Defy, endurance rider, and TCR, race rider: all twelve sizes within 10 mm of the stock stem, no frame warning.
- The same twelve riders on the stock set-up (stock stem, −6°, 20 mm of spacers) are told to keep it. Before, with a 70 mm drop cap for endurance, a standard bike was called too low and a steep new stem suggested.

**Tape and table (Dec 2026).** The model's segment table (Drillis & Contini) gives joint-to-joint lengths; a tape runs between bony points and reads longer (arm 0.397 against 0.386 H, torso 0.305 against 0.288 H). A rider's own figure is now scaled by the ratio of the two averages (S), so an average measurement and a blank box give the same fit. The leg is as long as the rider's own inseam makes it, not as their height suggests. The test before used an inseam of 0.46 H, about the 7th percentile of real people: average riders fell outside what it checked and were sent one to four sizes up, or told that no size fitted.

**Checks on data the model was not set with.** For a 180.7 cm trained rider the model gives saddle height + crank and bar reach within one SD of what Holliday & Swart measured in 50 riders. Their mean saddle setback and drop are inputs, so they are not independent checks.

### A zone, not a point (`handZone`)

Fifty riders on their own pain-free bikes had their bars 13.0 ± 3.6 % of saddle height below the saddle and 35.9 ± 1.2 % of stature ahead ([Holliday & Swart 2021](https://doi.org/10.1016/j.smhs.2021.02.007)). So two riders of one build differ by about 21 mm fore and aft and 27 mm in height, and hands anywhere within one SD of the model's point count as right (**A** for the figures, **S** for this use). Of the cockpits that put them there, the most ordinary one is given; a set-up the rider already has is kept. The price: a stem 4 cm off is noticed for about 7 in 10 riders, before for 9 in 10. When ordinary parts on the right frame still stop short, the rider is told which way (`bars_low` and so on). Hands copied from a bike that fits keep the exact point.

### The rider a size is picked for (`sizing.ts`)

The size table, the bike finder and the verdict on the rider's own frame use one and the same rider: average flexibility (between "touches the ankles" and "touches the toes"), comfort on the endurance frame, and torso and arm counted half, the other half being the average for that height and leg length (**S**). Flexibility decides how low the bars go, not the frame. Before, that one question moved the same 176 cm rider by three sizes, and 42 % of comfort riders were told the size just recommended was wrong.

### Back-test (`backtest.test.ts`)

1000 made-up riders (ANSUR II means and spreads) on six bikes, two of which the model was set with (Giant Defy, TCR) and four it was not (Trek Émonda and Domane, Specialized Tarmac SL8 and Roubaix SL8).

| | Before | Now |
|---|---|---|
| Size on the chart or its neighbour | 65 % | 86 % |
| Two sizes off or more | 30 % | 12 % |
| Exactly the chart's size | 27 % | 39 % |
| Recommended size called wrong by its own fit | 26 % | 2 % |
| Parts at the end of their range, on the recommended size | 53 % | 3 % |
| Standard bike of the right size left alone | 27 % | 57 % |

The charts go by height alone, are coarse, and those of Trek and Specialized were read from shops, not the makers. Counting torso and arm half brings any model closer to a chart that ignores them, so part of the gain is of that kind. This shows sensible answers and guards against changes that make them worse; it does not prove a fit. Endurance bikes other than Giant's still come out about a size small.

### Size ranking

`evaluateSizes` (size table, size tips) and `matchBikes` ("Bikes that fit you") pick the size whose cockpit is closest to an everyday one for the goal: stem length counts fully, spacers a quarter, stem angle half a point per degree beyond ±6° (S). Fitters size the frame by reach and set bar height with spacers and angle; between neighbouring sizes reach changes ~5 mm but stack 15–20 mm, so the earlier score, which weighted the solver's leftover error and stack like reach, let bar height alone pick the size and pushed riders one or two sizes up. The everyday stem is not one length for everyone: it moves 1.4 mm per cm of height around 175 cm, the slope of the stock stems in Giant's two charts (80 mm at 162 cm, 120 mm at 190 cm; B). With one length for all, riders of 165–170 cm were sent to the smallest frames and riders of 185–190 cm a size up. `bikes.test.ts` checks on four other makes that the size rises steadily with height. Ties within 2 points go to the smaller frame (bars can be raised, a long frame cannot be shortened).

`calibration.test.ts` checks the ranking against Giant's height charts: for Defy (endurance) and TCR (race), flexibility 1 to 3, a rider at the middle of each size's height range is sent to that size or a neighbour. Comfort riders get the endurance rider's size (S): a size follows the body, and bar height is set with stem and spacers. Ranked by their own bar height they were sent up to two sizes up. The endurance and race arm angles were chosen with this check, inside their 80–100° band.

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
| Saddle angle | B | See "Saddle angle and hood direction" below |
| Hood angle (up or down) | — | Preference only; the page explains how it is measured and gives no number |

Handlebar drop is measured to the bar top, as the reports do: bar centre at the stem + 16 mm (half a 31.8 mm clamp, `BAR_TOP`, S). The hand position on the hoods (`HOOD_FORWARD` 25 mm ahead of where the hoods attach, `HOOD_UP` 30 mm) is modelled, so grip reach, grip drop and BB-to-grip reach are always marked as estimates. Bar reach ends at the hood clamp and the hand rests on the lever body ahead of it, so the two are not double-counted, but the 25 mm has not been checked against real reports yet.

### Moving a pro fit report to another bike

`transfer.ts` takes four numbers from a measured fit (saddle height, saddle setback to the nose, handlebar stack and reach to the bar centre) and the new frame, and keeps the saddle and bar centre in the same place relative to the BB. It uses no body model, only geometry already in the app: the saddle sits on the line from the BB at the report's angle (nose → centre by half the saddle length, S), the seatpost and rail split is the same as elsewhere, and the stem, angle and spacers come from the same cockpit solver aimed at the report's bar centre (1 mm tie tolerance instead of the usual comfort preferences). Two corrections, both plain geometry: a different crank changes saddle height by the crank difference (as in the LeMond saddle formula), and a bar with different reach moves the bar centre by the difference so the hoods stay put. A round-trip test turns a fit into report numbers and moves them back onto the same frame, landing within 3 mm. A third: when the new saddle is a different length from the one the report was measured with, the saddle centre (the sit-bone area) is kept, using the old saddle's length to find it, and the nose setback is worked out again for the new saddle and shown (S: no source gives a rule for moving between saddle lengths; keeping the centre matches how the app places the saddle everywhere else). A positive setback, which is almost never right on a road report, gets a missing-minus-sign hint and no result until it is fixed. The crank correction is applied only when both cranks are known; with the old one blank, both bikes are taken to have the same crank.

### What still falls outside the size chart

- Riders with legs in the longest quarter for their height (inseam 0.495 H) get stems up to 20 mm shorter than stock.
- Comfort on an ordinary frame often needs more bar height than ordinary parts give. The owner is then told how far ordinary parts go (see `cockpitCheck` below).
- For an owner whose result needs the cockpit at its limits only saddle, crank and bar-width figures are shown. The cockpit figures are withheld everywhere the result appears for that owner: the 2D and 3D drawings, the current-vs-recommended table, the copied summary, saved results and the pro-report lines that depend on the stem. Shoppers whose frame is off see those pro-report lines marked "at the limit, reference only". Size picks (the size table, "bikes that fit you", the bike comparison and the size tip in the warnings) carry a note that unusual proportions or stiffness can shift them by more than a size, and the top pick is labelled "model's pick" rather than "best fit". Models sharing one frame (same brand, identical geometry in every size) are listed once, with the others named alongside.

## Video: checking the position while riding, and measuring from a short clip

Markerless only (MediaPipe pose landmarks, in the browser; nothing is uploaded). Marker stickers were considered and left out.

| Item | Value | Source | Grade |
|---|---|---|---|
| Knee flexion at the bottom of the stroke **while pedalling** | 30–40° (`KNEE_FLEXION_DYNAMIC`) | Ferrer-Roca, Roig, Galilea & García-López, "Static versus dynamic evaluation in bike fitting", ISBS 2011 (Portuguese J Sport Sci 11 Suppl 2: 227–230), 2D video, single camera square to the bike, 50 Hz, citing Price & Donne 1997; Bini & Hume, Curr Sports Med Rep 2019;18(12):490–496: 30–40° at high intensity, 33–43° at low | B |
| Why dynamic and static bands differ | Lateral pelvic tilt adds about 5–6° of knee flexion over static goniometry (Farrell et al. 2003, cited by Ferrer-Roca 2011); static vs dynamic differences of hip 5 ± 1°, knee 8 ± 2°, ankle 9 ± 2° (Bini & Hume, cited in later work) | B |
| Saddle change per degree of knee | Ferrer-Roca 2011 eq. 1: SH = 22.1 + 0.896·E − 0.15·KA (cm) → 1.5 mm per degree across riders. The app keeps its leg geometry (`saddleChangeForKnee`, Drillis & Contini segments), which gives about 2.2 mm per degree near the band; same order, tested in `rideVideo.test.ts` | B / S |
| Markerless error | Single-camera MediaPipe BlazePose knee angles: about 15.5° RMSE against goniometry across tasks, larger at deep flexion (Yue, Gu & Yu, JMIR Rehabil Assist Technol 2026;13:e102399). No cycling-specific MediaPipe error figure could be read (Sport Sci Health 2023, doi 10.1007/s11332-023-01075-7, is behind a paywall) | — |
| Acting on a reading | Only when it is at least 10° outside a band (`VIDEO_ANGLE_MARGIN`); smaller misses are shown with "within the video's error, no change yet". Our judgement from the error above | S |
| Torso, shoulder, elbow bands | The same bands as the photo check (goal profiles; Burt 2014 for the elbow). When shoulder and elbow ask for opposite stem changes, no stem advice is given (S) | B |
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

Only height and inseam are required. A blank torso, arm or shoulder width is filled in with the ANSUR II mean: torso 0.305 H, arm 0.397 H, shoulder width 0.23 H. Grade **A** for the ratios, **S** for using them in place of a measurement; the report marks each one as an estimate and the stem screen asks for a real measurement before buying parts. Saddle height uses none of them. The torso is shortened by however much the inseam exceeds 0.481 H (the shoulder stands at the same height; S), within the ANSUR II band.

### Is the size pick stable? (`sizeFlips`)

The size ranking is re-run with inseam ±10 mm, torso and arm ±20 mm and flexibility one step either way (`MEASURE_ERROR`, S: the inseam figure is the same 1 cm the saddle range uses; torso and arm run from bony landmarks that untrained people find hard to locate, so twice that). If any of these changes the best size, the size table says which measurement the pick hinges on and suggests measuring again or sizing from a comfortable bike. In testing a 175 cm endurance rider moved from S to M with 1 cm more inseam and to ML with 2 cm more torso, so this is common, not an edge case. Not shown when a reference bike sets the hands.

### Choosing a goal

No study ties the riding goal to weekly hours, racing or experience (searched December 2026). Practitioner guides agree only that beginners should start more upright and go lower as flexibility allows ([Anders Torger, DIY bike fit](https://www.torger.se/anders/bikefit/): "better to be more relaxed than more aggressive"; [Pedalyze, road bike fit angles](https://pedalyze.bike/en/guides/road-bike-fit-angles): a low position is earned through hamstring and hip flexibility). Grade **B**. So the goal step only carries that advice; no questionnaire suggests a goal.

## Riders adjusting their own bike (`owner.ts`)

The set-up a rider already rides is the starting point; the body model only says whether it is clearly off.

| Item | Rule | Grade |
|---|---|---|
| Saddle: keep or change | Keep when the current height is within the result's saddle range (see the table above). Outside, the first step is at most 5 mm towards the range (`SADDLE_STEP`) | A (formulas) / B (5 mm steps, common fitter advice) |
| Cockpit: keep or change | The fit is re-run with inseam ±10 mm, torso and arm ±20 mm and flexibility ±1 (`MEASURE_ERROR`); the hands' spread over those runs is the range (about 27 × 57 mm for a 175 cm endurance rider). Keep when the current hands are within it plus 5 mm of solver grid noise (`BAND_TOLERANCE`). Outside, the change that brings the hands into the range with the least work: moving spacers and flipping the stem are free, another length or angle means a new stem. Never a ±17° stem, a 60 or 140 mm one or 40 mm of spacers unless already fitted; when the model's own answer needs parts at their limits, only the free changes are offered | S |
| Ordinary parts fall short | More than half way there: offered, and the rider is told it stops short. Less: keep, and adjust by feel, since the model or the frame is more likely off than the set-up | S |
| One step for what hurts (`nextStep`) | The first fix of each symptom in `symptoms.ts`, with numbers from the current set-up. Saddle before bars (saddle height is the only item with research consensus). Knee front: saddle +5 mm; knee back or rocking hips: −5 mm; both: no saddle change. When the saddle is already past the range that way, it is not moved further: front knee gets the saddle 5 mm back, back of the knee 5 mm forward (the next fix in `symptoms.ts`). Low back: a negative stem is flipped first if that lifts the bar no more than 30 mm (`MAX_BAR_RISE`, S), else 10 mm of spacers moved from above the stem; neck and shoulders: stem 10 mm shorter. A step that would change nothing (stem already 60 mm, 40 mm of spacers) is never offered. How far the bar moves is the same stem geometry as everywhere else | B (rules) / geometry |

| Saddle fore and aft (`foreCheck`) | Nose behind the BB, measured with a plumb line. Range: the middle of the two measured groups used for the saddle position (see `startSta`), one SD (2.3 % of saddle height, about 17 mm) either way. Not measured: the middle is given as a place to start, the rest is by feel. Up to December 2026 the range ran from one group to the other; they agree for tall riders and drift apart for short ones, so it was 102 mm wide at 160 cm. Outside: to the nearest edge, 5 mm at a time; more than the rails' 15 mm gets a note about the seatpost. Raising the saddle on a leaning post also moves it back by the raise × cos(seat angle), which is counted | A (both groups, the SD) / S (the middle) / geometry |

After riding, symptoms outrank the range: a rider in pain gets the symptom step even when the range says keep.

### First the whole list, then what the rider feels (`tune.ts`, `relief.ts`)

Every owner gets the same list by the formulas, in this order: cleats, saddle height, saddle fore and aft, saddle angle, bars, hoods. Cleats are first because moving them changes how far the leg has to reach. Nobody is asked about pain before riding.

| After two or three rides | What comes next | Grade |
|---|---|---|
| It rides fine | The next part on the list. With nothing left the bike stays as it is | S |
| Something hurts | One change: the first fix in `symptoms.ts` for the first symptom. A move stops at the edge of the part's range, and a fix with less than 2 mm of room, or one that would push a part further out, is passed over. Fixes for cleats are left out for riders on flat pedals. A saddle already out of its range in the direction of the fix is brought to the edge, in moves of 5 mm. Pains that pull the saddle both ways: the saddle stays, anything else is done first | B (fixes) / S (order, one at a time) |

After a change made for a pain the rider says how that went. Better: that symptom is done with, and the rest of the list follows, without the parts already seen to. No change: the next fix, from the set-up as it is now. Worse: the change is put back first, then the next fix. All fixes tried: a bike fitter, or a doctor. This is trial and error as fitters do it (grade **S** as a rule); no study tests such a loop.

### Cleats (`cleat.ts`)

For riders who clip in: how far the joint at the base of the big toe (first metatarsophalangeal) sits ahead of the pedal's axle, crank forward and level, shoe level.

| EU size | 36–38 | 39–41 | 42–43 | 44–45 | 46–47 | 48–50 |
|---|---|---|---|---|---|---|
| mm ahead | 7–9 | 8–10 | 9–11 | 10–12 | 11–14 | 12–16 |

- Grade **B**, and weak for a B: one experienced fitter's table, given as a starting point for road riders ([Hogg 2014](https://bicyclingaustralia.com.au/news/sitting-pretty-diy-bike-fit-part-3-cleat-position/)). He gives heel-droppers 2–3 mm more and toe-pointers less; the app does not ask about that.
- Studies do not back one position. Twelve competitive cyclists with the cleat at the joint, 15 mm ahead and 15 mm behind: no difference in physiology, forces, muscle activity or sprint, only in joint angles ([Chartogne et al. 2023](https://doi.org/10.1080/14763141.2022.2034927)). A cleat under the arch brought no substantial advantage ([Paton 2009](https://doi.org/10.1123/ijspp.4.4.517)). Husband et al. 2024: no clear recommendation. So the page calls it a range, and comfort decides.
- The size alone is not enough: feet of one size have the joint in different places, so the rider feels for it and marks the shoe. Size unknown: 7–16 mm, the whole table (S).
- Sideways position and rotation do not follow from the size: by feel.
- Saddle after the cleats: at the bottom of the stroke the foot moves along its own sole, so each 10 mm back takes 2.8 mm (foot level) to 5.9 mm (toe 20° down) off the reach of the leg at a 73.5° seat angle. The app uses 0.44 (`SADDLE_PER_CLEAT`), only for a saddle that was in its range, only within it and 5 mm at most, and leaves out less than 3 mm. Geometry; the middle and the 3 mm are S.

### Less than 3 mm

Less than 3 mm outside a range (`WORTH`, saddle height, fore and aft, cleats) is no step: nobody measures these that closely. Grade **S**.

### Measuring twice

Inseam and saddle height are read twice, since the formulas multiply an inseam error by 0.88: 10 mm there is 9 mm of saddle. Readings within 10 mm (inseam, the error already in `MEASURE_ERROR`) or 5 mm (saddle, one step) are averaged; further apart, the rider measures again. One reading can be kept on purpose, and a camera estimate counts as the first of the two, so the tape is still asked for. Grade **S** for both limits.

**Camera body figures** (`POSE_FACTORS`). Pose landmarks are taken as joint centres. They become tape figures with the averages used everywhere else: inseam = hip joint height − (0.530 − 0.481)·height; torso × `TAPE_MEAN.torso / JOINT_MEAN.torso`; arm = shoulder–elbow–wrist + (0.397 − 0.332)·height up to the fist. Before December 2026 the factors were 0.08·height and 55 mm, which read an average person's inseam about 5 cm short (4–5 cm of saddle height). The averages are **A**; that the landmarks sit on the joints, the nose height (0.925) and the shoulder width are **S** and not tested on measured people.

**Saddle in moves.** Each "done" writes down one move of at most 5 mm, and the next waits until after a ride; less than 3 mm left over is not a move of its own (**S**).

**Things not measured.** Fore-aft, saddle angle and hoods without a figure are shown as "worth a look", not counted as steps: nothing says they are wrong (**S**).

**Stem and spacers.** The order of work in the app (side bolts, top cap, then check for play with the front brake on while rocking the bike and that the bars turn freely, line up, tighten to the maker's torque) follows road.cc, *How to adjust your threadless headset* (https://road.cc/content/feature/how-adjust-your-threadless-headset-167572) and Park Tool, *Stem removal & installation: threadless* (**B**).

The page lists every change once, worked out from the set-up as it was found, at most one line per part. The 5 mm step (table above) only says how to stage the saddle: the whole amount is one line, done in several moves.

Someone who only sets the saddle is asked for height and inseam alone, because both saddle formulas use nothing but the inseam (and the crank). Frame, flexibility and goal are asked when the bars are wanted.

## Limits on typed numbers (`limits.ts`)

Three answers to a number: it only makes sense in another unit (offered, one tap), it cannot be right (refused), or it is rare (measure again, then confirm). These catch slips; they are not fit advice.

| Number | Refused outside | Grade | Reason |
|---|---|---|---|
| Saddle height | 0.75–1.08 × the calculated height | S | Geometry: with thigh and shank at 0.245 and 0.246 of stature, 1.04 is about a straight leg at the bottom of the stroke and 1.08 needs a pointed foot as well; at 0.75 the knee is still bent about 80° there. The margins are ours |
| Saddle height, to be confirmed | More than 30 mm outside the saddle range | S | Either the saddle or the inseam may be mismeasured |
| Height | 1300–2150 mm | S | A little wider than the survey |
| Inseam, torso, arm, shoulders | 10 % beyond the 99 % range for the height | A for the range (ANSUR II), S for the 10 % | Between the two, the rider measures again and confirms |
| Frame | Stack 400–800, reach 300–520 mm; head tube 65–78°, seat tube 68–80° | S | The check the bike database goes through; every bike in it passes |
| Stem, angle, spacers | 30–150 mm, ±45°, 0–80 mm | S | A little wider than what is sold for drop bars |
| Crank, bar reach | 140–190 mm, 50–120 mm | S | The same |
| Fit report to copy | Saddle height 500–950, setback −250–0, bar stack 400–850, bar reach 300–700 mm | S | Catches slips only |

## Saddle angle and hood direction (`details.ts`)

No study gives a formula for either, so the page gives a range and a way to check it, never a calculated figure.

| Item | Rule | Grade | Source |
|---|---|---|---|
| Saddle angle | Level to 2° nose down (`TILT_BAND`), measured along the whole saddle on a flat book; up to 5° is left alone, because a saddle with a raised tail reads steeper (`TILT_MAX`). Change 1° at a time | B | [Cycling Weekly fit guide, 2023](https://cyclingweekly.com/fitness/bike-fit/should-you-tilt-your-saddle-heres-how-to-find-the-correct-saddle-angle-for-you): 0–2° for a flat saddle, 2–5° for a waved one |
| Nose down and the back | Not used for the range. More than 70 % of riders with low-back pain reported a clear improvement after the saddle was tipped forward; 8° nose down made steep uphill riding slightly cheaper. Both are larger angles than an everyday start | B | [Salai 1999](https://doi.org/10.1136/bjsm.33.6.398); [Wilkinson & Kram 2022](https://doi.org/10.1007/s00421-021-04841-y) |
| Hood direction | Straight ahead with straight wrists; a few degrees in for narrow or rounded shoulders; never out | B | [MyVeloFit, 2021](https://www.myvelofit.com/fit-academy/bicycle-hood-positioning/) |
| Most they may turn in | 10° (`HOOD_IN_MAX`) | B | [UCI lever check, Cycling Weekly 2024](https://www.cyclingweekly.com/racing/testing-confusion-and-the-coveted-tool-behind-the-scenes-of-the-ucis-new-brake-lever-angle-checks) |

"Turned in" and "turned out" stand for 6° in the picture and in the check (`HOOD_PICKS`, S): riders are asked for a direction, not an angle. The bars in the picture behind "How do you ride?" are set by eye and are not a result.

## Modelling simplifications (stated, not tuned)

- For the leg (hip angle at the top of the stroke) the hip is taken at the saddle contact point. For the upper body the torso starts at the hip joint, placed above the saddle by standing trochanter height (0.530 H, Drillis & Contini) minus the rider's inseam, 0.049 H, about 8–9 cm at any leg length, since hip and inseam rise together. Without it every rider's bars came out 5–15 cm too low and almost everyone hit the flexibility limit.
- Raising the torso for flexibility only produces a warning when it leaves the goal's own torso band.
- Hands on the hoods are taken 25 mm ahead of and 30 mm above the bar's reach point (see table).
- A slammed stem (no spacers) is not counted as a sign the frame is too big; only the shortest stem is.
- The foot is level with the pedal spindle under the ball of the foot, so knee-to-spindle = shank + ankle height.

## Systematic review

Husband SP, Wainwright B, Wilson F, et al. Cycling position optimisation – a systematic review of the impact of positional changes on biomechanical and physiological factors in cycling. *Journal of Sports Sciences*, 2024. [doi:10.1080/02640414.2024.2394752](https://doi.org/10.1080/02640414.2024.2394752)
