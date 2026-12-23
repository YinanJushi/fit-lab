// The rider: a real photo cut out to a black silhouette (Aditya Wardhana, Unsplash licence), with
// white lines on the joints a fit works with. Coordinates are those of the 1600 × 1067 original.
import { useT } from '../i18n'

const BOX = { x: 440, y: 345, width: 740, height: 700 }
const SRC = `${import.meta.env.BASE_URL}rider.webp`
const JOINTS = [[690, 555], [872, 455], [1005, 645], [757, 690], [725, 885]]

/** Welcome picture: the lines draw themselves once. */
export function RiderHero() {
  const t = useT()
  return (
    <svg viewBox="440 345 740 700" preserveAspectRatio="xMidYMax meet" role="img" aria-label={t('s.photo.alt')}>
      <image href={SRC} {...BOX} />
      <path className="ln" pathLength={1} d="M690 555 L872 455 L922 580 L1005 645" />
      <path className="ln ln2" pathLength={1} d="M690 555 L757 690 L725 885" />
      {JOINTS.map(([cx, cy]) => <circle key={cx} className="dot" cx={cx} cy={cy} r={11} />)}
    </svg>
  )
}

/** How to take the side photo: the whole rider and bike inside the camera's frame. */
export function RiderGuide() {
  return (
    <svg className="guide" viewBox="400 310 820 760" preserveAspectRatio="xMidYMid meet" aria-hidden="true">
      <image href={SRC} {...BOX} />
      <path className="corners" d="M420 400V330H490M1130 330H1200V400M1200 980V1050H1130M490 1050H420V980" />
    </svg>
  )
}

export type StageDir = 'up' | 'down' | 'closer' | 'further'

/** The same photo, moved in on the part to change, with an arrow for the way it goes. */
export function RiderStage({ part, dir }: { part: 'saddle' | 'cockpit'; dir: StageDir | null }) {
  const [cx, cy, k] = part === 'saddle' ? [690, 690, 0.8] : [985, 625, 1]
  return (
    <svg viewBox="0 0 400 320" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
      <g className="cam" style={{ transform: `translate(${200 - cx * k}px, ${160 - cy * k}px) scale(${k})` }}>
        <image href={SRC} {...BOX} />
        <g className={`arrow-mark ${part === 'saddle' ? 'on' : ''}`}>
          <path d="M768 867 L683 597" />
          {dir === 'down' ? <path d="M590 540 V670 M562 640 L590 670 L618 640" /> : <path d="M590 670 V540 M562 570 L590 540 L618 570" />}
        </g>
        <g className={`arrow-mark ${part === 'cockpit' ? 'on' : ''}`}>
          {dir === 'closer' && <path d="M1100 560 H975 M1005 532 L975 560 L1005 588" />}
          {dir === 'further' && <path d="M975 560 H1100 M1070 532 L1100 560 L1070 588" />}
          {dir === 'up' && <path d="M1080 640 V510 M1052 540 L1080 510 L1108 540" />}
          {dir === 'down' && <path d="M1080 510 V640 M1052 610 L1080 640 L1108 610" />}
        </g>
      </g>
    </svg>
  )
}

const BODY = 'M60 38C61.9 38.0 64.6 38.2 66 40C67.4 41.8 66.4 46.8 69 49C71.6 51.2 78.8 51.6 82 54C85.2 56.4 87.4 58.2 89 64C90.6 69.8 90.9 81.4 92 90C93.1 98.6 94.7 109.0 96 118C97.3 127.0 99.5 139.8 100 146C100.5 152.2 100.1 155.1 99 157C97.9 158.9 94.3 159.8 93 158C91.7 156.2 92.1 152.1 91 146C89.9 139.9 87.6 128.3 86 120C84.4 111.7 82.1 100.1 81 94C79.9 87.9 79.6 80.4 79 82C78.4 83.6 76.8 96.6 77 104C77.2 111.4 79.2 120.3 80 128C80.8 135.7 82.0 142.1 82 152C82.0 161.9 80.6 180.1 80 190C79.4 199.9 78.5 206.3 78 214C77.5 221.7 78.0 228.4 77 238C76.0 247.6 72.5 266.6 72 274C71.5 281.4 73.4 281.3 74 284C74.6 286.7 77.6 289.9 76 291C74.4 292.1 65.9 293.4 64 291C62.1 288.6 64.0 284.5 64 276C64.0 267.5 64.2 248.2 64 238C63.8 227.8 63.5 224.5 63 212C62.5 199.5 61.6 168.3 61 160C60.4 151.7 59.6 151.7 59 160C58.4 168.3 57.5 199.5 57 212C56.5 224.5 56.2 227.8 56 238C55.8 248.2 56.0 267.5 56 276C56.0 284.5 57.9 288.6 56 291C54.1 293.4 45.6 292.1 44 291C42.4 289.9 45.4 286.7 46 284C46.6 281.3 48.5 281.4 48 274C47.5 266.6 44.0 247.6 43 238C42.0 228.4 42.5 221.7 42 214C41.5 206.3 40.6 199.9 40 190C39.4 180.1 38.0 161.9 38 152C38.0 142.1 39.2 135.7 40 128C40.8 120.3 42.8 111.4 43 104C43.2 96.6 41.6 83.6 41 82C40.4 80.4 40.1 87.9 39 94C37.9 100.1 35.6 111.7 34 120C32.4 128.3 30.1 139.9 29 146C27.9 152.1 28.3 156.2 27 158C25.7 159.8 22.1 158.9 21 157C19.9 155.1 19.5 152.2 20 146C20.5 139.8 22.7 127.0 24 118C25.3 109.0 26.9 98.6 28 90C29.1 81.4 29.4 69.8 31 64C32.6 58.2 34.8 56.4 38 54C41.2 51.6 48.4 51.2 51 49C53.6 46.8 52.6 41.8 54 40C55.4 38.2 58.1 38.0 60 38Z'
const LINES: Record<string, string> = {
  height: 'M4 8H18M11 8V291M4 291H18',
  inseam: 'M72 162H130M123 162V291M116 291H130',
  torso: 'M48 62L53 150',
  arm: 'M96 62L108 152',
  shoulderWidth: 'M48 60H96',
}

/** Standing figure; the measurement being typed is marked. */
export function BodyFigure({ active }: { active: string }) {
  return (
    <svg className="figure" viewBox="0 0 140 300" aria-hidden="true">
      <g transform="translate(12 0)" fill="var(--ink)"><ellipse cx="60" cy="23" rx="12" ry="15.5" /><path d={BODY} /></g>
      {Object.entries(LINES).map(([k, d]) => (
        (k === 'height' || k === 'inseam' || k === active) && <path key={k} className={k === active ? 'm on' : 'm'} d={d} />
      ))}
    </svg>
  )
}
