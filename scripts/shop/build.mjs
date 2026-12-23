// Bakes soft light into the workshop with a small path tracer, then packs the bike and the room into a file each
// (the cover needs only the bike).
// Run it only when the bike or the workshop changes: node scripts/shop/build.mjs
// It writes src/ui/bike.pack and src/ui/room.pack (gzipped, because GitHub Pages does not compress unknown file types).
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads'
import { availableParallelism } from 'node:os'
import { writeFileSync } from 'node:fs'
import { gzipSync } from 'node:zlib'
import { ALBEDO, LIGHTS, MODEL, buildBike, buildShop } from './scene.mjs'

const SPP = Number(process.env.SPP ?? 64)
const ROOM = new Set(['shop', 'back', 'top', 'front', 'stand'])

/** bounding volume tree over a triangle soup */
function bvh(T) {
  const n = T.length / 9, idx = new Uint32Array(n).map((_, i) => i), C = new Float32Array(n * 3)
  for (let i = 0; i < n; i++) for (let a = 0; a < 3; a++) C[i * 3 + a] = (T[i * 9 + a] + T[i * 9 + 3 + a] + T[i * 9 + 6 + a]) / 3
  const box = new Float32Array(n * 2 * 6), kid = new Int32Array(n * 2), cnt = new Int32Array(n * 2)
  let used = 1
  const stack = [[0, 0, n]]
  while (stack.length) {
    const [node, s, e] = stack.pop()
    const b = [1e9, 1e9, 1e9, -1e9, -1e9, -1e9], c = [1e9, 1e9, 1e9, -1e9, -1e9, -1e9]
    for (let k = s; k < e; k++) { const i = idx[k]; for (let a = 0; a < 3; a++) { for (let v = 0; v < 3; v++) { const x = T[i * 9 + v * 3 + a]; if (x < b[a]) b[a] = x; if (x > b[a + 3]) b[a + 3] = x } const x = C[i * 3 + a]; if (x < c[a]) c[a] = x; if (x > c[a + 3]) c[a + 3] = x } }
    box.set(b, node * 6)
    const d = [c[3] - c[0], c[4] - c[1], c[5] - c[2]], ax = d.indexOf(Math.max(...d))
    if (e - s <= 4 || d[ax] < 1e-7) { kid[node] = s; cnt[node] = e - s; continue }
    // binned surface-area split
    const B = 12, bins = Array.from({ length: B }, () => ({ n: 0, b: [1e9, 1e9, 1e9, -1e9, -1e9, -1e9] })), at = (i) => Math.min(B - 1, Math.floor(((C[i * 3 + ax] - c[ax]) / d[ax]) * B))
    const grow = (p, q) => { for (let a = 0; a < 3; a++) { p[a] = Math.min(p[a], q[a]); p[a + 3] = Math.max(p[a + 3], q[a + 3]) } }
    for (let k = s; k < e; k++) { const i = idx[k], q = bins[at(i)]; q.n++; for (let v = 0; v < 3; v++) for (let a = 0; a < 3; a++) { const x = T[i * 9 + v * 3 + a]; if (x < q.b[a]) q.b[a] = x; if (x > q.b[a + 3]) q.b[a + 3] = x } }
    const area = (q) => { const x = q[3] - q[0], y = q[4] - q[1], z = q[5] - q[2]; return x * y + y * z + z * x }
    let best = 1e30, cut = 1
    for (let j = 1; j < B; j++) { const l = [1e9, 1e9, 1e9, -1e9, -1e9, -1e9], r = [...l]; let nl = 0, nr = 0; bins.forEach((q, k) => { if (!q.n) return; if (k < j) { grow(l, q.b); nl += q.n } else { grow(r, q.b); nr += q.n } }); if (!nl || !nr) continue; const f = area(l) * nl + area(r) * nr; if (f < best) { best = f; cut = j } }
    let i = s, j = e - 1
    while (i <= j) { if (at(idx[i]) < cut) i++; else { const t = idx[i]; idx[i] = idx[j]; idx[j--] = t } }
    if (i === s || i === e) i = (s + e) >> 1
    kid[node] = used; cnt[node] = 0
    stack.push([used, s, i], [used + 1, i, e]); used += 2
  }
  const st = new Int32Array(64), hit = { t: 0, i: -1 }
  /** nearest hit, or any hit when `any` */
  return function cast(ox, oy, oz, dx, dy, dz, max, any) {
    const ix = 1 / dx, iy = 1 / dy, iz = 1 / dz
    let sp = 0; st[sp++] = 0; hit.t = max; hit.i = -1
    while (sp) {
      const nd = st[--sp], q = nd * 6
      let a = (box[q] - ox) * ix, b = (box[q + 3] - ox) * ix, lo = Math.min(a, b), hi = Math.max(a, b)
      a = (box[q + 1] - oy) * iy; b = (box[q + 4] - oy) * iy; lo = Math.max(lo, Math.min(a, b)); hi = Math.min(hi, Math.max(a, b))
      a = (box[q + 2] - oz) * iz; b = (box[q + 5] - oz) * iz; lo = Math.max(lo, Math.min(a, b)); hi = Math.min(hi, Math.max(a, b))
      if (!(hi >= Math.max(lo, 0)) || lo > hit.t) continue
      if (!cnt[nd]) { st[sp++] = kid[nd]; st[sp++] = kid[nd] + 1; continue }
      for (let k = kid[nd]; k < kid[nd] + cnt[nd]; k++) {
        const o = idx[k] * 9, ax = T[o], ay = T[o + 1], az = T[o + 2], e1x = T[o + 3] - ax, e1y = T[o + 4] - ay, e1z = T[o + 5] - az, e2x = T[o + 6] - ax, e2y = T[o + 7] - ay, e2z = T[o + 8] - az
        const px = dy * e2z - dz * e2y, py = dz * e2x - dx * e2z, pz = dx * e2y - dy * e2x, det = e1x * px + e1y * py + e1z * pz
        if (Math.abs(det) < 1e-14) continue
        const inv = 1 / det, tx = ox - ax, ty = oy - ay, tz = oz - az, u = (tx * px + ty * py + tz * pz) * inv
        if (u < 0 || u > 1) continue
        const qx = ty * e1z - tz * e1y, qy = tz * e1x - tx * e1z, qz = tx * e1y - ty * e1x, v = (dx * qx + dy * qy + dz * qz) * inv
        if (v < 0 || u + v > 1) continue
        const t = (e2x * qx + e2y * qy + e2z * qz) * inv
        if (t > 1e-4 && t < hit.t) { hit.t = t; hit.i = idx[k]; if (any) return hit }
      }
    }
    return hit
  }
}

function tracer({ T, A }) {
  const cast = bvh(T)
  let seed = 1
  const rnd = () => { seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296 }
  const L = LIGHTS.map((l) => { const n = l.n, len = Math.hypot(...n), N = n.map((x) => x / len); const up = Math.abs(N[1]) > 0.9 ? [0, 0, 1] : [0, 1, 0]; let u = [up[1] * N[2] - up[2] * N[1], up[2] * N[0] - up[0] * N[2], up[0] * N[1] - up[1] * N[0]]; const ul = Math.hypot(...u); u = u.map((x) => x / ul); const v = [N[1] * u[2] - N[2] * u[1], N[2] * u[0] - N[0] * u[2], N[0] * u[1] - N[1] * u[0]]; return { ...l, n: N, u, v } })
  const direct = (x, y, z, nx, ny, nz, s) => {
    let e = 0
    for (const l of L) {
      const a = (rnd() - 0.5) * l.w, b = (rnd() - 0.5) * l.h
      const dx = l.c[0] + l.u[0] * a + l.v[0] * b - x, dy = l.c[1] + l.u[1] * a + l.v[1] * b - y - 0.004 * (l.tube ? 1 : 0), dz = l.c[2] + l.u[2] * a + l.v[2] * b - z
      const d2 = dx * dx + dy * dy + dz * dz, d = Math.sqrt(d2), c1 = (dx * nx + dy * ny + dz * nz) / d, c2 = -(dx * l.n[0] + dy * l.n[1] + dz * l.n[2]) / d
      if (c1 <= 0 || c2 <= 0) continue
      if (cast(x, y, z, dx / d, dy / d, dz / d, d - 0.012, true).i < 0) e += (l.e * c1 * c2 * l.w * l.h) / (d2 * Math.PI)
    }
    return e
  }
  const bounce = (nx, ny, nz, u1, u2) => { const r = Math.sqrt(u1), f = 2 * Math.PI * u2, s = nz >= 0 ? 1 : -1, a = -1 / (s + nz), b = nx * ny * a, X = r * Math.cos(f), Y = r * Math.sin(f), Z = Math.sqrt(1 - u1); return [X * (1 + s * nx * nx * a) + Y * b + Z * nx, X * s * b + Y * (s + ny * ny * a) + Z * ny, X * -s * nx + Y * -ny + Z * nz] }
  const SKY = 0.42
  /** light arriving at a point, r g b */
  function light(px, py, pz, nx, ny, nz, spp, id) {
    seed = id * 7919 + 13
    const E = [0, 0, 0], ox = px + nx * 0.003, oy = py + ny * 0.003, oz = pz + nz * 0.003, side = Math.ceil(Math.sqrt(spp))
    for (let s = 0; s < spp; s++) {
      const d0 = direct(ox, oy, oz, nx, ny, nz); E[0] += d0; E[1] += d0; E[2] += d0
      let x = ox, y = oy, z = oz, n = [nx, ny, nz], w = [1, 1, 1]
      let d = bounce(nx, ny, nz, ((s % side) + rnd()) / side, (Math.floor(s / side) + rnd()) / side)
      for (let k = 0; k < 3; k++) {
        const h = cast(x, y, z, d[0], d[1], d[2], 50, false)
        if (h.i < 0) { for (let c = 0; c < 3; c++) E[c] += w[c] * SKY; break }
        const o = h.i * 9, e1 = [T[o + 3] - T[o], T[o + 4] - T[o + 1], T[o + 5] - T[o + 2]], e2 = [T[o + 6] - T[o], T[o + 7] - T[o + 1], T[o + 8] - T[o + 2]]
        n = [e1[1] * e2[2] - e1[2] * e2[1], e1[2] * e2[0] - e1[0] * e2[2], e1[0] * e2[1] - e1[1] * e2[0]]
        const len = Math.hypot(...n) || 1, flip = n[0] * d[0] + n[1] * d[1] + n[2] * d[2] > 0 ? -1 : 1
        n = n.map((q) => (q / len) * flip)
        x += d[0] * h.t + n[0] * 0.002; y += d[1] * h.t + n[1] * 0.002; z += d[2] * h.t + n[2] * 0.002
        for (let c = 0; c < 3; c++) w[c] *= A[h.i * 3 + c]
        if (w[0] + w[1] + w[2] < 0.02) break
        const q = direct(x, y, z, ...n)
        for (let c = 0; c < 3; c++) E[c] += w[c] * q
        d = bounce(...n, rnd(), rnd())
      }
    }
    return E.map((v) => v / spp)
  }
  /** share of the open sky a point on the bike can see, within 40 cm */
  function open(px, py, pz, nx, ny, nz, spp, id) {
    seed = id * 104729 + 7
    let f = 0
    for (let s = 0; s < spp; s++) { const d = bounce(nx, ny, nz, (s + rnd()) / spp, (s * 0.61803) % 1); const h = cast(px + nx * 0.0012, py + ny * 0.0012, pz + nz * 0.0012, d[0], d[1], d[2], 0.4, false); f += h.i < 0 ? 1 : Math.min(1, h.t / 0.4) ** 0.7 }
    return f / spp
  }
  return { light, open }
}

if (!isMainThread) {
  const { T, A, jobs, lo, hi, step } = workerData
  const tr = tracer({ T, A })
  // the bike alone moves its own parts, so it only gets a gentle self-shadow
  for (const j of jobs) for (let i = lo; i < j.n; i += step) {
    const P = j.pos, N = j.nor, k = i * 3
    if (j.bike) j.out[i] = tr.open(P[k], P[k + 1], P[k + 2], N[k], N[k + 1], N[k + 2], 40, i + 1)
    else j.out.set(tr.light(P[k], P[k + 1], P[k + 2], N[k], N[k + 1], N[k + 2], SPP, i + 1), k)
  }
  parentPort.postMessage('done')
} else {
  const t0 = Date.now()
  const { MeshoptEncoder } = await import('meshoptimizer')
  await MeshoptEncoder.ready
  const bike = await buildBike()
  const shop = await buildShop(bike)
  const all = [...bike, ...shop]
  // the door wall shades nothing: the light was set up with that side open
  const solid = all.filter((m) => m.part !== 'front')
  const tris = solid.reduce((s, m) => s + m.geo.index.count / 3, 0)
  console.log('bike', bike.map((m) => `${m.part}/${m.mat}:${m.geo.index.count / 3}`).join(' '))
  console.log('shop', shop.map((m) => `${m.mat}:${m.geo.index.count / 3}t/${m.geo.attributes.position.count}v`).join(' '), '| all', tris)
  const share = (n, C = Float32Array) => new C(new SharedArrayBuffer(n * C.BYTES_PER_ELEMENT))
  const T = share(tris * 9), A = share(tris * 3)
  let o = 0
  for (const m of solid) { const P = m.geo.attributes.position.array, I = m.geo.index.array, a = ALBEDO[m.mat] ?? [0.03, 0.03, 0.03]; for (let i = 0; i < I.length; i += 3, o++) { for (let v = 0; v < 3; v++) for (let c = 0; c < 3; c++) T[o * 9 + v * 3 + c] = P[I[i + v] * 3 + c]; A.set(a, o * 3) } }
  const jobs = all.map((m) => { const n = m.geo.attributes.position.count, isBike = !ROOM.has(m.part), pos = share(n * 3), nor = share(n * 3); pos.set(m.geo.attributes.position.array); nor.set(m.geo.attributes.normal.array); return { n, bike: isBike, pos, nor, out: share(n * (isBike ? 1 : 3)) } })
  const W = Math.max(2, availableParallelism() - 2)
  await Promise.all(Array.from({ length: W }, (_, w) => new Promise((r, j) => { const k = new Worker(new URL(import.meta.url), { workerData: { T, A, jobs, lo: w, hi: 0, step: W } }); k.on('message', r); k.on('error', j) })))
  console.log('baked in', ((Date.now() - t0) / 1000).toFixed(1), 's on', W, 'threads')

  // even out sampling grain: each point takes a share from neighbours on the same flat face
  all.forEach((m, mi) => {
    const j = jobs[mi], rounds = { wall: 7, ceil: 7, floor: 3 }[m.mat] ?? 2
    if (j.bike) return
    const I = m.geo.index.array, N = j.nor, sum = new Float32Array(j.n * 3), w = new Float32Array(j.n)
    for (let k = 0; k < rounds; k++) {
      sum.set(j.out); w.fill(1)
      for (let t = 0; t < I.length; t += 3) for (const [a, b] of [[I[t], I[t + 1]], [I[t + 1], I[t + 2]], [I[t + 2], I[t]]]) {
        if (N[a * 3] * N[b * 3] + N[a * 3 + 1] * N[b * 3 + 1] + N[a * 3 + 2] * N[b * 3 + 2] < 0.98) continue
        for (let c = 0; c < 3; c++) { sum[a * 3 + c] += j.out[b * 3 + c] * 0.5; sum[b * 3 + c] += j.out[a * 3 + c] * 0.5 }
        w[a] += 0.5; w[b] += 0.5
      }
      for (let i = 0; i < j.n; i++) for (let c = 0; c < 3; c++) j.out[i * 3 + c] = sum[i * 3 + c] / w[i]
    }
  })

  // ---- pack: quantised, meshopt-coded streams with a JSON head
  const packer = () => {
    const chunks = [], meshes = []; let at = 0
    return { chunks, meshes, push: (b) => { const r = [at, b.length]; chunks.push(b); at += b.length; const pad = (4 - (at % 4)) % 4; if (pad) { chunks.push(new Uint8Array(pad)); at += pad } return r } }
  }
  const packs = { bike: packer(), room: packer() }
  all.forEach((m, mi) => {
    const j = jobs[mi], I = Uint32Array.from(m.geo.index.array), [remap, unique] = MeshoptEncoder.reorderMesh(I, true, true)
    let r = 0; for (let k = 0; k < j.pos.length; k++) r = Math.max(r, Math.abs(j.pos[k]))
    const pos = new Int16Array(unique * 4), nor = new Int8Array(unique * 4), col = new Uint16Array(unique * 4)
    for (let i = 0; i < j.n; i++) {
      const t = remap[i]; if (t === 0xffffffff) continue
      for (let c = 0; c < 3; c++) { pos[t * 4 + c] = Math.round((j.pos[i * 3 + c] / r) * 32767); nor[t * 4 + c] = Math.round(j.nor[i * 3 + c] * 127) }
      if (j.bike) nor[t * 4 + 3] = Math.round(j.out[i] * 127)
      else for (let c = 0; c < 3; c++) col[t * 4 + c] = Math.round(Math.min(1, j.out[i * 3 + c] / 4) ** 0.5 * 4095) * 16
    }
    const { push, meshes } = packs[j.bike ? 'bike' : 'room']
    const enc = (a) => push(MeshoptEncoder.encodeVertexBuffer(new Uint8Array(a.buffer), unique, a.byteLength / unique))
    meshes.push({ part: m.part, mat: m.mat, v: unique, i: I.length, r, pos: enc(pos), nor: enc(nor), ...(j.bike ? {} : { col: enc(col) }), idx: push(MeshoptEncoder.encodeIndexBuffer(new Uint8Array(I.buffer), I.length, 4)) })
  })
  for (const [name, { chunks, meshes }] of Object.entries(packs)) {
    const head = Buffer.from(JSON.stringify({ meshes, lights: name === 'room' ? LIGHTS : [], model: MODEL })), pad = (4 - (head.length % 4)) % 4
    const n = Buffer.alloc(4); n.writeUInt32LE(head.length + pad)
    const file = Buffer.concat([n, head, Buffer.alloc(pad, 32), ...chunks.map((c) => Buffer.from(c.buffer, c.byteOffset, c.byteLength))])
    const packed = gzipSync(file, { level: 9 })
    writeFileSync(new URL(`../../src/ui/${name}.pack`, import.meta.url), packed)
    console.log(`${name}.pack`, (packed.length / 1e6).toFixed(2), 'MB, unpacked', (file.length / 1e6).toFixed(2), 'MB')
  }
  console.log('total', ((Date.now() - t0) / 1000).toFixed(1), 's')
}
