// The workshop's race bike, modelled here from scratch: no downloaded parts, no brand names or logos.
// The one name on it is its owner's (steven.mjs).
// Proportions follow the published geometry of a current all-round race bike in size 56 (stack 565,
// reach 395, head and seat angle 73.5, head tube 157, chainstay 410, BB drop 72, wheelbase 991);
// the tube shapes are drawn by eye after photographs of that kind of bike.
//
// Frame, fork, hoods, cranks and small parts are distance fields: tubes flow into one another the way
// a moulded carbon frame does, and are then meshed. Everything here is in mm from the bottom bracket:
// x forward, y up, z towards the drive side.
import * as THREE from 'three'
import { mergeGeometries, mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { MeshoptSimplifier } from 'meshoptimizer'
import { steven } from './steven.mjs'

const rad = (d) => (d * Math.PI) / 180
const HTA = 73.5, STA = 73.5
const UP = [-Math.cos(rad(HTA)), Math.sin(rad(HTA))], SEAT = [-Math.cos(rad(STA)), Math.sin(rad(STA))]
const HEAD = [395, 565], HUB_R = [-403.6, 72], HUB_F = [587.4, 72]
/** what the file stands at: saddle height, stem length and angle, no spacers */
const BASE = { saddle: 735, stem: 100, angle: -6 }
const CAP = 8, STEM_H = 20
const onHead = (s, f = 0) => [HEAD[0] + UP[0] * s + UP[1] * f, HEAD[1] + UP[1] * s - UP[0] * f]
const onSeat = (s, f = 0) => [SEAT[0] * s + SEAT[1] * f, SEAT[1] * s - SEAT[0] * f]
const STEER = onHead(CAP + STEM_H)
const tilt = rad(BASE.angle + 90 - HTA)
const CLAMP = [STEER[0] + BASE.stem * Math.cos(tilt), STEER[1] + BASE.stem * Math.sin(tilt)]
const O = [-0.0924, 0.267] // the bottom bracket in the workshop, metres
const m = ([x, y]) => [O[0] + x / 1000, O[1] + y / 1000]
export const MODEL = { bb: O, hubR: m(HUB_R), hubF: m(HUB_F), seat: m(onSeat(BASE.saddle)), seatDir: SEAT, steer: m(STEER), steerDir: UP, hta: HTA, clamp: m(CLAMP), foot: m(onHead(CAP)),
  /** what the saddle tips about, and what each brake hood turns about (out from the middle in z) */
  tip: m(onSeat(BASE.saddle - 34)), hood: [...m([CLAMP[0] + 66, CLAMP[1] - 14]), 0.2] }

// ---------------------------------------------------------------- distance fields
const lerp = (a, b, t) => a + (b - a) * t
const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x))
const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t) }
const smin = (a, b, k) => { const h = Math.max(k - Math.abs(a - b), 0) / k; return Math.min(a, b) - h * h * k * 0.25 }
const smax = (a, b, k) => -smin(-a, -b, k)
/** Smooth curve through rows of numbers; the first three set the spacing, so uneven rows don't overshoot */
function spline(rows, n) {
  const gap = rows.slice(1).map((r, i) => Math.hypot(r[0] - rows[i][0], r[1] - rows[i][1], r[2] - rows[i][2]) || 1), out = []
  const slope = (i, j) => { const d = (k) => (rows[k + 1][j] - rows[k][j]) / gap[k]; return i === 0 ? d(0) : i === rows.length - 1 ? d(i - 1) : (d(i - 1) * gap[i] + d(i) * gap[i - 1]) / (gap[i - 1] + gap[i]) }
  for (let i = 0; i <= n; i++) {
    const u = (i / n) * (rows.length - 1), k = Math.min(rows.length - 2, Math.floor(u)), t = u - k, q = t * t, c = q * t
    out.push(rows[k].map((b, j) => b * (2 * c - 3 * q + 1) + rows[k + 1][j] * (3 * q - 2 * c) + gap[k] * (slope(k, j) * (c - 2 * q + t) + slope(k + 1, j) * (c - q))))
  }
  return out
}
/** A tube. Rows: x, y, z, half depth seen from the side, half width across the bike,
 *  how square the leading and the trailing side are (2 = round). `lead`: +1 when the front is on the right of travel. */
function tube(rows, lead = 1, n = 36) {
  const S = spline(rows.map((r) => [r[0], r[1], r[2], r[3], r[4], r[5] ?? 2.2, r[6] ?? 2.2]), n)
  const lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9]
  for (const s of S) for (let a = 0; a < 3; a++) { const r = Math.max(s[3], s[4]); lo[a] = Math.min(lo[a], s[a] - r); hi[a] = Math.max(hi[a], s[a] + r) }
  // directions at every point of the line, blended along each piece, so the surface has no steps at the joints
  const D = S.map((_, i) => { const a = S[Math.max(0, i - 1)], b = S[Math.min(n, i + 1)], d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], L = Math.hypot(...d), T = d.map((v) => v / L), h = Math.hypot(T[0], T[1]) || 1, N = [T[1] / h, -T[0] / h, 0]; return { N, W: [T[1] * N[2] - T[2] * N[1], T[2] * N[0] - T[0] * N[2], T[0] * N[1] - T[1] * N[0]] } })
  const f = S.slice(0, -1).map((a, i) => { const b = S[i + 1], d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], L = Math.hypot(...d); return { a, b, L, T: d.map((v) => v / L), P: D[i], Q: D[i + 1] } })
  return (x, y, z) => {
    const ox = Math.max(lo[0] - x, 0, x - hi[0]), oy = Math.max(lo[1] - y, 0, y - hi[1]), oz = Math.max(lo[2] - z, 0, z - hi[2]), far = Math.hypot(ox, oy, oz)
    if (far > 70) return far
    let best = 1e18, g = f[0], t = 0, along = 0
    for (const s of f) {
      const qx = x - s.a[0], qy = y - s.a[1], qz = z - s.a[2], l = qx * s.T[0] + qy * s.T[1] + qz * s.T[2], c = l < 0 ? 0 : l > s.L ? s.L : l
      const dx = qx - s.T[0] * c, dy = qy - s.T[1] * c, dz = qz - s.T[2] * c, d = dx * dx + dy * dy + dz * dz
      if (d < best) { best = d; g = s; t = c / s.L; along = l - c }
    }
    const { a, b, T, L, P, Q } = g, k = t * L, qx = x - a[0] - T[0] * k, qy = y - a[1] - T[1] * k, qz = z - a[2] - T[2] * k, w = 1 - t
    const u = qx * (P.N[0] * w + Q.N[0] * t) + qy * (P.N[1] * w + Q.N[1] * t), v = qx * (P.W[0] * w + Q.W[0] * t) + qy * (P.W[1] * w + Q.W[1] * t) + qz * (P.W[2] * w + Q.W[2] * t), p = u * lead > 0 ? lerp(a[5], b[5], t) : lerp(a[6], b[6], t)
    const r = Math.hypot(u, v), hb = lerp(a[3], b[3], t), ha = lerp(a[4], b[4], t)
    const e = r < 1e-6 ? -Math.min(ha, hb) : r * (1 - 1 / ((Math.abs(u) / hb) ** p + (Math.abs(v) / ha) ** p) ** (1 / p))
    const cap = (g === f[0] && along < 0) || (g === f[f.length - 1] && along > 0) ? Math.abs(along) : 0
    return cap ? Math.hypot(Math.max(e, 0), cap) : e
  }
}
/** straight rod with two radii */
const rod = (a, b, ra, rb = ra) => { const d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], L2 = d[0] ** 2 + d[1] ** 2 + d[2] ** 2; return (x, y, z) => { const t = clamp(((x - a[0]) * d[0] + (y - a[1]) * d[1] + (z - a[2]) * d[2]) / L2); return Math.hypot(x - a[0] - d[0] * t, y - a[1] - d[1] * t, z - a[2] - d[2] * t) - lerp(ra, rb, t) } }
/** disc or cylinder with its axis across the bike, edges rounded by `e` */
const disc = (cx, cy, z0, z1, r, e = 1.5) => (x, y, z) => { const a = Math.hypot(x - cx, y - cy) - r + e, b = Math.abs(z - (z0 + z1) / 2) - (z1 - z0) / 2 + e; return Math.min(Math.max(a, b), 0) + Math.hypot(Math.max(a, 0), Math.max(b, 0)) - e }
/** rounded block turned by `deg` in the side plane */
const block = (c, h, e, deg = 0) => { const s = Math.sin(rad(deg)), k = Math.cos(rad(deg)); return (x, y, z) => { const dx = x - c[0], dy = y - c[1], a = Math.abs(dx * k + dy * s) - h[0] + e, b = Math.abs(dy * k - dx * s) - h[1] + e, d = Math.abs(z - c[2]) - h[2] + e; return Math.min(Math.max(a, b, d), 0) + Math.hypot(Math.max(a, 0), Math.max(b, 0), Math.max(d, 0)) - e } }
const both = (f) => (x, y, z) => f(x, y, Math.abs(z))
const join = (k, ...fs) => (x, y, z) => { let d = fs[0](x, y, z); for (let i = 1; i < fs.length; i++) d = smin(d, fs[i](x, y, z), k); return d }

/** Meshes a distance field: surface nets, points pulled onto the true surface, normals from the field. */
function mesh(f, box, cell, keep = 0.3, err = 0.12) {
  const [x0, y0, z0, x1, y1, z1] = box, nx = Math.ceil((x1 - x0) / cell) + 1, ny = Math.ceil((y1 - y0) / cell) + 1, nz = Math.ceil((z1 - z0) / cell) + 1
  const B = 6, V = new Float32Array(nx * ny * nz).fill(99), id = (i, j, k) => i + nx * (j + ny * k), reach = B * cell * 0.9 * 3.2
  for (let k = 0; k < nz; k += B) for (let j = 0; j < ny; j += B) for (let i = 0; i < nx; i += B) {
    const c = f(x0 + (i + B / 2) * cell, y0 + (j + B / 2) * cell, z0 + (k + B / 2) * cell), near = Math.abs(c) < reach
    for (let kk = k; kk < Math.min(k + B, nz); kk++) for (let jj = j; jj < Math.min(j + B, ny); jj++) for (let ii = i; ii < Math.min(i + B, nx); ii++) V[id(ii, jj, kk)] = near ? f(x0 + ii * cell, y0 + jj * cell, z0 + kk * cell) : c
  }
  const at = new Int32Array(nx * ny * nz).fill(-1), P = [], I = []
  const E = [[0, 1], [2, 3], [4, 5], [6, 7], [0, 2], [1, 3], [4, 6], [5, 7], [0, 4], [1, 5], [2, 6], [3, 7]], v = new Float32Array(8)
  for (let k = 0; k < nz - 1; k++) for (let j = 0; j < ny - 1; j++) for (let i = 0; i < nx - 1; i++) {
    let s = 0
    for (let q = 0; q < 8; q++) { v[q] = V[id(i + (q & 1), j + ((q >> 1) & 1), k + (q >> 2))]; if (v[q] < 0) s++ }
    if (!s || s === 8) continue
    let a = 0, b = 0, c = 0, n = 0
    for (const [p, q] of E) if (v[p] < 0 !== v[q] < 0) { const t = v[p] / (v[p] - v[q]); a += (p & 1) + ((q & 1) - (p & 1)) * t; b += ((p >> 1) & 1) + (((q >> 1) & 1) - ((p >> 1) & 1)) * t; c += (p >> 2) + ((q >> 2) - (p >> 2)) * t; n++ }
    at[id(i, j, k)] = P.length / 3
    P.push(x0 + (i + a / n) * cell, y0 + (j + b / n) * cell, z0 + (k + c / n) * cell)
  }
  const quad = (a, b, c, d, flip) => { if (a < 0 || b < 0 || c < 0 || d < 0) return; if (flip) I.push(a, c, b, a, d, c); else I.push(a, b, c, a, c, d) }
  for (let k = 1; k < nz - 1; k++) for (let j = 1; j < ny - 1; j++) for (let i = 1; i < nx - 1; i++) {
    const s = V[id(i, j, k)] < 0
    if (s !== V[id(i + 1, j, k)] < 0) quad(at[id(i, j - 1, k - 1)], at[id(i, j, k - 1)], at[id(i, j, k)], at[id(i, j - 1, k)], !s)
    if (s !== V[id(i, j + 1, k)] < 0) quad(at[id(i - 1, j, k - 1)], at[id(i - 1, j, k)], at[id(i, j, k)], at[id(i, j, k - 1)], !s)
    if (s !== V[id(i, j, k + 1)] < 0) quad(at[id(i - 1, j - 1, k)], at[id(i, j - 1, k)], at[id(i, j, k)], at[id(i - 1, j, k)], !s)
  }
  const N = new Float32Array(P.length), h = 0.25
  for (let i = 0; i < P.length; i += 3) for (let it = 0; it < 4; it++) {
    const [x, y, z] = [P[i], P[i + 1], P[i + 2]], g = [f(x + h, y, z) - f(x - h, y, z), f(x, y + h, z) - f(x, y - h, z), f(x, y, z + h) - f(x, y, z - h)], L = Math.hypot(...g) || 1
    if (it === 3) { for (let c = 0; c < 3; c++) N[i + c] = g[c] / L; break }
    const d = clamp((f(x, y, z) / (L / (2 * h))) * 0.9, -cell * 0.6, cell * 0.6)
    for (let c = 0; c < 3; c++) P[i + c] -= (g[c] / L) * d
  }
  const pos = Float32Array.from(P), idx = Uint32Array.from(I)
  // fewer triangles where the surface is nearly flat
  let size = 0; for (let a = 0; a < 3; a++) size = Math.max(size, box[a + 3] - box[a])
  const [out] = keep < 1 ? MeshoptSimplifier.simplifyWithAttributes(idx, pos, 3, N, 3, [0.02, 0.02, 0.02], null, Math.floor((idx.length * keep) / 3) * 3, err / size) : [idx]
  return solid(pos, N, out)
}
function solid(pos, nor, idx) {
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(nor, 3))
  g.setIndex(new THREE.BufferAttribute(Uint32Array.from(idx), 1))
  return g.toNonIndexed()
}
/** A skin over rings of points; smooth normals */
function skin(rings, capped = true) {
  const n = rings[0].length, P = rings.flat(2), I = []
  for (let i = 0; i < rings.length - 1; i++) for (let k = 0; k < n; k++) { const a = i * n + k, b = i * n + ((k + 1) % n); I.push(a, a + n, b, b, a + n, b + n) }
  if (capped) for (const [r, flip] of [[0, 0], [rings.length - 1, 1]]) { const c = P.length / 3; P.push(...[0, 1, 2].map((a) => rings[r].reduce((s, p) => s + p[a], 0) / n)); for (let k = 0; k < n; k++) { const a = r * n + k, b = r * n + ((k + 1) % n); I.push(...(flip ? [c, b, a] : [c, a, b])) } }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setIndex(I); g.computeVertexNormals()
  // face outwards whichever way the rings were listed
  const p = g.attributes.position; let vol = 0; const [a, b, c] = [0, 1, 2].map(() => new THREE.Vector3())
  for (let i = 0; i < I.length; i += 3) { a.fromBufferAttribute(p, I[i]); b.fromBufferAttribute(p, I[i + 1]); c.fromBufferAttribute(p, I[i + 2]); vol += a.dot(b.cross(c)) }
  if (vol < 0) { g.setIndex(I.map((_, i) => I[i % 3 === 1 ? i + 1 : i % 3 === 2 ? i - 1 : i])); g.computeVertexNormals() }
  return g.toNonIndexed()
}
/** Sweeps a section along points: `sec(t)` gives half sizes along `hint` and across it; `bump` adds to the radius */
function sweep(pts, hint, sec, { n = 60, seg = 24, bump = () => 0, sq = 2 } = {}) {
  const P = spline(pts, n), A = new THREE.Vector3(...hint)
  return skin(P.map((p, i) => {
    const q = P[Math.min(n, i + 1)], o = P[Math.max(0, i - 1)], T = new THREE.Vector3(q[0] - o[0], q[1] - o[1], q[2] - o[2]).normalize()
    A.addScaledVector(T, -A.dot(T)).normalize()
    const Bv = new THREE.Vector3().crossVectors(T, A), [a, b] = sec(i / n)
    return Array.from({ length: seg }, (_, k) => { const f = (k / seg) * Math.PI * 2, c = Math.cos(f), s = Math.sin(f), e = bump(i / n, f), u = Math.sign(c) * Math.abs(c) ** (2 / sq) * (a + e), v = Math.sign(s) * Math.abs(s) ** (2 / sq) * (b + e); return [p[0] + A.x * u + Bv.x * v, p[1] + A.y * u + Bv.y * v, p[2] + A.z * u + Bv.z * v] })
  }))
}
const cyl = (r, z0, z1, x, y, seg = 24, r2 = r) => new THREE.CylinderGeometry(r2, r, z1 - z0, seg).rotateX(Math.PI / 2).translate(x, y, (z0 + z1) / 2).toNonIndexed()
const flat = (shape, z0, z1, x, y, bevel = 0) => { const g = new THREE.ExtrudeGeometry(shape, { depth: z1 - z0 - 2 * bevel, bevelEnabled: bevel > 0, bevelSize: bevel, bevelThickness: bevel, bevelSegments: 2, curveSegments: 48 }); g.translate(x, y, z0 + bevel); return g.index ? g.toNonIndexed() : g }

// ---------------------------------------------------------------- the bike
export async function buildBike() {
  await MeshoptSimplifier.ready
  const bins = new Map()
  const add = (part, mat, ...gs) => { const k = part + '|' + mat; if (!bins.has(k)) bins.set(k, []); for (const g of gs) { for (const a of Object.keys(g.attributes)) if (a !== 'position' && a !== 'normal') g.deleteAttribute(a); bins.get(k).push(g) } }
  const wheelGap = (hub, r, w) => (x, y, z) => Math.max(Math.hypot(x - hub[0], y - hub[1]) - r, Math.abs(z) - w)

  // ---- frame ----
  const L = 157, h = (s, f) => onHead(-s, f)
  const headTube = tube([[...h(-6, 2), 0, 25, 19.6, 1.95, 2.4], [...h(12, 4), 0, 27.5, 20, 1.9, 2.4], [...h(40, 8), 0, 33, 21, 1.8, 2.4], [...h(110, 9), 0, 34, 25, 1.85, 2.4], [...h(L + 12, 8), 0, 34, 30, 2, 2.4]], -1)
  const topTube = tube([[-146, 460, 0, 17, 15, 2.5, 2.5], [-60, 480, 0, 15.5, 16, 2.6, 2.6], [40, 500, 0, 16.5, 17.5, 2.6, 2.6], [150, 516, 0, 18.5, 19.5, 2.5, 2.5], [260, 521, 0, 19.5, 21.5, 2.4, 2.4], [345, 519, 0, 21, 22, 2.3, 2.3], [392, 517, 0, 23, 21, 2.2, 2.2]])
  const downTube = tube([[8, 14, 0, 27, 32, 2.4, 3], [60, 68, 0, 24, 29, 2.3, 3.2], [150, 166, 0, 23.5, 26.5, 2.2, 3.4], [260, 288, 0, 23.5, 25, 2.2, 3.4], [350, 388, 0, 25, 24, 2.2, 3.2], [408, 450, 0, 29, 24, 2.2, 2.6]])
  const seatTube = tube([[-8, 10, 0, 21, 30, 2.4, 2.6], [-28, 80, 0, 18, 25, 2.3, 2.8], [-53, 160, 0, 16.5, 20, 2.2, 3], [-80, 260, 0, 18.5, 17, 2.2, 3], [-106, 345, 0, 24, 15.5, 2.2, 3], [-126, 410, 0, 24, 14.5, 2.2, 3], [...onSeat(496.5, 1), 0, 24.5, 14.5, 2.2, 3]])
  const chainStay = tube([[-6, 2, 20, 22, 14], [-60, 14, 30, 17, 9.5, 2.6, 2.6], [-150, 34, 42, 14.5, 8.5, 2.8, 2.8], [-270, 53, 58, 13, 8, 2.8, 2.8], [-372, 68, 67, 13.5, 6.5, 2.6, 2.6], [-400, 72, 68.5, 14.5, 5.5, 2.4, 2.4]])
  const seatStay = tube([[-98, 340, 7, 9.5, 8], [-136, 308, 25.5, 9.5, 7, 2.4, 2.4], [-200, 250, 37.5, 9, 6.8, 2.4, 2.4], [-300, 163, 54, 8.2, 6.2, 2.4, 2.4], [-380, 93, 66.5, 9, 5.8, 2.4, 2.4], [-402, 73, 68.5, 11, 5.5, 2.4, 2.4]])
  const shell = disc(0, 0, -34, 34, 27, 4), drop = disc(...HUB_R, 63, 74, 16, 2.5)
  const seatTop = 499
  const tyreR = wheelGap(HUB_R, 347, 18.5)
  const frame = (x, y, z) => {
    const a = Math.abs(z)
    let d = smin(smin(headTube(x, y, a), topTube(x, y, a), 46), downTube(x, y, a), 40)
    d = smin(d, smin(seatTube(x, y, a), shell(x, y, a), 14), 0.01 + (y > 250 ? 34 : 22))
    let r = smin(chainStay(x, y, a), smin(seatStay(x, y, a), drop(x, y, a), 7), 12)
    d = smin(d, r, y > 200 ? 9 : 16)
    d = smax(d, -tyreR(x, y, a), 7)
    // the fork's crown starts at a clean seam; the seat clamp's top is cut square; so is the head tube
    const s = (x - HEAD[0]) * UP[0] + (y - HEAD[1]) * UP[1]
    if (x > 330) {
      const f = (x - HEAD[0]) * UP[1] - (y - HEAD[1]) * UP[0]
      d = smax(d, -smax(s + L, -(f + 33), 6), 4); d = smax(d, s, 2)
    }
    if (x < -90 && y > 380) d = smax(d, x * SEAT[0] + y * SEAT[1] - seatTop, 1.5)
    return d
  }
  add('frame', 'paint', mesh(frame, [-425, -34, -78, 492, 582, 78], 1.9, 0.2, 0.3))

  // ---- the owner's name, on both sides of the down tube, reading forwards and then backwards ----
  {
    const A = [118, 131], B = [366, 405], len = Math.hypot(B[0] - A[0], B[1] - A[1]), T = [(B[0] - A[0]) / len, (B[1] - A[1]) / len], long = 284, word = steven(long)
    for (const side of [1, -1]) {
      const pos = [], nor = []
      for (const [u, v] of word.tri) {
        const a = side > 0 ? (len - long) / 2 + u : (len + long) / 2 - u
        let b = v - word.height / 2, x, y
        // a stroke that would run off the tube's edge follows the edge
        do { x = A[0] + T[0] * a - T[1] * b; y = A[1] + T[1] * a + T[0] * b; b *= 0.97 } while (frame(x, y, 0) > -1.2)
        let z = 45
        for (let i = 0; i < 60; i++) z -= frame(x, y, z) * 0.8
        const e = 0.4, n = [frame(x + e, y, z) - frame(x - e, y, z), frame(x, y + e, z) - frame(x, y - e, z), frame(x, y, z + e) - frame(x, y, z - e)], l = Math.hypot(...n)
        pos.push(x + (n[0] / l) * 0.45, y + (n[1] / l) * 0.45, side * (z + (n[2] / l) * 0.45)); nor.push(n[0] / l, n[1] / l, (side * n[2]) / l)
      }
      // corners run the way that faces outwards
      for (let i = 0; i < pos.length; i += 9) {
        const [ax, ay, bx, by] = [pos[i + 3] - pos[i], pos[i + 4] - pos[i + 1], pos[i + 6] - pos[i], pos[i + 7] - pos[i + 1]]
        if ((ax * by - ay * bx) * side < 0) for (const L of [pos, nor]) for (let c = 0; c < 3; c++) [L[i + 3 + c], L[i + 6 + c]] = [L[i + 6 + c], L[i + 3 + c]]
      }
      const g = new THREE.BufferGeometry()
      g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3))
      add('frame', 'name', g)
    }
  }

  // ---- fork ----
  const blade = tube([[...h(L - 44, 5), 5, 29, 17, 2, 2.4], [...h(L - 8, 6), 15, 29, 17, 2, 2.4], [...h(L + 26, 8), 31, 28, 13, 2, 2.6], [492, 322, 41.5, 24.5, 9.5, 2, 2.8], [525, 232, 47.5, 20.5, 8, 2, 2.8], [557, 146, 51.5, 17, 6.8, 2, 2.8], [583, 80, 54, 14.5, 6, 2, 2.6], [588, 66, 54.3, 13.5, 5.8, 2, 2.4]], -1)
  const crown = tube([[...h(L - 44, 8), 0, 34, 29, 2, 2.4], [...h(L - 8, 8), 0, 34, 30, 2, 2.4], [...h(L + 18, 9), 0, 32, 33, 2, 2.4], [...h(L + 34, 11), 0, 27, 33, 2, 2.4]], -1)
  const tyreF = wheelGap(HUB_F, 347, 20)
  const fork = both((x, y, z) => { const s = (x - HEAD[0]) * UP[0] + (y - HEAD[1]) * UP[1]; return smax(smax(smin(blade(x, y, z), crown(x, y, z), 18), -tyreF(x, y, z), 9), s + L + 1.2, 4) })
  add('frame', 'paint', mesh(fork, [395, 40, -66, 620, 440, 66], 1.7, 0.22, 0.3))
  // the steering column shows in the seam, the headset cover on top
  add('frame', 'carbon', sweep([[...h(L - 10), 0], [...h(L + 8), 0]], [0, 0, 1], () => [21, 24], { n: 2 }))
  const cover = tube([[...h(4, 2.6), 0, 25, 19.4, 1.95, 2.4], [...h(-CAP - 3, 0.3), 0, 23.4, 18.4, 2, 2.4]], -1)
  add('frame', 'carbon', mesh((x, y, z) => { const s = (x - HEAD[0]) * UP[0] + (y - HEAD[1]) * UP[1]; return smax(smax(cover(x, y, z), s - CAP + 0.4, 1.6), 0.7 - s, 1.6) }, [340, 545, -30, 445, 595, 30], 1.1, 0.4))
  add('frame', 'carbon', sweep([[...onSeat(496, 0.5), 0], [...onSeat(503, 0.5), 0]], [0, 0, 1], () => [13.2, 22.8], { n: 2, seg: 40 }))
  // small hardware: axles, bottom bracket cups, bottle bolts
  add('frame', 'steel', cyl(5.6, -76, 76.5, ...HUB_R), cyl(5.6, -61, 61, ...HUB_F))
  add('frame', 'alloy', cyl(21, -42, 42, 0, 0, 40))
  for (const [x, y, nx, ny] of [[170, 222.5, -0.74, 0.67], [213, 270, -0.74, 0.67], [-39, 172, 0.96, 0.27], [-57, 234, 0.96, 0.27]]) add('frame', 'steel', new THREE.CylinderGeometry(4, 4.4, 5, 16).applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), new THREE.Vector3(nx, ny, 0).normalize())).translate(x, y, 0).toNonIndexed())

  // ---- seatpost, rails, saddle ----
  const T = BASE.saddle
  const post = tube([[...onSeat(T - 335), 0, 12, 7, 2, 3.2], [...onSeat(T - 320), 0, 16, 9.4, 2, 3.2], [...onSeat(T - 306), 0, 16.5, 9.8, 2, 3.2], [...onSeat(T - 290), 0, 16.5, 9.8, 2, 3.2], [...onSeat(T - 110), 0, 16.5, 9.8, 2, 3.2], [...onSeat(T - 75, -1), 0, 18, 10, 2, 3], [...onSeat(T - 52, 0), 0, 15, 11, 2.2, 2.6]])
  const [px, py] = onSeat(T - 47)
  add('saddle', 'carbon', mesh(join(8, post, disc(px, py, -13, 13, 13, 3)), [px - 60, 330, -20, px + 160, py + 18, 20], 1.8, 0.3, 0.08))
  const [sx, sy] = onSeat(T)
  add('saddle', 'alloy', mesh((x, y, z) => Math.min(block([px + 1, py + 11, 22], [16, 6.5, 6.5], 3, 3)(x, y, Math.abs(z)), disc(px, py + 1, -27, 27, 8.5, 2)(x, y, z)), [px - 24, py - 14, -32, px + 26, py + 24, 32], 1.2, 0.5))
  for (const s of [-1, 1]) add('seat', 'steel', sweep([[sx - 98, sy - 21, s * 24], [sx - 72, sy - 32, s * 23], [px - 15, py + 13, s * 22], [px + 25, py + 14, s * 22], [sx + 62, sy - 29, s * 17], [sx + 92, sy - 15, s * 9]], [0, 1, 0], () => [3.6, 3.6], { seg: 12 }))
  {
    // x, half width, top, thickness
    const rows = spline([[-130, 20, 13, 9], [-125, 46, 15, 17], [-112, 64, 15, 27], [-86, 72.5, 11.5, 37], [-55, 69, 6, 38], [-20, 53, 1.5, 34], [15, 36, 0, 31], [50, 25.5, 1, 30], [82, 21, 1, 29], [102, 18.5, -1.5, 27], [113, 13, -6, 19], [117, 5, -11, 9]], 72)
    const rings = rows.map(([x, w, top, t]) => Array.from({ length: 72 }, (_, k) => {
      const f = (k / 72) * Math.PI * 2, c = Math.cos(f), s = Math.sin(f), z = Math.sign(c) * Math.abs(c) ** 0.8 * w
      let y = s >= 0 ? s ** 0.9 * t * 0.52 : -(Math.abs(s) ** 1.1) * t * 0.3
      y += top - t * 0.52 - 9 * (z / 72) ** 2
      if (s > 0) y -= 9 * Math.exp(-((z / 8.5) ** 4)) * smooth(-108, -70, x) * smooth(92, 60, x) // relief channel
      return [sx + x, sy + y, z]
    }))
    add('seat', 'saddle', skin(rings))
    // carbon shell under the pad
    add('seat', 'carbon', skin(rows.slice(2, -3).map(([x, w, top, t]) => Array.from({ length: 40 }, (_, k) => { const f = (k / 40) * Math.PI * 2; return [sx + x, sy + top - t * 0.72 + Math.sin(f) * t * 0.22 - 9 * ((Math.cos(f) * w * 0.9) / 72) ** 2, Math.cos(f) * w * 0.88] }))))
  }

  // ---- stem and one-piece style bar ----
  const dir = [Math.cos(tilt), Math.sin(tilt)], st = (l, u = 0) => [STEER[0] + dir[0] * l - dir[1] * u, STEER[1] + dir[1] * l + dir[0] * u]
  const [cx, cy] = CLAMP
  const barPath = [[0, 0, 0], [0, 0.5, 45], [1, 1.5, 100], [2, 2.5, 150], [9, 2, 180], [30, 0, 195], [55, -4, 199.5], [71, -19, 200.5], [76, -45, 201.5], [68, -80, 203], [44, -108, 205], [8, -123, 207], [-42, -128, 209]]
  const path = spline(barPath, 240).map(([x, y, z]) => [cx + x, cy + y, z]), cut = 72, R = 5
  // bodies drawn 5 mm small and grown back, so their ends come out round
  const stemBody = tube([[...st(-24, 0), 0, 13, 14.5, 3, 3], [...st(0, 0), 0, 13.7, 15.5, 3, 3], [...st(50, 1), 0, 10.5, 14, 3, 3], [...st(100, 0), 0, 6.5, 15, 2.8, 2.8]])
  const column = tube([[...onHead(CAP - 4), 0, 23, 18, 2, 2.4], [...onHead(CAP + 24), 0, 23, 18.5, 2, 2.4]], -1)
  // the flat bar top, out to where the tape starts
  const top = path.slice(0, cut + 4), wide = top[top.length - 1][2]
  const wing = (x, y, z) => {
    const a = Math.min(Math.abs(z), wide), k = Math.max(1, top.findIndex((q) => q[2] >= a)), p = top[k - 1], q = top[k], t = clamp((a - p[2]) / (q[2] - p[2]))
    const w = lerp(24, 19, smooth(0, 120, a)), hh = lerp(11.6, 11.2, a / wide), u = x - lerp(p[0], q[0], t), v = y - lerp(p[1], q[1], t), l = Math.hypot(u, v)
    const e = l < 1e-6 ? -hh : l * (1 - 1 / (Math.abs(u / w) ** 2.15 + Math.abs(v / hh) ** 2.15) ** (1 / 2.15)), out = Math.abs(z) - wide
    return out > 0 ? Math.hypot(Math.max(e, 0), out) : e
  }
  const stem = (x, y, z) => smax(smin(smin(stemBody(x, y, z) - R, column(x, y, z), 9), wing(x, y, z), 26), -((x - HEAD[0]) * UP[0] + (y - HEAD[1]) * UP[1] - CAP - 0.3), 1.2)
  add('stem', 'carbon', mesh(stem, [STEER[0] - 45, STEER[1] - 40, -wide - 6, CLAMP[0] + 42, CLAMP[1] + 30, wide + 6], 1.5, 0.3, 0.2))
  add('stem', 'steel', cyl(3, -21, -19.4, ...st(-6, -6), 14), cyl(3, -21, -19.4, ...st(-6, 7), 14))
  const mirror = (g) => { const c = g.clone(), p = c.attributes.position, q = c.attributes.normal; for (let i = 0; i < p.count; i += 3) { for (const a of [p, q]) { const v = [0, 1, 2].map((k) => [a.getX(i + k), a.getY(i + k), -a.getZ(i + k)]);[v[0], v[2], v[1]].forEach((w, k) => a.setXYZ(i + k, ...w)) } } return c }
  const twice = (part, mat, g) => add(part, mat, g, mirror(g))
  // tape: a shallow overlap every turn
  twice('bar', 'rubber', sweep(path.slice(cut), [0, 1, 0], (t) => { const k = smooth(0, 0.16, t); return [lerp(13, 15.6, k), lerp(20.5, 15.6, k)] }, { n: 220, seg: 22, bump: (t, f) => { const q = (((t * 24 + f / (2 * Math.PI)) % 1) + 1) % 1; return 0.75 * (q < 0.86 ? q / 0.86 : (1 - q) / 0.14) } }))
  twice('bar', 'plastic', cyl(14.5, -2.4, 2.4, 0, 0, 28).rotateY(Math.PI / 2).translate(cx - 43.6, cy - 128, 209))
  // hoods and levers
  const hz = 200, H = (x, y, z = 0) => [cx + x, cy + y, hz + z]
  const hood = (x, y, z) => {
    const zz = hz + (z - hz) * 1.16 // slimmer than it is tall
    let d = smin(rod(H(44, 0), H(92, 9), 18.5, 18)(x, y, zz), rod(H(92, 9), H(126, 17), 18, 20)(x, y, zz), 14)
    d = smin(d, rod(H(130, 24), H(147, 45), 17, 11.5)(x, y, zz), 14)
    return d
  }
  const lever = (mat, g) => { add('hoodR', mat, g); add('hoodL', mat, mirror(g)) }
  lever('rubber', mesh(hood, [cx + 20, cy - 30, hz - 24, cx + 170, cy + 66, hz + 24], 1.8, 0.35, 0.08))
  lever('plastic', mesh((x, y, z) => smin(block(H(137, 7), [13, 17, 11.5], 6, -14)(x, y, z), rod(H(126, -2), H(140, -10), 9, 7)(x, y, z), 6), [cx + 105, cy - 28, hz - 18, cx + 165, cy + 40, hz + 18], 1.6, 0.4))
  lever('carbon', sweep([H(133, 22), H(146, -2), H(151, -32), H(148, -64), H(138, -94), H(124, -117)], [0, 0, 1], (t) => { const e = Math.sqrt(1 - clamp((t - 0.93) / 0.075) ** 2 * 0.9); return [lerp(7.5, 5.2, t) * e, lerp(11, 6, smooth(0, 0.9, t)) * e] }, { n: 56, seg: 24, sq: 2.6 }))

  // ---- cranks, pedals ----
  const crank = join(12, tube([[0, 0, 58, 21, 9], [40, 0, 60, 18, 9, 3.4, 3.4], [110, 0, 62.5, 15.5, 8.5, 3.6, 3.6], [160, 0, 65, 14.5, 7.8, 3.2, 3.2], [182, 0, 65.5, 12, 7]]), ...[24, 156, 208, 336].map((a) => rod([14 * Math.cos(rad(a)), 14 * Math.sin(rad(a)), 57], [64 * Math.cos(rad(a)), 64 * Math.sin(rad(a)), 54], 15, 11.5)), disc(0, 0, 45, 66, 24, 4))
  const flatCrank = (x, y, z) => smax(crank(x, y, z), 46.5 - z, 2)
  add('frame', 'carbon', mesh(flatCrank, [-82, -52, 42, 204, 52, 78], 1.8, 0.35, 0.08))
  add('frame', 'carbon', mesh(tube([[0, 0, -58, 21, 9], [-40, 0, -60, 18, 9, 3.4, 3.4], [-110, 0, -62.5, 15.5, 8.5, 3.6, 3.6], [-160, 0, -65, 14.5, 7.8, 3.2, 3.2], [-182, 0, -65.5, 12, 7]]), [-204, -28, -78, 28, 28, -40], 1.8, 0.35, 0.08))
  add('frame', 'alloy', cyl(11.5, 66, 68.6, 0, 0), cyl(11.5, -68.6, -66, 0, 0))
  for (const a of [24, 156, 208, 336]) add('frame', 'steel', cyl(4.6, 58, 61.6, 55 * Math.cos(rad(a)), 55 * Math.sin(rad(a)), 16))
  for (const s of [-1, 1]) {
    const x = s * 172.5
    add('frame', 'steel', cyl(6.8, Math.min(s * 64, s * 78), Math.max(s * 64, s * 78), x, 0, 18))
    // a road clipless pedal: body, open platform with the rear clip
    const ped = (X, Y, Z) => { const z = Z * s - 106; return smin(smax(block([x + 4, 1, 0], [43, 8.5, 31], 6, 0)(X, Y, z), -block([x + 23, 6, 0], [14, 20, 17], 6)(X, Y, z), 3), rod([x, 0, -30], [x, 0, 24], 10.5, 9)(X, Y, z), 6) }
    add('frame', 'plastic', mesh(ped, [x - 48, -18, s > 0 ? 68 : -146, x + 56, 20, s > 0 ? 146 : -68], 2, 0.35, 0.1))
  }

  // ---- derailleur bodies and brake calipers; chain, rings, sprockets and pulleys are drawn by the page ----
  const [rx, ry] = HUB_R, zc = 45.25, up = [rx - 26.7, ry - 57.2], low = [rx, ry - 130.5]
  const rd = join(7, disc(rx + 1, ry - 23, 66, 84, 12, 4), block([rx - 9, ry - 36, 76], [21, 11.5, 11], 6, 52), disc(up[0] + 3, up[1] + 5, zc + 9, 79, 14.5, 4), rod([rx - 18, ry - 27, 74], [rx - 32, ry - 44, 74], 8, 9))
  add('frame', 'plastic', mesh(rd, [rx - 62, ry - 90, 46, rx + 30, ry + 4, 94], 1.6, 0.35, 0.08))
  const cage = (z0, z1) => (x, y, z) => { const t = tube([[...up, 0, 15, 2], [(up[0] + low[0]) / 2 - 3, (up[1] + low[1]) / 2 - 1, 0, 11.5, 2], [...low, 0, 15.5, 2]], 1, 16); return smax(t(x, y, 0), Math.abs(z - (z0 + z1) / 2) - (z1 - z0) / 2, 1) }
  add('frame', 'carbon', mesh(cage(zc + 6.4, zc + 10), [rx - 60, ry - 160, zc + 3, rx + 30, ry - 30, zc + 14], 1.6, 0.35, 0.08), mesh(cage(zc - 9.5, zc - 6.6), [rx - 60, ry - 160, zc - 13, rx + 30, ry - 30, zc - 3], 1.6, 0.3, 0.08))
  add('frame', 'alloy', cyl(6, 66, 71, rx, ry - 14, 18))
  const fd = join(6, block([-41, 135, 40], [17, 14.5, 15], 6, 18), block([-46, 118, 26], [10, 19, 9], 4, 15), rod([-32, 127, 50], [-20, 119, 50], 6, 5))
  add('frame', 'plastic', mesh(fd, [-72, 90, 10, -4, 160, 64], 1.6, 0.35, 0.08))
  const calR = join(4, block([rx + 78, ry + 15, -58], [31, 12, 17], 6, -10), block([rx + 52, ry + 16, -56], [13, 14, 12], 5, -10))
  const calF = join(4, block([HUB_F[0] - 49, HUB_F[1] + 60, -48], [12, 30, 16], 6, 20))
  add('frame', 'plastic', mesh(calR, [rx + 28, ry - 10, -82, rx + 122, ry + 52, -36], 1.8, 0.35, 0.08), mesh(calF, [HUB_F[0] - 92, HUB_F[1] + 14, -70, HUB_F[0] - 20, HUB_F[1] + 106, -26], 1.8, 0.35, 0.08))

  // ---- wheels ----
  const wheel = (part, hub, depth, count, half, rotorZ, rotorR, dz = 0) => {
    const rIn = 312 - depth, at = (g) => g.translate(hub[0], hub[1], 0)
    const lathe = (pts, seg = 144) => { const g = new THREE.LatheGeometry(pts.map(([r, z]) => new THREE.Vector2(r, z)), seg).rotateX(Math.PI / 2); return at(g).toNonIndexed() }
    // rim: wide, blunt towards the hub
    const k = (f) => rIn + (312 - rIn) * f, side = [[k(0), 0.01], [k(0.012), 3.2], [k(0.05), 6.6], [k(0.13), 9.8], [k(0.27), 12.6], [k(0.45), 14.6], [k(0.65), 15.6], [k(0.85), 15.5], [k(0.97), 14.8], [k(1.02), 13.6], [k(1.03), 11.5], [k(1.03), 0.02]]
    add(part, 'rim', lathe([...side.map(([r, z]) => [r, -z]).reverse(), ...side]))
    // tyre: 28 mm, a little rounder than the rim is wide
    const arc = (a0, a1, n, r) => Array.from({ length: n + 1 }, (_, i) => { const a = rad(lerp(a1, a0, i / n)); return [325.2 + r * Math.cos(a), r * Math.sin(a)] })
    add(part, 'tyre', lathe(arc(-62, 62, 18, 13.95)))
    add(part, 'wall', lathe(arc(-166, -61, 12, 13.7)), lathe(arc(61, 166, 12, 13.7)))
    // hub with two flanges
    const hw = half - 6
    const prof = [[7, -hw], [12, -hw], [13, -hw + 6], [21, -hw + 9], [22, -hw + 12], [14, -hw + 17], [10.5, -hw * 0.45], [10.5, hw * 0.35], [14, hw - 25 + dz], [22, hw - 20 + dz], [21, hw - 17 + dz], [13, hw - 13 + dz], [12, hw], [7, hw]]
    add(part, 'alloy', lathe(prof, 40))
    const spoke = []
    for (let i = 0; i < count; i++) {
      const s = i % 2 ? 1 : -1, a = (i / count) * Math.PI * 2, pull = (Math.floor(i / 2) % 2 ? 1 : -1) * 1.15, fz = s > 0 ? hw - 18.5 + dz : -hw + 10.5
      const p = [20.5 * Math.cos(a + pull), 20.5 * Math.sin(a + pull), fz], q = [(rIn + 3) * Math.cos(a), (rIn + 3) * Math.sin(a), s * 1.2]
      const d = new THREE.Vector3(q[0] - p[0], q[1] - p[1], q[2] - p[2]), len = d.length()
      const g = new THREE.CylinderGeometry(1, 1, len, 6, 1, true).scale(1.35, 1, 0.55)
      const Y = d.clone().normalize(), Z = new THREE.Vector3(0, 0, 1).addScaledVector(Y, -Y.z).normalize(), X = new THREE.Vector3().crossVectors(Y, Z)
      spoke.push(at(g.applyMatrix4(new THREE.Matrix4().makeBasis(X, Y, Z)).translate((p[0] + q[0]) / 2, (p[1] + q[1]) / 2, (p[2] + q[2]) / 2)).toNonIndexed())
    }
    add(part, 'spoke', ...spoke)
    const [vx, vy] = [Math.cos(1.44), Math.sin(1.44)]
    add(part, 'steel', at(new THREE.CylinderGeometry(2, 2.6, 30, 10).applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), new THREE.Vector3(-vx, -vy, 0))).translate(vx * (rIn - 13), vy * (rIn - 13), 0)).toNonIndexed())
    // brake disc: slotted steel band on a dark five-arm carrier
    const band = new THREE.Shape(); band.absarc(0, 0, rotorR, 0, Math.PI * 2, false)
    const inner = new THREE.Path(); inner.absarc(0, 0, rotorR - 14.5, 0, Math.PI * 2, true); band.holes.push(inner)
    for (let i = 0; i < 30; i++) { const a = (i / 30) * Math.PI * 2, r = rotorR - 7.2 + (i % 3 - 1) * 3.6, q = new THREE.Path(); q.absellipse(r * Math.cos(a), r * Math.sin(a), 3.4, 1.5, 0, Math.PI * 2, true, a + 0.9); band.holes.push(q) }
    const flatDisc = flat(band, rotorZ - 0.9, rotorZ + 0.9, ...hub)
    add(part, 'steel', flatDisc)
    const spider = new THREE.Shape(), arms = 5
    for (let i = 0; i <= 120; i++) { const a = (i / 120) * Math.PI * 2, w = Math.cos(a * arms), r = lerp(25, rotorR - 12, smooth(0.35, 0.95, w)); spider[i ? 'lineTo' : 'moveTo'](r * Math.cos(a), r * Math.sin(a)) }
    add(part, 'carbon', flat(spider, rotorZ - 1.3, rotorZ + 1.3, ...hub, 0.4), cyl(17, rotorZ - 5, rotorZ + 3, ...hub, 28))
  }
  wheel('wheelF', HUB_F, 51, 18, 50, -39, 80)
  wheel('wheelR', HUB_R, 60, 24, 66, -53, 80, -22)

  return [...bins].map(([k, gs]) => {
    const [part, mat] = k.split('|'), g = mergeVertices(mergeGeometries(gs), 1e-3)
    g.applyMatrix4(new THREE.Matrix4().compose(new THREE.Vector3(O[0], O[1], 0), new THREE.Quaternion(), new THREE.Vector3(0.001, 0.001, 0.001)))
    g.normalizeNormals()
    return { part, mat, geo: g }
  })
}
