// The wind on the cover: lines of air that bend round the rider, and the grains it carries the rider in.
import * as THREE from 'three'
import { clamp, CLEAR, DIST, H, mix, W, wordsUniforms, type Rider } from './coverRider'

/** Lines of air that bend round the rider. */
export function airflow(rider: Rider, phone: boolean) {
  // the height of the body along the bike, smoothed like air would
  const top = new Float32Array(rider.w)
  for (let x = 0; x < rider.w; x++) { let y = 0; while (y < rider.h && rider.ink[y * rider.w + x] < 0.5) y++; top[x] = y >= rider.h ? -H / 2 : H / 2 - (y / rider.h) * H }
  const near = (x: number) => { let m = -3.3; for (let k = -26; k <= 26; k++) { const i = Math.round((x / W + 0.5) * rider.w) + k * 2; if (i >= 0 && i < rider.w) m = Math.max(m, top[i] - (k * k) * 0.0011) } return m }
  const cap = new Float32Array(300) // x from -15 to 15
  for (let i = 0; i < 300; i++) { let a = 0, w = 0; for (let k = -30; k <= 30; k++) { const q = Math.exp(-(k * k) / 160); a += near((i + k) / 10 - 15) * q; w += q } cap[i] = a / w }
  // behind the rider the air comes down slowly
  for (let i = 299; i >= 0; i--) if (i < 299) cap[i] = Math.max(cap[i], cap[i + 1] - 0.09)
  const capAt = (x: number) => { const f = Math.min(298.9, Math.max(0, (x + 15) * 10)), i = f | 0; return mix(cap[i], cap[i + 1], f - i) }

  const L = phone ? 150 : 230, P = 110, X0 = 15, X1 = -15
  let s = 99
  const r = () => (s = (s * 16807) % 2147483647) / 2147483647
  const pos: number[] = [], nxt: number[] = [], sd: number[] = [], idx: number[] = []
  const line = (y0: number, z0: number) => {
    const a = r(), b = r(), wide = (r() < 0.12 ? 2.4 : 1) * (0.6 + r() * 0.7), w = Math.exp(-((z0 / 0.8) ** 2)) * clamp((y0 + 1.4) / 1.6), rough = r() * 6
    const base = pos.length / 3
    const pt = (j: number): [number, number, number] => {
      const x = mix(X0, X1, j / P), c = capAt(x), u = clamp((y0 + 1.4) / 6.8)
      let y = mix(y0, c + 0.18 + (5.4 - c) * u ** 0.8, w)
      const wake = clamp((-1.8 - x) / 7) * w
      y += Math.sin(x * 1.7 + rough) * wake * 0.45
      const side = Math.exp(-((x / 2.6) ** 2)) * w * 0.75 * Math.sign(z0 || 1) * (1 - u)
      return [x, y, z0 + side + Math.cos(x * 1.3 + rough) * wake * 0.5]
    }
    for (let j = 0; j <= P; j++) {
      const p = pt(j), n = pt(j + 1)
      for (const k of [-1, 1]) { pos.push(...p); nxt.push(...n); sd.push(j / P, k * wide, a, b) }
      if (j < P) { const o = base + j * 2; idx.push(o, o + 1, o + 2, o + 1, o + 3, o + 2) }
    }
  }
  for (let i = 0; i < L; i++) {
    const close = i < L * 0.5
    line(close ? -0.8 + r() * 5.6 : -5 + r() * 11, close ? (r() * 2 - 1) * 0.7 : (r() < 0.5 ? -1 : 1) * (1.5 + r() * 5))
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  g.setAttribute('nxt', new THREE.Float32BufferAttribute(nxt, 3))
  g.setAttribute('sd', new THREE.Float32BufferAttribute(sd, 4))
  g.setIndex(idx)
  const u = { t: { value: 0 }, fast: { value: 1 }, aspect: { value: 1 }, wid: { value: 0.0035 }, on: { value: 1 }, calm: { value: 0 }, ...wordsUniforms() }
  const mk = (front: boolean) => new THREE.ShaderMaterial({
    uniforms: { ...u, front: { value: front ? 1 : 0 } }, transparent: true, depthWrite: false, depthTest: false, side: THREE.DoubleSide,
    vertexShader: `attribute vec3 nxt; attribute vec4 sd; uniform float aspect, wid; varying vec4 v; varying float z;
      void main(){
        vec4 a = projectionMatrix * modelViewMatrix * vec4(position, 1.0), b = projectionMatrix * modelViewMatrix * vec4(nxt, 1.0);
        vec2 d = (b.xy / max(b.w, 0.1) - a.xy / max(a.w, 0.1)) * vec2(aspect, 1.0); d = normalize(d + 1e-6);
        a.xy += vec2(-d.y / aspect, d.x) * sd.y * wid * a.w * clamp(16.0 / max(a.w, 0.5), 0.6, 5.0);
        gl_Position = a.w < 0.3 ? vec4(2.0, 2.0, 2.0, 1.0) : a; v = sd; z = position.z;
      }`,
    fragmentShader: `uniform float t, on, front, calm; varying vec4 v; varying float z; ${CLEAR}
      void main(){
        if ((z > 0.0 ? 1.0 : 0.0) != front) discard;
        float n = v.z > 0.55 ? 2.0 : 1.0, f = fract(v.x * n - t * (0.45 + v.w * 0.5) + v.z * 7.0);
        float len = 0.35 + v.w * 0.35, a = smoothstep(1.0 - len, 1.0, f) * step(f, 0.995);
        a = max(a, 0.10) * on * smoothstep(0.0, 0.06, v.x) * smoothstep(1.0, 0.85, v.x);
        a *= mix(1.0, front > 0.5 ? 0.3 : 0.85, calm) * mix(1.0, offWords(), calm);
        vec3 c = v.w > 0.82 ? vec3(0.006) : vec3(1.0);
        gl_FragColor = vec4(c, a);
        #include <colorspace_fragment>
      }`,
  })
  const behind = new THREE.Mesh(g, mk(false)), before = new THREE.Mesh(g, mk(true))
  behind.frustumCulled = before.frustumCulled = false
  behind.renderOrder = 1; before.renderOrder = 8
  return { behind, before, u, g }
}

export function grains(rider: Rider, N: number) {
  const home = new Float32Array(N * 3), seed = new Float32Array(N * 4)
  let s = 7654321
  const r = () => (s = (s * 16807) % 2147483647) / 2147483647
  for (let i = 0; i < N;) {
    const x = r() * rider.w, y = r() * rider.h, j = (y | 0) * rider.w + (x | 0)
    if (rider.ink[j] < 0.12 || r() > rider.ink[j] ** 1.3) continue
    const d = Math.min(rider.depth[j], 58) / 100, a = r() * 2 - 1
    home[i * 3] = (x / rider.w - 0.5) * W
    home[i * 3 + 1] = (0.5 - y / rider.h) * H
    home[i * 3 + 2] = Math.sign(a) * Math.sqrt(Math.abs(a)) * d * 1.05
    for (let k = 0; k < 4; k++) seed[i * 4 + k] = r()
    i++
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.BufferAttribute(home, 3))
  g.setAttribute('seed', new THREE.BufferAttribute(seed, 4))
  const u = { t: { value: 0 }, size: { value: 1 }, came: { value: 20 }, left: { value: 20 }, still: { value: 0 }, mouse: { value: new THREE.Vector3() }, ...wordsUniforms() }
  const mat = new THREE.ShaderMaterial({
    uniforms: u,
    vertexShader: `
      attribute vec4 seed; uniform float t, size, came, left, still; uniform vec3 mouse; varying vec3 c; varying float keep;
      void main(){
        vec3 h = position;
        // each grain lands as the front of the wind passes its place
        float k = 1.0 - clamp((came - h.x) / (5.0 + seed.y * 3.0), 0.0, 1.0); k = 1.0 - pow(1.0 - k, 1.6);
        vec3 far = vec3(h.x + 13.0 + seed.x * 6.0, h.y * (1.1 + seed.z) + (seed.w - 0.5) * 5.0, h.z + (seed.y - 0.5) * 7.0);
        float wob = k * (1.0 - k);
        vec3 p = mix(far, h, k) + vec3(0.0, sin(k * 9.0 + seed.x * 6.28), cos(k * 8.0 + seed.z * 6.28)) * wob * 2.0;
        // and leaves the same way
        float g = clamp((h.x - left) / (4.0 + seed.y * 3.0), 0.0, 1.0);
        p.x -= g * g * (11.0 + seed.x * 8.0) + g * 0.6;
        p.y += sin(g * 5.0 + seed.z * 6.28) * g * 1.3 + g * (seed.w - 0.3) * 1.6; p.z += (seed.y - 0.5) * g * 5.0;
        vec2 m = p.xy - mouse.xy; float q = exp(-dot(m, m) / 0.55) * mouse.z;
        p.xy += normalize(m + 1e-4) * q * (0.5 + seed.x * 0.7); p.x -= q * 0.4; p.z += q * (seed.y * 2.4 - 0.6);
        float dust = 0.0;
        if (seed.w > 0.86 && still < 0.5 && k >= 1.0 && g <= 0.0) {
          float f = fract(t * (0.3 + seed.x * 0.3) + seed.z); dust = f * smoothstep(0.0, 5.0, h.x - came);
          p += vec3(-dust * dust * 7.5 - dust * 0.8, sin(f * 5.0 + seed.y * 6.28) * dust * 0.4 + dust * seed.y * 0.5, (seed.x - 0.5) * dust * 3.0);
        }
        vec4 mv = modelViewMatrix * vec4(p, 1.0);
        gl_Position = projectionMatrix * mv;
        float loose = max(max(1.0 - k, g), max(q, dust));
        gl_PointSize = min(size * (0.8 + seed.x * 0.5) * mix(0.62, 1.4, loose) * (1.0 - dust * 0.75) * ${DIST.toFixed(1)} / max(0.4, -mv.z), size * 7.0);
        if (k <= 0.0 || g >= 1.0) gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
        keep = 1.0 - k;
        c = seed.y > 0.8 ? mix(vec3(0.0056), vec3(1.0), smoothstep(0.02, 0.3, loose)) : vec3(0.0056);
      }`,
    fragmentShader: `varying vec3 c; varying float keep; ${CLEAR} void main(){ vec2 d = gl_PointCoord - 0.5; if (dot(d, d) > 0.25 * max(keep, offWords())) discard; gl_FragColor = vec4(c, 1.0);
      #include <colorspace_fragment>
    }`,
  })
  const pts = new THREE.Points(g, mat)
  pts.frustumCulled = false
  return { pts, u, dispose() { g.dispose(); mat.dispose() } }
}

