// Drivetrain for the 3D view, drawn from a real groupset: Shimano 105 R7100 (12-speed).
// Sources:
//   - Chain pitch 12.7 mm (1/2 in), the same for every bicycle chain. Park Tool, "Chain Compatibility".
//   - 11/12-speed chain outer width about 5.5 mm. Park Tool, same page.
//   - Crankset FC-R7100 50-34T; cassette CS-R7100 11-34T (11-12-13-14-15-17-19-21-24-27-30-34);
//     RD-R7100 is a single medium cage, max low sprocket 36T. bike.shimano.com product pages.
//   - Road chainline 43.5 mm (Shimano Hollowtech II road standard).
// Sprocket and chainring sizes follow from the pitch: pitch radius = p / (2 sin(pi / teeth)).
// Cog spacing, ring spacing and derailleur link lengths are drawing approximations, not specs.
import * as THREE from 'three'

const M = 0.001
export const PITCH = 12.7
export const GROUPSET = {
  name: 'Shimano 105 R7100',
  rings: [50, 34],
  cogs: [11, 12, 13, 14, 15, 17, 19, 21, 24, 27, 30, 34],
  pulleyTeeth: 11,
  chainline: 43.5,
  /** approximate centre-to-centre spacing, mm */
  ringSpacing: 7.4,
  cogSpacing: 3.5,
  /** approximate upper-to-lower pulley distance of the medium cage, mm */
  cageLength: 78,
}

type V = { x: number; y: number }
export const pitchRadius = (teeth: number) => PITCH / (2 * Math.sin(Math.PI / teeth))

interface Wheel {
  c: V
  r: number
  /** +1 the chain runs anticlockwise round it, -1 clockwise (seen from the drive side) */
  k: 1 | -1
}

/**
 * Closed chain path round a loop of sprockets, in the order the chain travels. Each straight run is
 * the tangent that leaves one sprocket and meets the next in their directions of travel.
 */
export function beltPath(ws: Wheel[]): V[] {
  const n = ws.length
  const exitA: number[] = []
  const entryA: number[] = []
  for (let i = 0; i < n; i++) {
    const A = ws[i]
    const B = ws[(i + 1) % n]
    const dx = B.c.x - A.c.x
    const dy = B.c.y - A.c.y
    const L = Math.hypot(dx, dy)
    const m = A.k * A.r - B.k * B.r
    const th = Math.atan2(dy, dx) + Math.asin(Math.max(-1, Math.min(1, m / L)))
    // the point whose direction of travel is th sits on the right of it (anticlockwise) or the left
    const rx = Math.sin(th)
    const ry = -Math.cos(th)
    exitA[i] = Math.atan2(A.k * ry, A.k * rx)
    entryA[(i + 1) % n] = Math.atan2(B.k * ry, B.k * rx)
  }
  const pts: V[] = []
  for (let i = 0; i < n; i++) {
    const w = ws[i]
    const a0 = entryA[i]
    let a1 = exitA[i]
    if (w.k === 1) while (a1 < a0) a1 += Math.PI * 2
    else while (a1 > a0) a1 -= Math.PI * 2
    const steps = Math.max(2, Math.ceil((Math.abs(a1 - a0) * w.r) / 2))
    for (let j = 0; j <= steps; j++) {
      const a = a0 + ((a1 - a0) * j) / steps
      pts.push({ x: w.c.x + w.r * Math.cos(a), y: w.c.y + w.r * Math.sin(a) })
    }
  }
  return pts
}

export interface DriveMats {
  steel: THREE.Material
  alloy: THREE.Material
  dark: THREE.Material
  chain: THREE.Material
}

/** Sprocket outline with simple tooth shapes, mm, in the x-y plane. */
function toothShape(teeth: number, r: number, hole?: number) {
  const s = new THREE.Shape()
  const step = (Math.PI * 2) / teeth
  const tip = r + 3.4
  const flank = r + 1.4
  const root = r - 3.3
  let first = true
  for (let i = 0; i < teeth; i++) {
    const a = i * step
    for (const [f, rad] of [[-0.22, flank], [-0.09, tip], [0.09, tip], [0.22, flank], [0.5, root]] as const) {
      const t = a + f * step
      if (first) s.moveTo(rad * Math.cos(t), rad * Math.sin(t))
      else s.lineTo(rad * Math.cos(t), rad * Math.sin(t))
      first = false
    }
  }
  if (hole) {
    const h = new THREE.Path()
    h.absarc(0, 0, hole, 0, Math.PI * 2, true)
    s.holes.push(h)
  }
  return s
}

function plate(shape: THREE.Shape, thick: number, mat: THREE.Material, z: number, curve = 6) {
  const g = new THREE.ExtrudeGeometry(shape, { depth: thick, bevelEnabled: false, curveSegments: curve })
  g.translate(0, 0, -thick / 2)
  g.scale(M, M, M)
  const m = new THREE.Mesh(g, mat)
  m.position.z = z * M
  return m
}

function stadiumShape(a: V, b: V, r: number) {
  const ang = Math.atan2(b.y - a.y, b.x - a.x)
  const s = new THREE.Shape()
  s.absarc(b.x, b.y, r, ang - Math.PI / 2, ang + Math.PI / 2, false)
  s.absarc(a.x, a.y, r, ang + Math.PI / 2, ang + (Math.PI * 3) / 2, false)
  return s
}

function cyl(r: number, len: number, mat: THREE.Material, seg = 20) {
  const g = new THREE.CylinderGeometry(r * M, r * M, len * M, seg)
  g.rotateX(Math.PI / 2) // axis along z
  return new THREE.Mesh(g, mat)
}

/**
 * Builds chainrings, cassette, chain and both derailleurs for a bike whose bottom bracket is at the
 * origin. The drive side is +z. `update(crankDeg)` turns everything with the cranks; pedalling
 * forward means the crank angle decreases (clockwise seen from the drive side).
 */
export function buildDrivetrain(hub: V, sta: number, mats: DriveMats, gear: { ring: number; cog: number } = { ring: 50, cog: 17 }) {
  const g = GROUPSET
  const group = new THREE.Group()

  const rRing = pitchRadius(gear.ring)
  const rCog = pitchRadius(gear.cog)
  const rPulley = pitchRadius(g.pulleyTeeth)
  const ringZ = (teeth: number) => g.chainline + (teeth === g.rings[0] ? 1 : -1) * (g.ringSpacing / 2)
  const cogZ = (teeth: number) => g.chainline + (5.5 - g.cogs.indexOf(teeth)) * g.cogSpacing
  const zFront = ringZ(gear.ring)
  const zRear = cogZ(gear.cog)

  // ---- chainrings + four-arm spider (turn with the crank) ----
  const rings = new THREE.Group()
  for (const t of g.rings) rings.add(plate(toothShape(t, pitchRadius(t), pitchRadius(t) - 14), 4, mats.alloy, ringZ(t), 4))
  const bcd = 55 // 110 mm bolt circle
  for (const a of [0, 70, 180, 250]) {
    const t = (a * Math.PI) / 180
    const arm = plate(stadiumShape({ x: 12 * Math.cos(t), y: 12 * Math.sin(t) }, { x: (bcd + 6) * Math.cos(t), y: (bcd + 6) * Math.sin(t) }, 9), 8, mats.alloy, zFront + 6)
    rings.add(arm)
    const bolt = cyl(5, 14, mats.steel, 12)
    bolt.position.set(bcd * Math.cos(t) * M, bcd * Math.sin(t) * M, g.chainline * M)
    rings.add(bolt)
  }
  const boss = cyl(24, 14, mats.alloy, 28)
  boss.position.z = (zFront + 6) * M
  rings.add(boss)
  group.add(rings)

  // ---- cassette (turns with the rear wheel) ----
  const cassette = new THREE.Group()
  cassette.position.set(hub.x * M, hub.y * M, 0)
  for (const t of g.cogs) cassette.add(plate(toothShape(t, pitchRadius(t), 17), 1.6, mats.steel, cogZ(t), 3))
  const body = cyl(17, g.cogs.length * g.cogSpacing + 2, mats.dark)
  body.position.z = g.chainline * M
  cassette.add(body)
  const lock = cyl(19, 3, mats.steel)
  lock.position.z = (cogZ(11) + 3) * M
  cassette.add(lock)
  group.add(cassette)

  // ---- rear derailleur: guide pulley tucked under the cog, cage hanging forward under chain tension ----
  const gap = 6
  const ga = (245 * Math.PI) / 180
  const upper = { x: hub.x + (rCog + gap + rPulley) * Math.cos(ga), y: hub.y + (rCog + gap + rPulley) * Math.sin(ga) }
  const cageTilt = (20 * Math.PI) / 180
  const lower = { x: upper.x + g.cageLength * Math.sin(cageTilt), y: upper.y - g.cageLength * Math.cos(cageTilt) }
  const pulleys = [upper, lower].map((c) => {
    const p = new THREE.Group()
    p.position.set(c.x * M, c.y * M, 0)
    p.add(plate(toothShape(g.pulleyTeeth, rPulley, 4), 2.6, mats.dark, zRear, 3))
    const axle = cyl(5, 18, mats.steel, 12)
    axle.position.z = zRear * M
    p.add(axle)
    group.add(p)
    return p
  })
  group.add(plate(stadiumShape(upper, lower, rPulley + 8), 2, mats.alloy, zRear + 7, 10))
  group.add(plate(stadiumShape(upper, lower, rPulley + 6), 2, mats.alloy, zRear - 7, 10))
  // parallelogram body: B-knuckle at the hanger, two links, P-knuckle above the guide pulley
  const H = { x: hub.x - 6, y: hub.y - 26 }
  const Pk = { x: upper.x + 4, y: upper.y + 16 }
  const zb = zRear + 24
  const bKnuckle = new THREE.Mesh(new THREE.BoxGeometry(0.036, 0.03, 0.026), mats.dark)
  bKnuckle.position.set((H.x - 4) * M, (H.y + 6) * M, zb * M)
  group.add(bKnuckle)
  const pKnuckle = new THREE.Mesh(new THREE.BoxGeometry(0.026, 0.024, 0.03), mats.dark)
  pKnuckle.position.set(Pk.x * M, Pk.y * M, (zb - 6) * M)
  group.add(pKnuckle)
  const ang = Math.atan2(Pk.y - H.y, Pk.x - H.x)
  for (const off of [-8, 8]) {
    const nx = -Math.sin(ang) * off
    const ny = Math.cos(ang) * off
    group.add(plate(stadiumShape({ x: H.x + nx, y: H.y + ny }, { x: Pk.x + nx, y: Pk.y + ny }, 5), 10, off < 0 ? mats.dark : mats.alloy, zb + (off < 0 ? 0 : 4)))
  }
  const hanger = plate(stadiumShape({ x: hub.x, y: hub.y }, H, 9), 5, mats.alloy, 74)
  group.add(hanger)

  // ---- front derailleur: cage over the big ring, clamped to the seat tube ----
  const big = pitchRadius(g.rings[0])
  const a0 = (98 * Math.PI) / 180
  const a1 = (150 * Math.PI) / 180
  const cage = new THREE.Shape()
  cage.absarc(0, 0, big + 22, a0, a1, false)
  cage.absarc(0, 0, big + 6, a1, a0, true)
  group.add(plate(cage, 1.6, mats.alloy, ringZ(g.rings[0]) + 7, 24))
  group.add(plate(cage, 1.6, mats.alloy, ringZ(g.rings[1]) - 7, 24))
  const st = Math.PI - (sta * Math.PI) / 180
  const clampR = big + 46
  const fdBody = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.028, 0.03), mats.dark)
  const midA = (a0 + a1) / 2
  fdBody.position.set((big + 30) * Math.cos(midA) * M, (big + 30) * Math.sin(midA) * M, (zFront + 4) * M)
  group.add(fdBody)
  const band = new THREE.Mesh(new THREE.TorusGeometry(0.022, 0.003, 8, 24), mats.alloy)
  band.position.set(clampR * Math.cos(st) * M, clampR * Math.sin(st) * M, 0)
  band.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), new THREE.Vector3(Math.cos(st), Math.sin(st), 0))
  group.add(band)

  // ---- chain: instanced link plates and rollers ----
  const path = beltPath([
    { c: { x: 0, y: 0 }, r: rRing, k: -1 },
    { c: lower, r: rPulley, k: -1 },
    { c: upper, r: rPulley, k: 1 },
    { c: hub, r: rCog, k: -1 },
  ])
  const cum = [0]
  for (let i = 1; i <= path.length; i++) {
    const a = path[i - 1]
    const b = path[i % path.length]
    cum.push(cum[i - 1] + Math.hypot(b.x - a.x, b.y - a.y))
  }
  const total = cum[cum.length - 1]
  const links = Math.round(total / PITCH)
  const pitch = total / links
  const at = (s: number): V => {
    s = ((s % total) + total) % total
    let lo = 0
    let hi = path.length
    while (hi - lo > 1) {
      const mid = (lo + hi) >> 1
      if (cum[mid] <= s) lo = mid
      else hi = mid
    }
    const a = path[lo]
    const b = path[(lo + 1) % path.length]
    const f = (s - cum[lo]) / (cum[lo + 1] - cum[lo] || 1)
    return { x: a.x + (b.x - a.x) * f, y: a.y + (b.y - a.y) * f }
  }
  const zAt = (p: V) => zFront + (zRear - zFront) * Math.max(0, Math.min(1, p.x / hub.x))

  // a link plate drawn from one roller (origin) to the next (+x, one pitch along)
  const plateGeo = (h: number) => {
    const s = stadiumShape({ x: 0, y: 0 }, { x: PITCH, y: 0 }, h / 2)
    const geo = new THREE.ExtrudeGeometry(s, { depth: 0.9, bevelEnabled: false, curveSegments: 6 })
    geo.translate(0, 0, -0.45)
    geo.scale(M, M, M)
    return geo
  }
  const outerPlates = new THREE.InstancedMesh(plateGeo(8.8), mats.chain, links + 2)
  const innerPlates = new THREE.InstancedMesh(plateGeo(7.8), mats.chain, links + 2)
  const rollerGeo = new THREE.CylinderGeometry(3.9 * M, 3.9 * M, 5.2 * M, 10)
  rollerGeo.rotateX(Math.PI / 2)
  const rollers = new THREE.InstancedMesh(rollerGeo, mats.dark, links + 2)
  for (const im of [outerPlates, innerPlates, rollers]) {
    im.frustumCulled = false
    im.castShadow = true
    group.add(im)
  }
  const mtx = new THREE.Matrix4()
  const q = new THREE.Quaternion()
  const pos = new THREE.Vector3()
  const one = new THREE.Vector3(1, 1, 1)
  const zAxis = new THREE.Vector3(0, 0, 1)
  const pts: V[] = new Array(links + 1)
  function writeChain(phase: number) {
    for (let j = 0; j <= links; j++) pts[j] = at(phase + j * pitch)
    let o = 0
    let i = 0
    for (let j = 0; j < links; j++) {
      const a = pts[j]
      const b = pts[j + 1]
      const z = zAt(a)
      q.setFromAxisAngle(zAxis, Math.atan2(b.y - a.y, b.x - a.x))
      rollers.setMatrixAt(j, mtx.compose(pos.set(a.x * M, a.y * M, z * M), q, one))
      // outer and inner links alternate; each has a plate on both sides
      const outer = j % 2 === 0
      const w = outer ? 3.4 : 2.5
      const im = outer ? outerPlates : innerPlates
      for (const side of [1, -1]) {
        const k = outer ? o++ : i++
        im.setMatrixAt(k, mtx.compose(pos.set(a.x * M, a.y * M, (z + side * w) * M), q, one))
      }
    }
    outerPlates.count = o
    innerPlates.count = i
    for (const im of [outerPlates, innerPlates, rollers]) im.instanceMatrix.needsUpdate = true
  }

  const start = -90
  function update(crankDeg: number) {
    const turn = ((start - crankDeg) * Math.PI) / 180 // radians turned forward since the start
    const s = rRing * turn // chain travel, mm
    rings.rotation.z = -turn
    cassette.rotation.z = -turn * (gear.ring / gear.cog)
    pulleys[0].rotation.z = s / rPulley // guide pulley runs anticlockwise
    pulleys[1].rotation.z = -s / rPulley // tension pulley clockwise
    writeChain(s)
    return turn * (gear.ring / gear.cog) // rear wheel turn, radians
  }
  update(start)
  return { group, update, links, gear }
}
