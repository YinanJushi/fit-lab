# Fit Lab — bike fit calculator

Starting bike-fit numbers from body measurements, a riding goal and frame geometry. Fully client-side (Vite + React + TypeScript): nothing the rider enters, photographs or films is uploaded. English and Chinese. Live at https://yinanjushi.github.io/fit-lab/. **A starting reference, not a substitute for a professional fit.**

## What it does

- **Riders adjusting their own bike** — their current saddle height, stem, stem angle and spacers are the starting point. Each is marked keep or change against the range the fit gives across ordinary measuring error (`src/engine/owner.ts`); "what hurts after a ride" gives one first step with numbers (saddle ±5 mm, flip the stem, spacers, shorter stem) and how far the bar moves. Adjustments can be saved to My fits.
- **Riders choosing a bike** — a size table for any model, a finder across the database, a side-by-side compare, and a list to take to the shop. Shoppers who already have a bike that feels good can size the new one from it (`referenceHands`), which does not depend on the body model.
- **Pro fit report** — the 14 measurements a fitter's report uses, and moving a report onto another bike (`src/engine/report.ts`, `transfer.ts`).
- **Checking a real position** — one side-on photo (`PhotoCheck`) or a riding video on a trainer (`RideVideo`, `src/engine/rideVideo.ts`: every pedal stroke found, medians used, compared with earlier videos).
- **Measuring** — guided tape measurements checked against ANSUR II body proportions (`src/engine/proportions.ts`, with cm/inch slip detection), or the camera (`CameraMeasure`: 15 frames, medians).
- Saved results, photo checks, videos and adjustments stay in the browser (My fits). Print / PDF sheet.

## Run

```bash
npm install
npm run dev        # http://localhost:5173
npm run lint       # oxlint
npm run test       # unit tests (engine + bike database)
npm run build      # production build in dist/
npm run preview    # serve the production build
```

## Publish as a website (free)

`npm run build` makes a static `dist/` folder with relative paths, so it works on any static host or sub-folder.
Easiest options: drag `dist/` onto Netlify Drop, or connect the repo to Cloudflare Pages / Vercel (build command `npm run build`, output `dist`).
On an iPhone, open the site in Safari and choose Share → Add to Home Screen to install it like an app.
If your users are in mainland China, a host inside China needs an ICP filing; overseas hosts may load slowly.

## How it works

Coordinates: origin = bottom bracket, x forward, y up, mm and degrees. Code is in `src/engine/` (pure functions).

1. **Saddle height** — `0.883 × inseam` (LeMond), +1 mm per mm of crank shorter than 172.5 mm. Also shows Hamley 109 % and a 25–35° knee-bend check.
2. **Saddle fore/aft** — knee over pedal spindle (KOPS) with the crank level, using leg segment lengths from published body proportions. The gap to the frame's seat-tube line is split between seatpost setback (0/20/25 mm) and rail position (±15 mm).
3. **Target hands** — hip at the saddle; torso angle per goal, raised until the saddle-to-hand drop suits the rider's flexibility and the hip angle stays ≥ 45°; arm with a 25° elbow bend at the profile's shoulder angle.
4. **Cockpit solver** — brute-force search over stem length (60–140), stem angle (−17…+17°) and spacers (0–40 mm) for the combination whose hand position is closest to the target. Error >15 mm or a boundary value flags `frameMismatch`.
5. **Other** — bar width ≈ shoulder width in 20 mm steps (one size narrower for aero); crank ≈ 20 % of inseam, snapped to stock sizes.

Profiles (comfort, endurance, race, aero) live in `src/engine/profiles.ts`, constants in `src/engine/constants.ts`.

## Sources

Every value has a source and an evidence grade (A study, B fitting guidance, S product standard). The full table is in `RESEARCH.md`, and the results page shows a short version. Only saddle height has a scientific consensus (Husband et al. 2024 systematic review).

## Bike database

`src/data/bikes.ts`: about 1,000 road, gravel, cyclocross and touring models from 45 brands, including Chinese brands (XDS 喜德盛, Java 佳沃, Sava 萨瓦, Twitter 推特, Sunpeed 速比特). Most numbers come from third-party listings (bikeinsights.com, `bikes.json`, marked `verified: false` with a source link); entries read from a maker's own chart live in `bikes-official.json` (`verified: true`, currently Sunpeed only) and replace that brand's third-party entries. `bikes.json` (~550 KB) is not part of the first download: `loadBikes()` fetches it when the browser is idle or a saved bike needs it. All bike types use the road fit rules; only tyre advice differs. Riders whose bike is not listed can type its geometry and save it as a custom bike (stored only in their browser, shown under "My bikes").

`src/data/bikes-fixes.json` puts single entries right that were checked against the maker's own chart (December 2026: 207 of 1,002 entries agreed with it, the ones that did not are corrected there, the rest could not be checked). It is applied when the list is loaded, so the monthly update never undoes it.

## 3D view and camera measuring

- **3D view**: `src/ui/Rider3D.tsx` draws the rider on the recommended bike with three.js from the numbers the fit engine already computed, with pedalling legs (`src/engine/ik.ts`). three.js is a separate download: the welcome page shows the flat drawing first and swaps in 3D when the browser is idle (never with reduced motion, data saver, a slow connection or under 4 GB of device memory).
- **Camera measuring** (body step, beta): `src/ui/CameraMeasure.tsx` takes 15 frames over about 3 s (camera with a timer, or an uploaded photo or short video) and runs Google's open-source MediaPipe pose model **inside the browser**. Nothing is uploaded; the runtime's own usage report to Google (`odml.pa.googleapis.com`) is blocked in `src/ui/pose.ts`. `src/engine/bodyFromPose.ts` turns each frame's landmarks into inseam, torso, arm and shoulder width, scaled from the height the user typed, and the medians are used. The factors in `POSE_FACTORS` bring joint points to tape readings with the engine's own averages; they were not checked on measured people, so the app asks for one tape reading of the inseam afterwards. The model and runtime (about 24 MB) are fetched when measuring starts, with the size and progress shown, and kept by the service worker.
- **Markerless angles** carry errors of the order of 15° (see RESEARCH.md), so the photo and video checks act only well outside a band and are best used to compare before and after a change, filmed the same way.
- Files: the model is `public/models/pose_landmarker_full.task` (from Google's MediaPipe model bucket); the WebAssembly runtime is copied from `node_modules` into `public/mediapipe` before `dev` and `build` by `scripts/copy-mediapipe.mjs`.

## Riders whose bodies work differently

Optional panel on the goal step ("Does your body need anything special?"), in `src/engine/`:

| Option | Effect |
|---|---|
| One leg shorter | Saddle follows the longer leg (enter its inseam); guidance on cleat position and shims, no shim number (none is published) |
| Limited knee or hip bend | Torso at least 50°; note on shorter cranks (raise the saddle by the same amount) |
| Back, neck or trunk limits | Torso at least 50° |
| Reduced grip, arm or hand function | Torso at least 50° and shoulder angle capped at 80° to take weight off the hands, plus brake and bar notes |
| Prosthesis | Notes only (set saddle with it on, socket pressure, cleat/foot angle) |
| Stability first | Notes on wider tires, step-through frames and pedal assist |

These are general starting points, not medical advice; the app says so. A physiotherapist, prosthetist or fitter who knows the rider should confirm them.

## Size finder and bike matcher

`src/engine/sizes.ts`: rates every size of the chosen model for the rider (best / works / at the limit / too small / too large, and "also fits" for a near-equal neighbour), and ranks the newest version of every model in a bike type by its best size. The rider's target hands do not depend on the frame, so they are computed once and only the cockpit solver runs per size. The size pick is not yet calibrated (see RESEARCH.md, "Known issue"); `sizeFlips` tells the rider when ordinary measuring error would change it.

## Automatic data updates

`scripts/update-bikes.mjs` reads the public bikeinsights.com brand and bike pages (robots.txt allows it, it waits between requests) and merges what it finds into `src/data/bikes.json`. It only keeps pages that pass sanity checks (at least 3 sizes, stack and reach rising with size, plausible angles) and refuses to write if the data set would shrink by more than 10%.

The GitHub Action in `.github/workflows/deploy.yml` runs lint, tests and the build on every pull request, publishes every push to `main`, and runs the data update on the 1st of every month (or by hand: Actions → Deploy to GitHub Pages → Run workflow), keeps the result only if the tests still pass, commits `Refresh bike data`, and republishes the site. Brands to crawl are listed in `scripts/brands.json`. To run it yourself: `node scripts/update-bikes.mjs --brands=giant,trek`.

## Other

- `ios/` is a Capacitor wrapper for a future App Store release (needs Xcode and a paid Apple Developer account). `npm run ios:sync` copies a fresh build into it. Before release: replace the placeholder `appId` in `capacitor.config.ts`, and add a privacy manifest. Camera and microphone usage texts are in `ios/App/App/Info.plist`.
- `public/sw.js` gives offline use. Each build stamps it with a new cache name, so a deploy replaces the old files; the pose model (~10 MB) has its own cache that survives deploys.
- `resources/icon.svg` is the app icon source.
