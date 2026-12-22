// Builds the bike (from the CC BY model) and the workshop around it as plain triangle meshes, in metres.
// The bike is "Road Bike" by Tanya Andreeva, CC BY 4.0, changed here (gears, tyres, hubs, colours):
//   https://sketchfab.com/3d-models/road-bike-cb03b0657fbc4693b59194124ba713db
// The 21 MB source file is not in the repository; put it at the path below or name it in BIKE_GLB.
// Bottom bracket is the bike's reference point; the floor is y = 0; the camera side is +z.
import * as THREE from 'three'
import { readFileSync } from 'node:fs'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'
import { mergeGeometries, mergeVertices, toCreasedNormals } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { MeshoptSimplifier } from 'meshoptimizer'
globalThis.self = globalThis

const S = 0.678 / 1.592 // wheel diameter in the file -> 700 x 28c
export const MODEL = { scale: S, bb: [-0.217 * S, 0.632 * S], hubR: [-1.155 * S, 0.796 * S], hubF: [1.163 * S, 0.796 * S] }

const read = (p) => readFileSync(new URL(p, import.meta.url))
const clean = (g) => {
  const o = new THREE.BufferGeometry()
  const s = g.index ? g.toNonIndexed() : g
  o.setAttribute('position', new THREE.Float32BufferAttribute(Float32Array.from(s.getAttribute('position').array), 3))
  if (!s.getAttribute('normal')) s.computeVertexNormals()
  o.setAttribute('normal', new THREE.Float32BufferAttribute(Float32Array.from(s.getAttribute('normal').array), 3))
  return o
}
function simplify(g, ratio, err) {
  const w = mergeVertices(g, 1e-5)
  if (ratio >= 1) return w
  const idx = Uint32Array.from(w.index.array)
  const [out] = MeshoptSimplifier.simplify(idx, w.attributes.position.array, 3, Math.floor(idx.length * ratio / 3) * 3, err)
  w.setIndex(new THREE.BufferAttribute(out, 1))
  return mergeVertices(clean(w), 1e-5)
}

export async function buildBike() {
  await MeshoptSimplifier.ready
  const b = process.env.BIKE_GLB ? readFileSync(process.env.BIKE_GLB) : read('../../design-previews/bike-src/road-bike.glb')
  const glb = await new Promise((r, j) => new GLTFLoader().parse(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength), '', r, j))
  glb.scene.updateMatrixWorld(true)
  const saddle = /^(Plane001_|Plane004|Plane005|Plane007|Plane016|Plane017|Plane008|NurbsPath_|NurbsPath002|Circle037|Circle038)/
  const bar = /^(Circle012|Circle011|Circle_|Circle033|Circle013|Circle017|Circle014|Circle034|Circle036|Circle016|Circle015)/
  const drop = /^(Plane022|Plane020|Plane006|Circle04[0-4]|protector)/ // single-speed chain and ring (ours has gears) and the off-road tread
  const mat = {
    'seat.skin': 'rubber', 'seat.plastic': 'plastic', 'metal.black': 'carbon', 'metal.silver': 'alloy', 'metal.silver2': 'steel',
    'wheel.black': 'carbon', 'wheel.orange': 'wall', 'light.orange': 'paint', 'orange.metal': 'paint', rama: 'trim', Blue: 'carbon', 'spitsi1.004__0': 'steel',
  }
  const bins = new Map()
  glb.scene.traverse((o) => {
    if (!o.isMesh || drop.test(o.name)) return
    const front = new THREE.Box3().setFromObject(o).getCenter(new THREE.Vector3()).x > 0
    const wheel = /^(protector|wheel_left|spitsi)/.test(o.name)
    const part = wheel ? (front ? 'wheelF' : 'wheelR') : saddle.test(o.name) ? 'saddle' : bar.test(o.name) ? 'bar'
      : /^(Circle007|Circle003|Circle030|Circle031)/.test(o.name) ? 'stem' : /^NurbsPath01[01]/.test(o.name) ? 'cable' : 'frame'
    let m = mat[o.material.name] ?? 'carbon'
    if (/^spitsi/.test(o.name)) m = 'steel'
    if (/^Plane001_seat/.test(o.name)) m = 'saddle'
    if (/^Plane001_wheel/.test(o.name)) m = 'saddle'
    let g = clean(o.geometry)
    if (/^Circle01[34678]/.test(o.name)) g = clean(toCreasedNormals(g, 1.05)) // levers and hoods: soften the facets
    g.applyMatrix4(o.matrixWorld)
    // the file's big hub motors become slim racing hubs; the spokes are stretched in to meet them
    if (/^(spitsi|Circle002|Circle020)/.test(o.name)) {
      const p = g.attributes.position, cx = front ? 1.163 : -1.155
      for (let i = 0; i < p.count; i++) {
        const x = p.getX(i) - cx, y = p.getY(i) - 0.796, r = Math.hypot(x, y) || 1e-6
        const k = (r < 0.15 ? r * 0.4 : r < 0.64 ? 0.06 + (r - 0.15) * (0.58 / 0.49) : r) / r
        p.setXY(i, cx + x * k, 0.796 + y * k)
      }
    }
    // a longer post inside the seat tube, so a raised saddle never shows its end
    if (/^Plane008/.test(o.name)) {
      const p = g.attributes.position
      for (let i = 0; i < p.count; i++) if (p.getY(i) < 1.73) p.setXY(i, p.getX(i) + 0.473 * 0.12, p.getY(i) - 1.538 * 0.12)
    }
    g.applyMatrix4(new THREE.Matrix4().makeScale(S, S, S))
    const tris = g.attributes.position.count / 3
    const s = simplify(g, tris > 4000 ? 0.55 : 1, 0.002)
    const k = part + '|' + m
    if (!bins.has(k)) bins.set(k, [])
    bins.get(k).push(clean(s))
  })
  // smooth 28 mm road tyres
  for (const [part, h] of [['wheelF', MODEL.hubF], ['wheelR', MODEL.hubR]]) bins.set(part + '|tyre', [clean(new THREE.TorusGeometry(0.3252, 0.0139, 20, 120).translate(h[0], h[1], 0))])
  return [...bins].map(([k, gs]) => { const [part, m] = k.split('|'); return { part, mat: m, geo: mergeVertices(mergeGeometries(gs), 1e-5) } })
}

// ---------------------------------------------------------------- workshop
const place = (g, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) => g.applyMatrix4(new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)), new THREE.Vector3(1, 1, 1)))
/** a box with rounded edges and enough points on its faces to hold baked light */
function box(w, h, d, r = 0.004, cell = 0.07) {
  r = Math.min(r, w / 2.01, h / 2.01, d / 2.01)
  const cuts = (s) => { const n = Math.max(1, Math.min(60, Math.round((s - 2 * r) / cell))); return [-s / 2, -s / 2 + r * 0.45, ...Array.from({ length: n + 1 }, (_, i) => -s / 2 + r + ((s - 2 * r) * i) / n), s / 2 - r * 0.45, s / 2] }
  const [X, Y, Z] = [cuts(w), cuts(h), cuts(d)]
  const g = new THREE.BoxGeometry(1, 1, 1, X.length - 1, Y.length - 1, Z.length - 1)
  const p = g.attributes.position, n = g.attributes.normal
  const at = (L, u) => L[Math.round((u + 0.5) * (L.length - 1))]
  const v = new THREE.Vector3(), c = new THREE.Vector3(), lim = new THREE.Vector3(w / 2 - r, h / 2 - r, d / 2 - r)
  for (let i = 0; i < p.count; i++) {
    v.set(at(X, p.getX(i)), at(Y, p.getY(i)), at(Z, p.getZ(i)))
    c.copy(v).clamp(lim.clone().negate(), lim)
    v.sub(c).normalize()
    n.setXYZ(i, v.x, v.y, v.z)
    v.multiplyScalar(r).add(c)
    p.setXYZ(i, v.x, v.y, v.z)
  }
  return g
}
const cyl = (r0, r1, h, seg = 24, hs = 1) => new THREE.CylinderGeometry(r0, r1, h, seg, hs)
const lathe = (pts, seg = 28) => new THREE.LatheGeometry(pts.map(([x, y]) => new THREE.Vector2(x, y)), seg)
const tube = (pts, r, seg = 40, closed = false) => new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(...p)), closed, 'catmullrom', 0.12), seg, r, 10, closed)
const extrude = (shape, d, bevel = 0.0012) => new THREE.ExtrudeGeometry(shape, { depth: d, bevelEnabled: true, bevelSize: bevel, bevelThickness: bevel, bevelSegments: 2, curveSegments: 14 })

/** combination spanner, `L` long, hanging by its ring */
function spanner(L) {
  const s = new THREE.Shape(), w = L * 0.035, R = L * 0.085
  s.moveTo(-w, -R * 0.9); s.lineTo(-w * 0.85, -L + R * 1.6)
  s.bezierCurveTo(-w, -L + R, -R * 1.25, -L + R * 0.8, -R * 1.15, -L - R * 0.35)
  s.lineTo(-R * 0.55, -L - R * 0.5); s.lineTo(-R * 0.5, -L + R * 0.35); s.quadraticCurveTo(0, -L + R * 0.75, R * 0.5, -L + R * 0.35); s.lineTo(R * 0.55, -L - R * 0.5)
  s.lineTo(R * 1.15, -L - R * 0.35); s.bezierCurveTo(R * 1.25, -L + R * 0.8, w, -L + R, w * 0.85, -L + R * 1.6)
  s.lineTo(w, -R * 0.9); s.absarc(0, 0, R, -Math.PI / 2 + 0.4, 1.5 * Math.PI - 0.4, false)
  const h = new THREE.Path(); h.absarc(0, 0, R * 0.58, 0, Math.PI * 2, true); s.holes.push(h)
  return extrude(s, 0.006)
}

export async function buildShop(bike) {
  const out = []
  const add = (mat, g, ...at) => { out.push({ mat, geo: at.length ? place(g, ...at) : g }); return g }
  const WALL = -1.45

  // floor: fine grid under the bike, where the shadow falls; coarse elsewhere
  {
    const line = (a, b, lo, hi, fine, coarse) => { const r = []; for (let x = a; x < b - 1e-6; x += x >= lo && x < hi ? fine : coarse) r.push(x); r.push(b); return r }
    const X = line(-4.2, 4.2, -1.1, 1.1, 0.014, 0.08), Z = line(WALL, 4.4, -0.55, 0.65, 0.014, 0.08)
    const g = new THREE.PlaneGeometry(1, 1, X.length - 1, Z.length - 1).rotateX(-Math.PI / 2)
    const p = g.attributes.position
    for (let i = 0; i < p.count; i++) p.setXYZ(i, X[Math.round((p.getX(i) + 0.5) * (X.length - 1))], 0, Z[Math.round((p.getZ(i) + 0.5) * (Z.length - 1))])
    add('floor', g)
  }
  // walls and ceiling
  add('wall', new THREE.PlaneGeometry(8.4, 3.2, 120, 46), 0, 1.6, WALL)
  add('wall', new THREE.PlaneGeometry(5.85, 3.2, 70, 40), -4.2, 1.6, 1.475, 0, Math.PI / 2)
  add('wall', new THREE.PlaneGeometry(5.85, 3.2, 70, 40), 4.2, 1.6, 1.475, 0, -Math.PI / 2)
  add('ceil', new THREE.PlaneGeometry(8.4, 5.85, 80, 50), 0, 3.2, 1.475, Math.PI / 2)
  add('ink', box(8.4, 0.1, 0.018, 0.004, 0.1), 0, 0.05, WALL + 0.009)
  for (const x of [-2.6, 0, 2.6]) add('ink', box(0.09, 0.14, 5.8, 0.006, 0.15), x, 3.12, 1.47)
  // tube lights: housings here, the glowing panels are `LIGHTS`
  for (const l of LIGHTS.filter((l) => l.tube)) add('white', box(l.w + 0.06, 0.05, l.h + 0.05, 0.01, 0.1), l.c[0], l.c[1] + 0.03, l.c[2])
  for (const l of LIGHTS.filter((l) => l.tube)) for (const s of [-1, 1]) add('ink', cyl(0.003, 0.003, 3.2 - l.c[1], 6), l.c[0] + s * l.w * 0.4, (3.2 + l.c[1]) / 2, l.c[2])

  // workbench along the back wall
  const bx = -0.55, bw = 2.5, bh = 0.88, bz = WALL + 0.32
  add('wood', box(bw, 0.045, 0.62, 0.006, 0.05), bx, bh, bz)
  for (const x of [-bw / 2 + 0.05, bw / 2 - 0.05]) for (const z of [-0.26, 0.26]) add('ink', box(0.05, bh - 0.02, 0.05, 0.004, 0.08), bx + x, (bh - 0.02) / 2, bz + z)
  add('ink', box(bw - 0.1, 0.05, 0.03, 0.004, 0.1), bx, bh - 0.06, bz + 0.26)
  add('ink', box(bw - 0.12, 0.025, 0.5, 0.004, 0.06), bx, 0.2, bz)
  // drawers under the bench
  for (let i = 0; i < 3; i++) {
    add('white', box(0.46, 0.185, 0.02, 0.005, 0.05), bx + 0.92, 0.73 - i * 0.2, bz + 0.27)
    add('ink', box(0.16, 0.014, 0.022, 0.005, 0.05), bx + 0.92, 0.775 - i * 0.2, bz + 0.292)
  }
  add('ink', box(0.48, 0.62, 0.5, 0.006, 0.08), bx + 0.92, 0.53, bz + 0.005)
  // crates on the lower shelf
  const crate = (x, m, w = 0.36) => { add(m, box(w, 0.2, 0.34, 0.012, 0.04), x, 0.313, bz + 0.03); add('ink', box(w * 0.4, 0.03, 0.01, 0.004, 0.05), x, 0.36, bz + 0.2) }
  crate(bx - 1.0, 'white'); crate(bx - 0.58, 'orange'); crate(bx - 0.16, 'grey'); crate(bx + 0.27, 'white')

  // pegboard with tools
  const px = -0.55, py = 1.58, pw = 2.3, ph = 0.86, pz = WALL + 0.03
  add('white', box(pw, ph, 0.02, 0.006, 0.04), px, py, pz)
  {
    const holes = []
    for (let x = -pw / 2 + 0.05; x < pw / 2 - 0.02; x += 0.05) for (let y = -ph / 2 + 0.05; y < ph / 2 - 0.02; y += 0.05) holes.push(place(clean(new THREE.CircleGeometry(0.0042, 8)), px + x, py + y, pz + 0.0106))
    add('ink', mergeGeometries(holes))
  }
  const T = pz + 0.022
  const hook = (x, y) => add('steel', cyl(0.0028, 0.0028, 0.035, 8), x, y, T - 0.004, Math.PI / 2)
  for (let i = 0; i < 9; i++) { const L = 0.29 - i * 0.019, x = px - 1.05 + i * 0.062; add('steel', spanner(L), x, py + 0.31, T); hook(x, py + 0.31) }
  // hex keys with T handles
  for (let i = 0; i < 6; i++) { const x = px - 0.4 + i * 0.075, L = 0.21 - i * 0.012; add('steel', cyl(0.0034, 0.0034, L, 6), x, py + 0.3 - L / 2, T + 0.006); add(i % 2 ? 'ink' : 'orange', box(0.062, 0.017, 0.017, 0.008, 0.02), x, py + 0.305, T + 0.006) }
  // screwdrivers
  for (let i = 0; i < 5; i++) {
    const x = px + 0.13 + i * 0.062
    add(i % 2 ? 'orange' : 'ink', lathe([[0, 0], [0.011, 0.002], [0.0145, 0.02], [0.0125, 0.05], [0.0148, 0.075], [0.011, 0.098], [0.0055, 0.104], [0, 0.104]].map(([a, b]) => [a, -b]), 18), x, py + 0.325, T + 0.012)
    add('steel', cyl(0.003, 0.003, 0.12 - i * 0.012, 10), x, py + 0.325 - 0.104 - (0.12 - i * 0.012) / 2, T + 0.012)
  }
  // pliers and cable cutters
  for (const [i, m] of [[0, 'orange'], [1, 'ink'], [2, 'orange']]) {
    const x = px + 0.52 + i * 0.13, y = py + 0.24
    for (const s of [-1, 1]) {
      add(m, tube([[x + s * 0.006, y - 0.01, T + 0.008], [x + s * 0.03, y - 0.06, T + 0.008], [x + s * 0.026, y - 0.16, T + 0.008]], 0.0075, 18))
      add('steel', box(0.016, 0.075, 0.011, 0.004, 0.02), x - s * 0.008, y + 0.035, T + 0.008, 0, 0, s * 0.12)
    }
    add('steel', cyl(0.011, 0.011, 0.018, 18), x, y, T + 0.008, Math.PI / 2)
  }
  // chain whip, tape, spare chain, hammer
  add('steel', box(0.022, 0.26, 0.005, 0.002, 0.04), px - 0.98, py - 0.2, T); add('orange', box(0.03, 0.12, 0.016, 0.007, 0.03), px - 0.98, py - 0.29, T)
  add('ink', tube([[px - 0.98, py - 0.08, T], [px - 0.93, py - 0.12, T], [px - 0.92, py - 0.22, T], [px - 0.94, py - 0.3, T]], 0.0045, 30))
  add('steel', tube([[px - 0.72, py - 0.02, T], [px - 0.78, py - 0.16, T], [px - 0.72, py - 0.33, T], [px - 0.66, py - 0.16, T]], 0.005, 60, true)); hook(px - 0.72, py - 0.02)
  add('wood', cyl(0.012, 0.015, 0.28, 16), px - 0.5, py - 0.2, T + 0.012); add('ink', box(0.1, 0.034, 0.034, 0.008, 0.03), px - 0.5, py - 0.05, T + 0.014)
  for (const [x, m] of [[-0.29, 'ink'], [-0.14, 'orange'], [0.01, 'white2']]) { add(m, new THREE.TorusGeometry(0.036, 0.017, 14, 30), px + x, py - 0.12, T + 0.012); hook(px + x, py - 0.12) }
  // small parts bins
  for (let i = 0; i < 6; i++) for (let j = 0; j < 2; j++) {
    const x = px + 0.25 + i * 0.15, y = py - 0.13 - j * 0.15, m = (i + j) % 3 === 0 ? 'orange' : (i + j) % 3 === 1 ? 'ink' : 'grey'
    add(m, box(0.13, 0.012, 0.13, 0.004, 0.04), x, y - 0.05, T + 0.055)
    add(m, box(0.13, 0.055, 0.008, 0.003, 0.04), x, y - 0.025, T + 0.118)
    for (const s of [-1, 1]) add(m, box(0.006, 0.09, 0.12, 0.002, 0.04), x + s * 0.062, y - 0.008, T + 0.05)
  }

  // things on the bench
  const top = bh + 0.0225
  add('ink', box(0.17, 0.03, 0.15, 0.008, 0.03), bx - 1.02, top + 0.015, bz + 0.17) // vice
  add('steel', box(0.08, 0.1, 0.13, 0.014, 0.03), bx - 1.02, top + 0.08, bz + 0.12); add('steel', box(0.15, 0.05, 0.03, 0.007, 0.03), bx - 1.02, top + 0.13, bz + 0.19); add('steel', box(0.15, 0.05, 0.03, 0.007, 0.03), bx - 1.02, top + 0.13, bz + 0.245)
  add('ink', cyl(0.012, 0.012, 0.16, 14), bx - 1.02, top + 0.07, bz + 0.3, Math.PI / 2); add('steel', cyl(0.005, 0.005, 0.17, 10), bx - 1.02, top + 0.07, bz + 0.37, 0, 0, Math.PI / 2)
  const bottle = (x, z, m, h = 0.17, r = 0.028) => { add(m, lathe([[0, 0], [r, 0], [r, h * 0.7], [r * 0.85, h * 0.78], [r * 0.4, h * 0.84], [r * 0.4, h * 0.9]], 24), x, top, z); add('ink', lathe([[r * 0.46, h * 0.86], [r * 0.46, h], [0, h]], 18), x, top, z) }
  bottle(bx - 0.72, bz - 0.12, 'orange', 0.2); bottle(bx - 0.64, bz - 0.15, 'white2', 0.18); bottle(bx - 0.56, bz - 0.11, 'ink', 0.16, 0.03); bottle(bx - 0.48, bz - 0.16, 'white2', 0.21, 0.032)
  // open toolbox
  add('orange', box(0.4, 0.13, 0.2, 0.01, 0.04), bx - 0.05, top + 0.065, bz - 0.06); add('ink', tube([[bx - 0.19, top + 0.13, bz - 0.06], [bx - 0.18, top + 0.21, bz - 0.06], [bx + 0.08, top + 0.21, bz - 0.06], [bx + 0.09, top + 0.13, bz - 0.06]], 0.008, 40))
  add('ink', box(0.41, 0.008, 0.21, 0.003, 0.05), bx - 0.05, top + 0.1, bz - 0.06)
  // laptop-like fit tablet on a stand
  add('ink', box(0.3, 0.2, 0.009, 0.004, 0.05), bx + 0.55, top + 0.13, bz - 0.06, -0.24); add('screen', new THREE.PlaneGeometry(0.28, 0.18, 6, 4), bx + 0.55, top + 0.1312, bz - 0.0548, -0.24); add('ink', box(0.14, 0.01, 0.1, 0.004, 0.05), bx + 0.55, top + 0.005, bz - 0.06)
  add('steel', spanner(0.2), bx + 0.22, top + 0.004, bz + 0.16, -Math.PI / 2, 0, 1.1)

  // orange tool cabinet on castors
  const cx = 1.32, cz = WALL + 0.31
  add('orange', box(0.72, 0.8, 0.46, 0.014, 0.04), cx, 0.53, cz)
  for (let i = 0; i < 5; i++) { const h = i < 3 ? 0.115 : 0.17, y = [0.85, 0.727, 0.604, 0.453, 0.275][i]; add('orange', box(0.66, h, 0.02, 0.006, 0.04), cx, y, cz + 0.235); add('ink', box(0.62, 0.016, 0.026, 0.006, 0.05), cx, y + h / 2 - 0.018, cz + 0.243) }
  add('ink', box(0.74, 0.025, 0.48, 0.008, 0.05), cx, 0.943, cz)
  for (const x of [-0.29, 0.29]) for (const z of [-0.17, 0.17]) { add('rubber', cyl(0.05, 0.05, 0.026, 24), cx + x, 0.05, cz + z, 0, 0, Math.PI / 2); add('steel', box(0.036, 0.05, 0.05, 0.004, 0.04), cx + x, 0.105, cz + z) }
  add('white', box(0.3, 0.1, 0.22, 0.008, 0.04), cx - 0.13, 1.006, cz - 0.04); add('ink', box(0.22, 0.12, 0.18, 0.008, 0.04), cx + 0.2, 1.016, cz - 0.03)

  // open steel shelf with boxes and tyres, far right
  const sx = 2.55, sz = WALL + 0.27
  for (const x of [-0.5, 0.5]) for (const z of [-0.2, 0.2]) add('ink', box(0.035, 2.05, 0.035, 0.003, 0.08), sx + x, 1.025, sz + z)
  for (const [k, y] of [0.18, 0.68, 1.18, 1.68].entries()) {
    add('ink', box(1.03, 0.025, 0.44, 0.003, 0.05), sx, y, sz)
    let x = sx - 0.44
    for (const [w, h, m] of [[[0.3, 0.3, 'white'], [0.24, 0.22, 'orange'], [0.28, 0.33, 'grey']], [[0.22, 0.26, 'ink'], [0.34, 0.2, 'white'], [0.24, 0.3, 'white']], [[0.32, 0.24, 'grey'], [0.2, 0.3, 'white'], [0.28, 0.2, 'orange']], [[0.26, 0.2, 'white'], [0.3, 0.26, 'ink'], [0.24, 0.18, 'white']]][k]) { add(m, box(w, h, 0.32, 0.005, 0.05), x + w / 2, y + 0.0135 + h / 2, sz + 0.02); x += w + 0.03 }
  }

  // two wheels and a bare frame hung on the wall: the same real parts, reused
  const hang = (part, mats, m4) => { for (const b of bike) if (b.part === part && mats.includes(b.mat)) { const g = clean(b.geo).applyMatrix4(m4); out.push({ mat: b.mat === 'paint' ? 'white2' : b.mat === 'trim' ? 'ink' : b.mat === 'steel' ? 'steel' : 'rubber', geo: b.mat === 'tyre' ? g : g, hung: true }) } }
  const wheelTo = (x, y) => new THREE.Matrix4().makeTranslation(x - MODEL.hubF[0], y - MODEL.hubF[1], WALL + 0.09)
  hang('wheelF', ['tyre', 'carbon', 'wall', 'steel'], wheelTo(1.12, 1.78)); hang('wheelF', ['tyre', 'carbon', 'wall', 'steel'], wheelTo(1.72, 1.98))
  hang('wheelF', ['tyre', 'carbon', 'wall', 'steel'], wheelTo(-2.35, 1.2))
  hang('frame', ['paint', 'trim'], new THREE.Matrix4().makeTranslation(-2.75, 1.32, WALL + 0.13))

  // track pump and stool
  const pu = [-1.62, -0.62]
  add('ink', box(0.24, 0.022, 0.09, 0.009, 0.04), pu[0], 0.012, pu[1]); add('orange', cyl(0.021, 0.021, 0.5, 26, 10), pu[0], 0.27, pu[1]); add('steel', cyl(0.007, 0.007, 0.16, 12), pu[0], 0.6, pu[1]); add('ink', box(0.24, 0.03, 0.03, 0.014, 0.03), pu[0], 0.69, pu[1])
  add('ink', cyl(0.04, 0.04, 0.03, 26), pu[0], 0.075, pu[1] + 0.03, Math.PI / 2); add('ink', tube([[pu[0], 0.05, pu[1] + 0.03], [pu[0] + 0.12, 0.12, pu[1] + 0.05], [pu[0] + 0.09, 0.4, pu[1] + 0.05], [pu[0] + 0.03, 0.6, pu[1] + 0.03]], 0.006, 40))
  const st = [1.75, -0.45]
  add('ink', cyl(0.17, 0.16, 0.05, 40, 2), st[0], 0.6, st[1]); add('steel', cyl(0.02, 0.02, 0.4, 18, 6), st[0], 0.38, st[1])
  for (let i = 0; i < 5; i++) { const a = (i / 5) * Math.PI * 2 + 0.3; add('ink', tube([[st[0], 0.17, st[1]], [st[0] + 0.24 * Math.cos(a), 0.07, st[1] + 0.24 * Math.sin(a)]], 0.014, 8)); add('rubber', cyl(0.028, 0.028, 0.03, 18), st[0] + 0.24 * Math.cos(a), 0.028, st[1] + 0.24 * Math.sin(a), 0, 0, Math.PI / 2) }

  // floor stand that holds the rear axle: kept apart, it stands in front of the bike
  const before = out.length
  const [hx, hy] = MODEL.hubR
  for (const s of [-1, 1]) {
    add('ink', tube([[hx + 0.2, 0.014, s * 0.16], [hx - 0.2, 0.014, s * 0.16]], 0.012, 12))
    add('ink', tube([[hx + 0.15, 0.014, s * 0.16], [hx + 0.01, hy - 0.01, s * 0.085]], 0.011, 14)); add('ink', tube([[hx - 0.17, 0.014, s * 0.16], [hx - 0.01, hy - 0.01, s * 0.085]], 0.011, 14))
    add('orange', cyl(0.018, 0.018, 0.024, 22), hx, hy, s * 0.082, Math.PI / 2)
  }
  add('ink', tube([[hx - 0.2, 0.014, -0.16], [hx - 0.2, 0.014, 0.16]], 0.012, 12))

  for (const o of out.slice(before)) o.mat = 'stand|' + o.mat

  // name on the wall
  {
    // block letters on a 5 x 7 grid, stem 1.35 wide
    const poly = (pts, holes = []) => { const q = new THREE.Shape(pts.map(([x, y]) => new THREE.Vector2(x, y))); for (const h of holes) q.holes.push(h); return q }
    const w = 1.35, B = new THREE.Shape()
    B.moveTo(0, 0); B.lineTo(2.9, 0); B.absarc(2.9, 1.95, 1.95, -Math.PI / 2, 0.95, false); B.absarc(2.75, 5.25, 1.75, -0.6, Math.PI / 2, false); B.lineTo(0, 7); B.closePath()
    const eye = (x1, y0, y1) => { const r = (y1 - y0) / 2, h = new THREE.Path(); h.moveTo(w, y0); h.lineTo(w, y1); h.lineTo(x1, y1); h.absarc(x1, y0 + r, r, Math.PI / 2, -Math.PI / 2, true); h.closePath(); return h }
    B.holes.push(eye(2.75, 1.15, 2.95), eye(2.6, 4.1, 5.85))
    const letters = [
      [poly([[0, 0], [w, 0], [w, 2.9], [3.9, 2.9], [3.9, 4.1], [w, 4.1], [w, 5.8], [4.4, 5.8], [4.4, 7], [0, 7]]), 4.9],
      [poly([[0, 0], [w, 0], [w, 7], [0, 7]]), 1.95],
      [poly([[1.9, 0], [1.9 + w, 0], [1.9 + w, 5.8], [5.15, 5.8], [5.15, 7], [0, 7], [0, 5.8], [1.9, 5.8]]), 7.9],
      [poly([[0, 0], [4.4, 0], [4.4, 1.2], [w, 1.2], [w, 7], [0, 7]]), 4.8],
      [poly([[0, 0], [1.42, 0], [1.95, 1.55], [4.05, 1.55], [4.58, 0], [6, 0], [3.75, 7], [2.25, 7]], [new THREE.Path([[2.35, 2.7], [3, 4.95], [3.65, 2.7]].map(([x, y]) => new THREE.Vector2(x, y)))]), 6.6],
      [B, 4.9],
    ]
    const k = 0.028, total = letters.reduce((a, l) => a + l[1], 0)
    let x = -total / 2
    for (const [shape, step] of letters) { add('ink', new THREE.ExtrudeGeometry(shape, { depth: 0.9, bevelEnabled: false, curveSegments: 14 }).scale(k, k, k), px + x * k, 2.1, WALL + 0.002); x += step }
  }
  // one mesh per material
  const by = new Map()
  for (const o of out) { const g = clean(o.geo); if (!by.has(o.mat)) by.set(o.mat, []); by.get(o.mat).push(g) }
  return [...by].map(([m, gs]) => ({ part: m.includes('|') ? 'stand' : 'shop', mat: m.split('|').pop(), geo: mergeVertices(mergeGeometries(gs), 1e-5) }))
}

/** glowing rectangles: centre, size, facing direction, brightness */
export const LIGHTS = [
  { c: [-0.75, 2.5, -0.35], w: 1.35, h: 0.12, n: [0, -1, 0], e: 17, tube: true },
  { c: [0.95, 2.5, -0.35], w: 1.35, h: 0.12, n: [0, -1, 0], e: 17, tube: true },
  { c: [0.1, 2.75, 1.1], w: 1.7, h: 0.3, n: [0, -1, 0], e: 11, tube: true },
  { c: [-3.2, 1.9, 3.2], w: 2.2, h: 1.7, n: [0.62, -0.12, -0.77], e: 4.2 }, // daylight from the open door, behind the camera
]
export const ALBEDO = {
  floor: [0.5, 0.495, 0.485], wall: [0.66, 0.655, 0.645], ceil: [0.7, 0.7, 0.69], white: [0.74, 0.735, 0.725], white2: [0.76, 0.76, 0.75], grey: [0.3, 0.3, 0.3],
  ink: [0.028, 0.028, 0.029], rubber: [0.022, 0.022, 0.022], orange: [0.92, 0.17, 0.028], wood: [0.5, 0.47, 0.43], steel: [0.5, 0.5, 0.5], screen: [0.02, 0.02, 0.02],
  paint: [0.92, 0.17, 0.028], trim: [0.05, 0.05, 0.05], carbon: [0.03, 0.03, 0.03], alloy: [0.4, 0.4, 0.4], tyre: [0.02, 0.02, 0.02], wall_: [0.03, 0.03, 0.03], plastic: [0.03, 0.03, 0.03], saddle: [0.03, 0.03, 0.03],
}
