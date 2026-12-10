// Drivetrain for the 3D blueprint, drawn from a real groupset: Shimano 105 R7100 (12-speed).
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

/** Outline of a sprocket with simple tooth shapes, in the x-y plane, metres. */
function toothed(teeth: number, r: number, mat: THREE.LineBasicMaterial) {
  const pts: THREE.Vector3[] = []
  const step = (Math.PI * 2) / teeth
  const tip = r + 3.4
  const flank = r + 1.4
  const root = r - 3.3
  for (let i = 0; i < teeth; i++) {
    const a = i * step
    for (const [f, rad] of [[-0.22, flank], [-0.09, tip], [0.09, tip], [0.22, flank], [0.5, root]] as const) {
      const t = a + f * step
      pts.push(new THREE.Vector3(rad * Math.cos(t) * M, rad * Math.sin(t) * M, 0))
    }
  }
  return new THREE.LineLoop(new THREE.BufferGeometry().setFromPoints(pts), mat)
}

function ring2(r: number, mat: THREE.LineBasicMaterial, z = 0, seg = 32) {
  const pts: THREE.Vector3[] = []
  for (let i = 0; i < seg; i++) {
    const a = (i / seg) * Math.PI * 2
    pts.push(new THREE.Vector3(r * Math.cos(a) * M, r * Math.sin(a) * M, z * M))
  }
  return new THREE.LineLoop(new THREE.BufferGeometry().setFromPoints(pts), mat)
}

/** A stadium (two circles joined by tangents) round two centres, as a closed outline at depth z. */
function stadium(a: V, b: V, r: number, z: number, mat: THREE.LineBasicMaterial) {
  const ang = Math.atan2(b.y - a.y, b.x - a.x)
  const pts: THREE.Vector3[] = []
  for (const [c, from] of [[b, ang - Math.PI / 2], [a, ang + Math.PI / 2]] as const) {
    for (let i = 0; i <= 12; i++) {
      const t = from + (i / 12) * Math.PI
      pts.push(new THREE.Vector3((c.x + r * Math.cos(t)) * M, (c.y + r * Math.sin(t)) * M, z * M))
    }
  }
  return new THREE.LineLoop(new THREE.BufferGeometry().setFromPoints(pts), mat)
}

function segs(points: [number, number, number][], mat: THREE.LineBasicMaterial) {
  return new THREE.LineSegments(
    new THREE.BufferGeometry().setFromPoints(points.map(([x, y, z]) => new THREE.Vector3(x * M, y * M, z * M))),
    mat,
  )
}

/**
 * Builds chainrings, cassette, chain and both derailleurs for a bike whose bottom bracket is at the
 * origin. The drive side is +z. `update(crankDeg)` turns everything with the cranks; pedalling
 * forward means the crank angle decreases (clockwise seen from the drive side).
 */
export function buildDrivetrain(
  hub: V,
  sta: number,
  line: THREE.LineBasicMaterial,
  gear: { ring: number; cog: number } = { ring: 50, cog: 17 },
) {
  const g = GROUPSET
  const group = new THREE.Group()
  const faint = line.clone()
  faint.transparent = true
  faint.opacity = 0.45

  const rRing = pitchRadius(gear.ring)
  const rCog = pitchRadius(gear.cog)
  const rPulley = pitchRadius(g.pulleyTeeth)
  const ringZ = (teeth: number) => g.chainline + (teeth === g.rings[0] ? 1 : -1) * (g.ringSpacing / 2)
  const cogZ = (teeth: number) => g.chainline + (5.5 - g.cogs.indexOf(teeth)) * g.cogSpacing
  const zFront = ringZ(gear.ring)
  const zRear = cogZ(gear.cog)

  // ---- chainrings + spider (turn with the crank) ----
  const rings = new THREE.Group()
  rings.position.set(0, 0, 0)
  for (const t of g.rings) {
    const o = toothed(t, pitchRadius(t), t === gear.ring ? line : faint)
    o.position.z = ringZ(t) * M
    rings.add(o)
  }
  const bcd = 55 // 110 mm bolt circle
  const spider: [number, number, number][] = []
  for (const a of [0, 70, 180, 250]) {
    const t = (a * Math.PI) / 180
    spider.push([20 * Math.cos(t), 20 * Math.sin(t), zFront + 4], [bcd * Math.cos(t), bcd * Math.sin(t), zFront + 4])
  }
  rings.add(segs(spider, line), ring2(bcd, faint, zFront + 4, 40), ring2(20, line, zFront + 4, 20))
  group.add(rings)

  // ---- cassette (turns with the rear wheel) ----
  const cassette = new THREE.Group()
  cassette.position.set(hub.x * M, hub.y * M, 0)
  for (const t of g.cogs) {
    const o = toothed(t, pitchRadius(t), t === gear.cog ? line : faint)
    o.position.z = cogZ(t) * M
    cassette.add(o)
  }
  cassette.add(ring2(17, line, cogZ(11) + 3, 20))
  group.add(cassette)

  // ---- rear derailleur: guide pulley tucked under the cog, cage hanging forward under chain tension ----
  const gap = 6
  const ga = (245 * Math.PI) / 180
  const upper = { x: hub.x + (rCog + gap + rPulley) * Math.cos(ga), y: hub.y + (rCog + gap + rPulley) * Math.sin(ga) }
  const cageTilt = (20 * Math.PI) / 180
  const lower = { x: upper.x + g.cageLength * Math.sin(cageTilt), y: upper.y - g.cageLength * Math.cos(cageTilt) }
  const pulleys = [upper, lower].map((c) => {
    const o = toothed(g.pulleyTeeth, rPulley, line)
    o.position.set(c.x * M, c.y * M, zRear * M)
    group.add(o, (() => {
      const hubRing = ring2(6, line, zRear)
      hubRing.position.set(c.x * M, c.y * M, 0)
      return hubRing
    })())
    return o
  })
  // cage plates either side of the pulleys
  group.add(stadium(upper, lower, rPulley + 7, zRear + 7, line), stadium(upper, lower, rPulley + 7, zRear - 7, faint))
  // parallelogram body: B-knuckle at the hanger, two links down to the P-knuckle above the guide pulley
  const H = { x: hub.x - 6, y: hub.y - 24 }
  const Pk = { x: upper.x + 4, y: upper.y + 12 }
  const zb = zRear + 22
  const ang = Math.atan2(Pk.y - H.y, Pk.x - H.x)
  const nx = -Math.sin(ang) * 9
  const ny = Math.cos(ang) * 9
  const body: [number, number, number][] = [
    [H.x + nx, H.y + ny, zb], [Pk.x + nx, Pk.y + ny, zb],
    [H.x - nx, H.y - ny, zb], [Pk.x - nx, Pk.y - ny, zb],
    [H.x + nx, H.y + ny, zb], [H.x - nx, H.y - ny, zb],
    [Pk.x + nx, Pk.y + ny, zb], [Pk.x - nx, Pk.y - ny, zb],
    [hub.x, hub.y, 0], [H.x, H.y, zb], // hanger
    [Pk.x, Pk.y, zb], [upper.x, upper.y, zRear + 7], // P-knuckle to cage
  ]
  group.add(segs(body, line), stadium(H, { x: H.x - 14, y: H.y + 10 }, 12, zb, line))

  // ---- front derailleur: cage over the big ring, clamped to the seat tube ----
  const big = pitchRadius(g.rings[0])
  const fd: [number, number, number][] = []
  const a0 = (98 * Math.PI) / 180
  const a1 = (150 * Math.PI) / 180
  for (const z of [ringZ(g.rings[0]) + 6, ringZ(g.rings[1]) - 6]) {
    const n = 10
    for (let i = 0; i < n; i++) {
      const t0 = a0 + ((a1 - a0) * i) / n
      const t1 = a0 + ((a1 - a0) * (i + 1)) / n
      fd.push([(big + 5) * Math.cos(t0), (big + 5) * Math.sin(t0), z], [(big + 5) * Math.cos(t1), (big + 5) * Math.sin(t1), z])
      fd.push([(big + 22) * Math.cos(t0), (big + 22) * Math.sin(t0), z], [(big + 22) * Math.cos(t1), (big + 22) * Math.sin(t1), z])
    }
    for (const t of [a0, a1]) fd.push([(big + 5) * Math.cos(t), (big + 5) * Math.sin(t), z], [(big + 22) * Math.cos(t), (big + 22) * Math.sin(t), z])
  }
  const st = Math.PI - (sta * Math.PI) / 180
  const clampR = big + 48
  const mid = (a0 + a1) / 2
  fd.push([(big + 22) * Math.cos(mid), (big + 22) * Math.sin(mid), zFront + 6], [clampR * Math.cos(st), clampR * Math.sin(st), 14])
  group.add(segs(fd, line))
  const clamp = ring2(19, line, 0, 20)
  clamp.position.set(clampR * Math.cos(st) * M, clampR * Math.sin(st) * M, 0)
  clamp.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), new THREE.Vector3(Math.cos(st), Math.sin(st), 0))
  group.add(clamp)

  // ---- chain ----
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

  const ARC = 5
  const perLink = 2 * (2 + 2 * ARC + 3) // segments per link: per side two plate edges, two rounded ends, a pin head
  const buf = new Float32Array(links * perLink * 6)
  const chainGeo = new THREE.BufferGeometry()
  chainGeo.setAttribute('position', new THREE.BufferAttribute(buf, 3))
  const chain = new THREE.LineSegments(chainGeo, line)
  chain.frustumCulled = false
  group.add(chain)

  const rollers: V[] = new Array(links + 1)
  function writeChain(phase: number) {
    for (let j = 0; j <= links; j++) rollers[j] = at(phase + j * pitch)
    let o = 0
    const put = (x: number, y: number, z: number) => {
      buf[o++] = x * M
      buf[o++] = y * M
      buf[o++] = z * M
    }
    for (let j = 0; j < links; j++) {
      const a = rollers[j]
      const b = rollers[j + 1]
      const z = zAt(a)
      const ux = b.x - a.x
      const uy = b.y - a.y
      const ul = Math.hypot(ux, uy) || 1
      const th = Math.atan2(uy, ux)
      const outer = j % 2 === 0
      const h = outer ? 4.4 : 3.9
      const w = outer ? 3.4 : 2.5
      const nx2 = (-uy / ul) * h
      const ny2 = (ux / ul) * h
      for (const side of [1, -1]) {
        const zz = z + side * w
        put(a.x + nx2, a.y + ny2, zz); put(b.x + nx2, b.y + ny2, zz)
        put(a.x - nx2, a.y - ny2, zz); put(b.x - nx2, b.y - ny2, zz)
        for (const [c, from] of [[b, th - Math.PI / 2], [a, th + Math.PI / 2]] as const) {
          for (let i = 0; i < ARC; i++) {
            const t0 = from + (i / ARC) * Math.PI
            const t1 = from + ((i + 1) / ARC) * Math.PI
            put(c.x + h * Math.cos(t0), c.y + h * Math.sin(t0), zz)
            put(c.x + h * Math.cos(t1), c.y + h * Math.sin(t1), zz)
          }
        }
        // pin head
        for (let i = 0; i < 3; i++) {
          const t0 = (i / 3) * Math.PI * 2
          const t1 = ((i + 1) / 3) * Math.PI * 2
          put(a.x + 1.8 * Math.cos(t0), a.y + 1.8 * Math.sin(t0), zz + side * 0.6)
          put(a.x + 1.8 * Math.cos(t1), a.y + 1.8 * Math.sin(t1), zz + side * 0.6)
        }
      }
    }
    chainGeo.attributes.position.needsUpdate = true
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
  }
  update(start)
  return { group, update, links, gear }
}
