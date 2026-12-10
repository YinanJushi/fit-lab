// A realistic aero race bike, modelled after the shapes of a modern all-round race bike (dropped seat
// stays, truncated-airfoil tubes, integrated bar-stem, deep carbon wheels, disc brakes). It is built
// from the rider's frame numbers, so it changes with size and geometry instead of being a fixed mesh.
// No brand names or logos are drawn.
import * as THREE from 'three'
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js'

export const M = 0.001
export type V2 = { x: number; y: number }
export const v3 = (x: number, y: number, z = 0) => new THREE.Vector3(x * M, y * M, z * M)

export interface BikeMats {
  paint: THREE.MeshPhysicalMaterial
  carbon: THREE.MeshStandardMaterial
  rubber: THREE.MeshStandardMaterial
  metal: THREE.MeshStandardMaterial
  alloy: THREE.MeshStandardMaterial
  dark: THREE.MeshStandardMaterial
  chain: THREE.MeshStandardMaterial
}

export function makeBikeMats(): BikeMats {
  return {
    // deep red gloss paint with a clear coat, like a lacquered carbon frame
    paint: new THREE.MeshPhysicalMaterial({ color: '#9e1b2a', metalness: 0.35, roughness: 0.32, clearcoat: 1, clearcoatRoughness: 0.08 }),
    carbon: new THREE.MeshStandardMaterial({ color: '#16181c', metalness: 0.2, roughness: 0.38 }),
    rubber: new THREE.MeshStandardMaterial({ color: '#1a1a1a', metalness: 0, roughness: 0.92 }),
    metal: new THREE.MeshStandardMaterial({ color: '#c9ced6', metalness: 1, roughness: 0.28 }),
    alloy: new THREE.MeshStandardMaterial({ color: '#3a3e45', metalness: 0.8, roughness: 0.35 }),
    dark: new THREE.MeshStandardMaterial({ color: '#202328', metalness: 0.3, roughness: 0.6 }),
    chain: new THREE.MeshStandardMaterial({ color: '#8d949d', metalness: 0.9, roughness: 0.4 }),
  }
}

type Section = (t: number) => [number, number]

/**
 * Sweeps a cross-section along a path (points in metres). The section is `a` mm across the first
 * axis (initially `hint`, usually the width of the bike) and `b` mm along the second. With `lead`,
 * the side facing `lead` is round and the other is squared off, like a truncated airfoil.
 */
export function loft(
  pts: THREE.Vector3[],
  section: Section,
  opts: { hint?: THREE.Vector3; lead?: THREE.Vector3; radial?: number; segs?: number; caps?: boolean } = {},
) {
  const radial = opts.radial ?? 24
  const curve = pts.length > 2 ? new THREE.CatmullRomCurve3(pts, false, 'centripetal') : new THREE.LineCurve3(pts[0], pts[1])
  const segs = opts.segs ?? (pts.length > 2 ? 40 : 6)
  const hint = opts.hint ?? new THREE.Vector3(0, 0, 1)
  const pos: number[] = []
  const idx: number[] = []
  let A = new THREE.Vector3()
  const rings: THREE.Vector3[][] = []
  for (let i = 0; i <= segs; i++) {
    const t = i / segs
    const p = curve.getPointAt(t)
    const T = curve.getTangentAt(t).normalize()
    if (i === 0) {
      A.copy(hint).addScaledVector(T, -hint.dot(T))
      if (A.lengthSq() < 1e-8) A.set(0, 1, 0).addScaledVector(T, -T.y)
    } else A.addScaledVector(T, -A.dot(T))
    A.normalize()
    const B = new THREE.Vector3().crossVectors(T, A)
    const roundSign = opts.lead ? Math.sign(B.dot(opts.lead)) || 1 : 0
    const [a, b] = section(t)
    const ring: THREE.Vector3[] = []
    for (let k = 0; k < radial; k++) {
      const phi = (k / radial) * Math.PI * 2
      const c = Math.cos(phi)
      const s = Math.sin(phi)
      const n = roundSign !== 0 && s * roundSign < 0 ? 5 : 2 // squarer on the trailing side
      const ca = Math.sign(c) * Math.abs(c) ** (2 / n) * (a / 2)
      const cb = Math.sign(s) * Math.abs(s) ** (2 / n) * (b / 2)
      const v = p.clone().addScaledVector(A, ca * M).addScaledVector(B, cb * M)
      ring.push(v)
      pos.push(v.x, v.y, v.z)
    }
    rings.push(ring)
  }
  for (let i = 0; i < segs; i++) {
    for (let k = 0; k < radial; k++) {
      const a = i * radial + k
      const b = i * radial + ((k + 1) % radial)
      const c = a + radial
      const d = b + radial
      idx.push(a, c, b, b, c, d)
    }
  }
  if (opts.caps !== false) {
    for (const [ri, flip] of [[0, true], [segs, false]] as const) {
      const ring = rings[ri]
      const center = ring.reduce((s, v) => s.add(v), new THREE.Vector3()).multiplyScalar(1 / ring.length)
      const base = pos.length / 3
      pos.push(center.x, center.y, center.z)
      ring.forEach((v) => pos.push(v.x, v.y, v.z))
      for (let k = 0; k < radial; k++) {
        const a = base + 1 + k
        const b = base + 1 + ((k + 1) % radial)
        if (flip) idx.push(base, b, a)
        else idx.push(base, a, b)
      }
    }
  }
  const geo = new THREE.BufferGeometry()
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  geo.setIndex(idx)
  geo.computeVertexNormals()
  return geo
}

const lerp = (a: number, b: number, t: number) => a + (b - a) * t
const mesh = (g: THREE.BufferGeometry, m: THREE.Material) => new THREE.Mesh(g, m)

export function roundBox(w: number, h: number, d: number, r: number, m: THREE.Material) {
  return mesh(new RoundedBoxGeometry(w * M, h * M, d * M, 3, r * M), m)
}

/** A wheel: deep carbon rim, tyre, bladed spokes, hub and disc rotor. `spin` turns it. */
function wheel(hub: V2, depth: number, axle: number, rotorZ: number, mats: BikeMats) {
  const spin = new THREE.Group()
  const outer = new THREE.Group()
  outer.position.copy(v3(hub.x, hub.y))
  outer.add(spin)

  // tyre: 700 x 28c, 622 mm bead seat, so about 678 mm across
  const tyre = mesh(new THREE.TorusGeometry(0.3252, 0.0138, 18, 96), mats.rubber)
  spin.add(tyre)

  // rim: a hollow U section swept round the axle
  const rIn = 311 - depth
  const prof: [number, number][] = [
    [312, 10.5], [306, 13.5], [290, 14.8], [270, 14.2], [rIn + 18, 11], [rIn + 5, 6], [rIn, 0],
    [rIn + 5, -6], [rIn + 18, -11], [270, -14.2], [290, -14.8], [306, -13.5], [312, -10.5], [312, 10.5],
  ]
  const rim = mesh(new THREE.LatheGeometry(prof.map(([r, z]) => new THREE.Vector2(r * M, z * M)), 120), mats.carbon)
  rim.rotation.x = Math.PI / 2
  spin.add(rim)

  // hub body and flanges
  const hubBody = mesh(new THREE.CylinderGeometry(0.014, 0.014, axle * M, 24), mats.alloy)
  hubBody.rotation.x = Math.PI / 2
  spin.add(hubBody)
  for (const z of [-axle / 2 + 14, axle / 2 - 14]) {
    const f = mesh(new THREE.CylinderGeometry(0.024, 0.024, 0.004, 28), mats.alloy)
    f.rotation.x = Math.PI / 2
    f.position.z = z * M
    spin.add(f)
  }

  // 24 bladed spokes, alternating flanges, slightly tangential
  const count = 24
  const spokeGeo = new THREE.BoxGeometry(0.0022, 1, 0.0009)
  const spokes = new THREE.InstancedMesh(spokeGeo, mats.dark, count)
  const mtx = new THREE.Matrix4()
  const q = new THREE.Quaternion()
  for (let i = 0; i < count; i++) {
    const side = i % 2 === 0 ? 1 : -1
    const a = (i / count) * Math.PI * 2
    const a0 = a + side * 0.12
    const from = new THREE.Vector3(22 * Math.cos(a0) * M, 22 * Math.sin(a0) * M, side * (axle / 2 - 14) * M)
    const to = new THREE.Vector3((rIn + 4) * Math.cos(a) * M, (rIn + 4) * Math.sin(a) * M, 0)
    const d = to.clone().sub(from)
    const len = d.length()
    q.setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize())
    mtx.compose(from.clone().add(to).multiplyScalar(0.5), q, new THREE.Vector3(1, len, 1))
    spokes.setMatrixAt(i, mtx)
  }
  spin.add(spokes)

  // 160 mm disc rotor on the non-drive side
  const band = new THREE.Shape()
  band.absarc(0, 0, 80, 0, Math.PI * 2, false)
  const hole = new THREE.Path()
  hole.absarc(0, 0, 64, 0, Math.PI * 2, true)
  band.holes.push(hole)
  const rotorGeo = new THREE.ExtrudeGeometry(band, { depth: 1.8, bevelEnabled: false, curveSegments: 64 })
  rotorGeo.scale(M, M, M)
  const rotor = mesh(rotorGeo, mats.metal)
  rotor.position.z = rotorZ * M
  spin.add(rotor)
  for (let i = 0; i < 6; i++) {
    const arm = roundBox(48, 7, 2, 1, mats.metal)
    const a = (i / 6) * Math.PI * 2
    arm.position.set(42 * Math.cos(a) * M, 42 * Math.sin(a) * M, rotorZ * M)
    arm.rotation.z = a
    spin.add(arm)
  }

  // thru-axle ends
  const ax = mesh(new THREE.CylinderGeometry(0.008, 0.008, (axle + 16) * M, 16), mats.metal)
  ax.rotation.x = Math.PI / 2
  outer.add(ax)
  return { group: outer, spin }
}

function caliper(hub: V2, angleDeg: number, z: number, mats: BikeMats) {
  const a = (angleDeg * Math.PI) / 180
  const c = roundBox(52, 24, 26, 6, mats.dark)
  c.position.copy(v3(hub.x + 78 * Math.cos(a), hub.y + 78 * Math.sin(a), z))
  c.rotation.z = a + Math.PI / 2
  return c
}

export interface BikeInput {
  sta: number
  hta: number
  headTop: V2
  headBot: V2
  seatTop: V2
  hubR: V2
  hubF: V2
  saddle: V2
  saddleHeight: number
  stemClamp: V2
  hands: V2
  barW: number
  spacers: number
}

export function buildBike(p: BikeInput, mats: BikeMats) {
  const group = new THREE.Group()
  const add = (m: THREE.Object3D) => {
    group.add(m)
    return m
  }
  const sta = (p.sta * Math.PI) / 180
  const hta = (p.hta * Math.PI) / 180
  const seatAxis = { x: -Math.cos(sta), y: Math.sin(sta) } // up the seat tube
  const headAxis = { x: -Math.cos(hta), y: Math.sin(hta) } // up the head tube
  const along = (o: V2, d: V2, l: number) => ({ x: o.x + d.x * l, y: o.y + d.y * l })
  const fwd = new THREE.Vector3(1, 0, 0)
  const Z = new THREE.Vector3(0, 0, 1)

  // ---- frame ----
  const bb = mesh(new THREE.CylinderGeometry(0.024, 0.024, 0.086, 32), mats.paint)
  bb.rotation.x = Math.PI / 2
  add(bb)

  // head tube, tapered 1-1/8" to 1-1/2"
  const htBot = along(p.headBot, headAxis, -6)
  const htTop = along(p.headTop, headAxis, 4)
  add(mesh(loft([v3(htBot.x, htBot.y), v3(htTop.x, htTop.y)], (t) => [lerp(56, 45, t), lerp(64, 52, t)], { hint: Z, lead: fwd }), mats.paint))

  // down tube: deep truncated airfoil, flaring into the bottom bracket
  const dtTop = along(p.headBot, headAxis, 30)
  add(mesh(loft([v3(dtTop.x, dtTop.y), v3(dtTop.x * 0.5 + 8, dtTop.y * 0.5 - 6), v3(14, 12)], (t) => [lerp(46, 66, t), lerp(56, 50, t)], { hint: Z, lead: fwd }), mats.paint))

  // seat tube
  const stTop = along(p.seatTop, seatAxis, 18)
  add(mesh(loft([v3(-4, 14), v3(stTop.x, stTop.y)], (t) => [lerp(56, 32, Math.min(1, t * 1.6)), lerp(50, 40, t)], { hint: Z, lead: fwd }), mats.paint))

  // top tube, gently sloping, slimmer at the seat cluster
  const ttFront = along(p.headTop, headAxis, -22)
  const ttRear = along(p.seatTop, seatAxis, -14)
  const ttMid = { x: (ttFront.x + ttRear.x) / 2, y: (ttFront.y + ttRear.y) / 2 + 5 }
  add(mesh(loft([v3(ttFront.x, ttFront.y), v3(ttMid.x, ttMid.y), v3(ttRear.x, ttRear.y)], (t) => [lerp(40, 28, t), lerp(36, 28, t)], { hint: Z }), mats.paint))

  // dropped seat stays and chain stays
  const ssTop = along(p.seatTop, seatAxis, -110)
  for (const s of [-1, 1]) {
    add(mesh(loft([v3(ssTop.x, ssTop.y, s * 16), v3((ssTop.x + p.hubR.x) / 2, (ssTop.y + p.hubR.y) / 2 + 6, s * 48), v3(p.hubR.x + 8, p.hubR.y + 10, s * 70)], (t) => [lerp(16, 11, t), lerp(22, 14, t)], { hint: Z }), mats.paint))
    add(mesh(loft([v3(-30, 4, s * 34), v3((p.hubR.x - 30) / 2, (p.hubR.y + 4) / 2 - 4, s * 58), v3(p.hubR.x + 10, p.hubR.y - 4, s * 70)], (t) => [lerp(22, 12, t), lerp(36, 16, t)], { hint: Z }), mats.paint))
    const drop = roundBox(34, 30, 8, 3, mats.paint)
    drop.position.copy(v3(p.hubR.x, p.hubR.y, s * 72))
    add(drop)
  }

  // fork: crown plus two curved blades
  const crown = roundBox(58, 28, 92, 12, mats.paint)
  crown.position.copy(v3(p.headBot.x + 4, p.headBot.y - 12))
  crown.rotation.z = -(Math.PI / 2 - hta)
  add(crown)
  for (const s of [-1, 1]) {
    const top = { x: p.headBot.x + 6, y: p.headBot.y - 18 }
    const mid = { x: (top.x + p.hubF.x) / 2 + 8, y: (top.y + p.hubF.y) / 2 }
    add(mesh(loft([v3(top.x, top.y, s * 38), v3(mid.x, mid.y, s * 50), v3(p.hubF.x + 6, p.hubF.y + 8, s * 54)], (t) => [lerp(24, 14, t), lerp(44, 22, t)], { hint: Z, lead: fwd }), mats.paint))
    const drop = roundBox(28, 26, 8, 3, mats.paint)
    drop.position.copy(v3(p.hubF.x, p.hubF.y, s * 55))
    add(drop)
  }

  // ---- seatpost, clamp, saddle ----
  const onFrame = along({ x: 0, y: 0 }, seatAxis, p.saddleHeight)
  const postTop = along(onFrame, seatAxis, -38)
  add(mesh(loft([v3(stTop.x, stTop.y), v3(postTop.x, postTop.y)], () => [26, 40], { hint: Z, lead: fwd }), mats.carbon))
  const clamp = roundBox(54, 22, 30, 6, mats.alloy)
  clamp.position.copy(v3(postTop.x, postTop.y + 8))
  add(clamp)
  // rails from the clamp to the saddle shell
  for (const s of [-1, 1]) {
    add(mesh(loft([v3(p.saddle.x - 80, p.saddle.y - 18, s * 22), v3(postTop.x, postTop.y + 18, s * 22), v3(p.saddle.x + 60, p.saddle.y - 18, s * 16)], () => [7, 7], { hint: Z, radial: 10 }), mats.metal))
  }
  add(saddle(p.saddle, mats))

  // ---- cockpit: spacers, integrated bar-stem, hoods and levers ----
  const stackTop = along(p.headTop, headAxis, Math.max(4, p.spacers))
  add(mesh(loft([v3(p.headTop.x, p.headTop.y), v3(stackTop.x, stackTop.y)], () => [42, 50], { hint: Z, lead: fwd, segs: 2 }), mats.carbon))
  const c = p.stemClamp
  add(mesh(loft([v3(stackTop.x - 6, stackTop.y + 4), v3(c.x, c.y)], (t) => [lerp(42, 34, t), lerp(40, 30, t)], { hint: Z }), mats.carbon))
  const W = p.barW / 2
  const reach = p.hands.x - c.x
  for (const s of [-1, 1]) {
    // flat aero tops out to the bend
    add(mesh(loft([v3(c.x, c.y, 0), v3(c.x + 6, c.y, s * W * 0.45), v3(c.x + reach * 0.45, c.y + 2, s * (W - 8)), v3(c.x + reach * 0.85, c.y - 6, s * W)], (t) => [lerp(34, 24, t), lerp(15, 24, t)], { hint: new THREE.Vector3(1, 0, 0), radial: 20 }), mats.carbon))
    // drops, wrapped in tape
    add(mesh(loft([v3(c.x + reach * 0.85, c.y - 6, s * W), v3(c.x + reach + 14, c.y - 50, s * W), v3(c.x + reach - 6, c.y - 112, s * (W + 6)), v3(c.x + 10, c.y - 125, s * (W + 8))], () => [24, 24], { hint: Z, radial: 18 }), mats.rubber))
    // hood (brake/shift lever body) sitting on the bend, horn forward
    const hood = roundBox(78, 34, 28, 11, mats.rubber)
    hood.position.copy(v3(p.hands.x + 6, p.hands.y - 4, s * W))
    hood.rotation.z = 0.12
    add(hood)
    const horn = roundBox(22, 30, 24, 9, mats.rubber)
    horn.position.copy(v3(p.hands.x + 38, p.hands.y + 10, s * W))
    add(horn)
    // lever blade
    add(mesh(loft([v3(p.hands.x + 36, p.hands.y - 8, s * W), v3(p.hands.x + 46, p.hands.y - 60, s * W), v3(p.hands.x + 36, p.hands.y - 104, s * (W + 4))], (t) => [lerp(16, 12, t), lerp(10, 8, t)], { hint: Z, radial: 12 }), mats.alloy))
  }

  // ---- wheels and brakes ----
  const rear = wheel(p.hubR, 60, 142, -52, mats)
  const front = wheel(p.hubF, 51, 100, -40, mats)
  add(rear.group)
  add(front.group)
  add(caliper(p.hubR, 12, -52, mats))
  add(caliper(p.hubF, 118, -40, mats))

  return { group, wheels: [rear.spin, front.spin] }
}

/** Short-nose race saddle with a pressure-relief cut-out, about 240 x 143 mm. */
function saddle(at: V2, mats: BikeMats) {
  const s = new THREE.Shape()
  // outline in the (x = forward, y = across) plane, nose at +x
  const half: [number, number][] = [[-110, 0], [-108, 52], [-96, 70], [-70, 72], [-30, 62], [20, 40], [70, 24], [112, 18], [128, 0]]
  s.moveTo(half[0][0], half[0][1])
  for (const [x, y] of half.slice(1)) s.lineTo(x, y)
  for (const [x, y] of half.slice(0, -1).reverse()) s.lineTo(x, -y)
  const cut = new THREE.Path()
  cut.moveTo(-70, 0)
  cut.bezierCurveTo(-70, 16, 30, 12, 40, 0)
  cut.bezierCurveTo(30, -12, -70, -16, -70, 0)
  s.holes.push(cut)
  const geo = new THREE.ExtrudeGeometry(s, { depth: 10, bevelEnabled: true, bevelThickness: 6, bevelSize: 6, bevelSegments: 4, curveSegments: 24 })
  geo.scale(M, M, M)
  geo.rotateX(-Math.PI / 2) // extrude upwards; shape y becomes -z
  const m = mesh(geo, mats.rubber)
  m.position.copy(v3(at.x + 20, at.y - 6))
  return m
}
