# Fit Lab — bike fit calculator

Starting bike-fit numbers from body measurements, a riding goal and frame geometry. Fully client-side (Vite + React + TypeScript). English and Chinese. **A starting reference, not a substitute for a professional fit.**

## Run

```bash
npm install
npm run dev        # http://localhost:5173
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
3. **Target hands** — hip at the saddle; torso angle per goal, raised until the saddle-to-hand drop suits the rider's flexibility and the hip angle stays ≥ 45°; arm with a 20° elbow bend at the profile's shoulder angle.
4. **Cockpit solver** — brute-force search over stem length (60–140), stem angle (−17…+17°) and spacers (0–40 mm) for the combination whose hand position is closest to the target. Error >15 mm or a boundary value flags `frameMismatch`.
5. **Other** — bar width ≈ shoulder width in 20 mm steps (one size narrower for aero); crank ≈ 20 % of inseam, snapped to stock sizes.

Profiles (comfort, endurance, race, aero) live in `src/engine/profiles.ts`, constants in `src/engine/constants.ts`.

## Sources

Every value has a source and an evidence grade (A study, B fitting guidance, S product standard). The full table is in `RESEARCH.md`, and the results page shows a short version. Only saddle height has a scientific consensus (Husband et al. 2024 systematic review).

## Bike database

`src/data/bikes.ts`: 745 road and gravel models from 31 brands (Trek, Specialized, Giant, Canyon, Cannondale, Merida, Scott, BMC, Cervélo, Pinarello, Bianchi, Colnago, Orbea, Ridley, Cube, Factor, Wilier, Look, Santa Cruz, Fuji, Felt, Kona, Salsa, Focus, Niner, Marin, Surly, All-City, Basso, De Rosa, Lapierre). Numbers come from third-party listings (bikeinsights.com), not the manufacturers, and every entry is marked `verified: false` with a source link. Gravel bikes currently use the road fit rules. Riders whose bike is not listed can type its geometry and save it as a custom bike (stored only in their browser, shown under "My bikes").

## 3D view and camera measuring

- **3D view** (results page): `src/ui/Rider3D.tsx` draws the rider on the recommended bike with three.js from the numbers the fit engine already computed, with pedalling legs (`src/engine/ik.ts`). It loads only when opened.
- **Camera measuring** (body step, beta): `src/ui/CameraMeasure.tsx` takes one standing photo (camera with a timer, or an uploaded photo) and runs Google's open-source MediaPipe pose model **inside the browser**. Nothing is uploaded. `src/engine/bodyFromPose.ts` turns the landmarks into inseam, torso, arm and shoulder width, scaled from the height the user typed. They are estimates (about 2–3 cm); the correction factors in `POSE_FACTORS` are unverified.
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

`src/engine/sizes.ts`: rates every size of the chosen model for the rider (best / works / at the limit / too small / too large), and ranks the newest version of every model in a bike type by its best size. The rider's target hands do not depend on the frame, so they are computed once and only the cockpit solver runs per size.

## Automatic data updates

`scripts/update-bikes.mjs` reads the public bikeinsights.com brand and bike pages (robots.txt allows it, it waits between requests) and merges what it finds into `src/data/bikes.json`. It only keeps pages that pass sanity checks (at least 3 sizes, stack and reach rising with size, plausible angles) and refuses to write if the data set would shrink by more than 10%.

The GitHub Action in `.github/workflows/deploy.yml` runs it on the 1st of every month (or by hand: Actions → Deploy to GitHub Pages → Run workflow), keeps the result only if the tests still pass, commits `Refresh bike data`, and republishes the site. Brands to crawl are listed in `scripts/brands.json`. To run it yourself: `node scripts/update-bikes.mjs --brands=giant,trek`.

## Other

- `ios/` is a Capacitor wrapper for a future App Store release (needs Xcode and a paid Apple Developer account). `npm run ios:sync` copies a fresh build into it.
- `resources/icon.svg` is the app icon source.
