// The rider on the bike in 3D: the cover's rider, limb by limb. The outlines (how thick a thigh, a back or a
// helmet is, front and behind) are read off the cover photo; the joints come from riderPose.
import * as THREE from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import type { Joints, RiderBody } from './riderPose'

type V3 = THREE.Vector3
const V = (x: number, y: number, z = 0) => new THREE.Vector3(x, y, z)
const mix = THREE.MathUtils.lerp
const SIDES = 24

/** a table [at, value …] read at x, smoothly */
function read(t: number[][], x: number, k: number): number {
  let i = 1
  while (i < t.length - 1 && t[i][0] < x) i++
  const a = t[i - 1], b = t[i], u = Math.min(1, Math.max(0, (x - a[0]) / (b[0] - a[0])))
  const m = (j: number) => { const p = t[Math.max(0, j - 1)], q = t[Math.min(t.length - 1, j + 1)]; return (q[k] - p[k]) / (q[0] - p[0]) }
  const h = b[0] - a[0], u2 = u * u, u3 = u2 * u
  return (2 * u3 - 3 * u2 + 1) * a[k] + (u3 - 2 * u2 + u) * h * m(i - 1) + (-2 * u3 + 3 * u2) * b[k] + (u3 - u2) * h * m(i)
}

/** A closed skin over a row of rings; each ring reaches a different way to its front, its back and its sides. */
class Skin {
  readonly mesh: THREE.Mesh
  private pos: THREE.BufferAttribute
  readonly rows: number
  constructor(rows: number, mat: THREE.Material) {
    this.rows = rows
    const g = new THREE.BufferGeometry(), idx: number[] = []
    this.pos = new THREE.BufferAttribute(new Float32Array(rows * SIDES * 3), 3).setUsage(THREE.DynamicDrawUsage)
    for (let i = 0; i < rows - 1; i++) for (let j = 0; j < SIDES; j++) {
      const a = i * SIDES + j, b = i * SIDES + ((j + 1) % SIDES), c = a + SIDES, d = b + SIDES
      idx.push(a, b, c, b, d, c)
    }
    g.setAttribute('position', this.pos)
    g.setIndex(idx)
    this.mesh = new THREE.Mesh(g, mat)
    this.mesh.frustumCulled = false
  }
  ring(i: number, c: V3, front: V3, side: V3, f: number, b: number, s: number) {
    for (let j = 0; j < SIDES; j++) {
      const a = (j / SIDES) * Math.PI * 2, x = Math.cos(a), y = Math.sin(a), k = x > 0 ? x * f : x * b, w = y * s
      this.pos.setXYZ(i * SIDES + j, c.x + front.x * k + side.x * w, c.y + front.y * k + side.y * w, c.z + front.z * k + side.z * w)
    }
  }
  done() {
    this.pos.needsUpdate = true
    this.mesh.geometry.computeVertexNormals()
  }
}

/** A way through joints that is rounded at each of them and still passes through it. */
function way(p: V3[], round: number[]) {
  const parts: { len: number; at: (t: number) => V3 }[] = []
  let from = p[0]
  for (let i = 1; i < p.length; i++) {
    const last = i === p.length - 1, r = last ? 0 : round[i - 1]
    const to = last ? p[i] : p[i].clone().lerp(p[i - 1], Math.min(0.45, r / p[i].distanceTo(p[i - 1])))
    const a = from, len = a.distanceTo(to)
    parts.push({ len, at: (t) => a.clone().lerp(to, t) })
    if (last) break
    const out = p[i].clone().lerp(p[i + 1], Math.min(0.45, r / p[i].distanceTo(p[i + 1])))
    const c = p[i].clone().multiplyScalar(2).addScaledVector(to, -0.5).addScaledVector(out, -0.5).lerp(p[i], 0.35)
    parts.push({ len: to.distanceTo(p[i]) + p[i].distanceTo(out), at: (t) => to.clone().multiplyScalar((1 - t) ** 2).addScaledVector(c, 2 * t * (1 - t)).addScaledVector(out, t * t) })
    from = out
  }
  return { len: parts.map((q) => q.len), at: (k: number, t: number) => parts[k].at(t) }
}

// ---- outlines, read off the photo: [place along the bone, front, back, half width] as shares of the bone ----
const THIGH = [[-0.24, 0, 0, 0], [-0.21, 0.13, 0.12, 0.1], [-0.12, 0.24, 0.22, 0.19], [0, 0.3, 0.27, 0.225], [0.18, 0.3, 0.27, 0.225], [0.4, 0.26, 0.225, 0.2], [0.6, 0.225, 0.19, 0.17], [0.8, 0.185, 0.165, 0.145], [1, 0.158, 0.15, 0.135]]
const SHIN = [[0, 0.158, 0.15, 0.135], [0.12, 0.135, 0.13, 0.13], [0.28, 0.12, 0.155, 0.135], [0.42, 0.112, 0.145, 0.125], [0.58, 0.102, 0.112, 0.1], [0.75, 0.088, 0.085, 0.078], [0.9, 0.08, 0.075, 0.07], [1, 0.085, 0.08, 0.072], [1.06, 0.07, 0.07, 0.06]]
const UPPER = [[-0.15, 0, 0, 0], [-0.13, 0.11, 0.11, 0.09], [-0.07, 0.18, 0.18, 0.14], [0.06, 0.215, 0.215, 0.17], [0.3, 0.2, 0.2, 0.165], [0.6, 0.18, 0.175, 0.155], [0.85, 0.155, 0.155, 0.14], [1, 0.15, 0.155, 0.135]]
const FORE = [[0, 0.16, 0.165, 0.145], [0.2, 0.165, 0.165, 0.15], [0.45, 0.145, 0.14, 0.13], [0.75, 0.108, 0.1, 0.1], [0.95, 0.09, 0.085, 0.1]]
/** the back's line and the belly's, along hip to shoulder; half width */
const TRUNK = [[-0.32, 0, 0, 0], [-0.3, 0.05, 0.08, 0.1], [-0.25, 0.115, 0.19, 0.2], [-0.15, 0.19, 0.27, 0.29], [-0.06, 0.238, 0.295, 0.325], [0.04, 0.275, 0.29, 0.335], [0.14, 0.318, 0.25, 0.325], [0.23, 0.337, 0.2, 0.31], [0.33, 0.35, 0.16, 0.295], [0.43, 0.35, 0.148, 0.29], [0.52, 0.331, 0.175, 0.3], [0.62, 0.312, 0.215, 0.32], [0.71, 0.293, 0.25, 0.345], [0.81, 0.264, 0.262, 0.37], [0.91, 0.229, 0.24, 0.39], [1, 0.196, 0.2, 0.375], [1.08, 0.155, 0.15, 0.29], [1.15, 0.085, 0.085, 0.15], [1.18, 0, 0, 0]]
/** helmet, face and neck, row by row down the photo: [y, back, front, half width], in its points */
const HEAD = [[28, 744, 746, 0], [30, 722, 770, 16], [34, 716, 799, 29], [42, 716, 825, 43], [50, 716, 838, 52], [58, 716, 845, 58], [66, 714, 852, 62], [74, 712, 858, 65], [82, 711, 863, 66], [90, 711, 868, 67], [98, 711, 870, 67], [106, 713, 872, 66], [114, 719, 873, 65], [122, 721, 874, 63], [130, 719, 874, 60], [137, 716, 873, 57], [141, 713, 851, 50], [148, 709, 847, 48], [156, 704, 851, 47], [163, 700, 855, 46], [170, 697, 855, 45], [175, 695, 844, 45], [180, 693, 842, 44], [188, 691, 834, 43], [195, 689, 830, 42], [202, 687, 831, 40], [209, 684, 827, 38], [215, 681, 818, 37], [220, 678, 792, 38], [228, 673, 768, 40], [238, 666, 754, 43], [252, 655, 742, 46], [270, 645, 730, 44], [282, 650, 715, 20], [284, 680, 682, 0]]
const NECK = [702, 182], PHOTO_TORSO = 26, PHOTO_HEIGHT = 1240
/** the shoe from heel to toe: [place, top, bottom, half width] as shares of its length; its sole is level */
const SHOE = [[0, 0.1, 0.09, 0], [0.015, 0.21, 0.03, 0.06], [0.06, 0.3, 0.005, 0.1], [0.16, 0.36, 0, 0.125], [0.27, 0.36, 0, 0.13], [0.38, 0.29, 0.01, 0.13], [0.52, 0.215, 0.01, 0.145], [0.68, 0.17, 0, 0.17], [0.82, 0.135, 0.005, 0.165], [0.93, 0.1, 0.022, 0.12], [0.985, 0.075, 0.04, 0.06], [1, 0.057, 0.055, 0]]
/** the same shoe seen close up: a round toe box, which the outline from afar leaves out */
const SHOE_NEAR = [[0, 0.1, 0.09], [0.015, 0.21, 0.03], [0.06, 0.3, 0.005], [0.16, 0.36, 0], [0.27, 0.355, 0], [0.38, 0.3, 0.004], [0.52, 0.255, 0.004], [0.68, 0.222, 0], [0.82, 0.2, 0.004], [0.92, 0.172, 0.014], [0.975, 0.128, 0.034], [1, 0.078, 0.076]]

export interface Rider {
  group: THREE.Group
  /** the joints as drawn, for the white lines: hip, shoulder, elbow, hand / hip, knee, ankle */
  joints: (j: Joints, side?: 1 | -1) => { arm: V3[]; leg: V3[] }
  set: (j: Joints) => void
  /** 0 gone, 1 there; in between it is made of grains */
  fade: (o: number) => void
  /** close up the shoes turn white, so they stand out from the crank; `cleat`: with the cleat under them */
  feet: (white: number, cleat: boolean) => void
}

/** `origin`: the bottom bracket in the scene; `handZ`: how far out the hands are. */
export function makeRider(b: () => RiderBody, origin: V3, handZ: number): Rider {
  // the cover's black, with a thin edge of light so an arm still stands out from the body behind it
  const there = { value: 1 }, white = { value: 0 }
  const skin = (lit: { value: number }) => new THREE.ShaderMaterial({
    uniforms: { there, lit },
    vertexShader: `varying vec3 n; varying vec3 e; varying vec3 w; varying vec3 o;
      void main(){ o = normal; vec4 q = modelViewMatrix * vec4(position, 1.0); n = normalMatrix * normal; e = -q.xyz; w = position; gl_Position = projectionMatrix * q; }`,
    fragmentShader: `varying vec3 n; varying vec3 e; varying vec3 w; varying vec3 o; uniform float there; uniform float lit;
      float grain(vec3 p){ p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
      void main(){
        if (there < 0.99 && grain(floor(w * 420.0)) > there) discard;
        vec3 N = normalize(n); float rim = pow(1.0 - abs(dot(N, normalize(e))), 3.2);
        vec3 c = vec3(0.0035 + rim * (0.012 + 0.05 * max(0.0, N.y)));
        if (lit > 0.0) { vec3 O = normalize(o); float day = 0.34 + 0.5 * max(0.0, dot(O, normalize(vec3(-0.25, 0.75, 0.6)))); c = mix(c, mix(vec3(day), vec3(0.012), smoothstep(-0.35, -0.6, O.y)), lit); }
        gl_FragColor = vec4(c, 1.0);
        #include <colorspace_fragment>
      }`,
  })
  const mat = skin({ value: 0 }), shoeMat = skin(white)
  const group = new THREE.Group()
  const add = (rows: number, m = mat) => { const s = new Skin(rows, m); group.add(s.mesh); return s }
  const legs = [1, -1].map((side) => ({ side, skin: add(46), shoe: add(26, shoeMat) }))
  // the cleat stays on the pedal; the shoe is what moves over it
  const cleats = [1, -1].map(() => { const m = new THREE.Mesh(new RoundedBoxGeometry(0.066, 0.011, 0.058, 3, 0.004), new THREE.MeshStandardMaterial({ color: 0xff6204, roughness: 0.45 })); group.add(m); return m })
  const arms = [1, -1].map((side) => ({ side, skin: add(46) }))
  const trunk = add(40), head = add(HEAD.length)
  const at = (p: { x: number; y: number }, z = 0) => V(origin.x + p.x / 1000, origin.y + p.y / 1000, z)
  const Z = V(0, 0, 1)

  /** where each joint stands sideways, in metres for a rider of 1.75 m */
  const wide = () => { const k = b().height / 1750; return { hip: 0.088 * k, knee: 0.078 * k, foot: 0.112, shoulder: 0.155 * k, elbow: Math.max(handZ, 0.19 * k) + 0.02 } }

  /** One limb of two bones and what follows them. `front`: +1 when the first joint bends forwards. */
  function limb(s: Skin, p: V3[], tables: number[][][], round: number[], tail?: (t: number) => [number, number, number]) {
    const w = way(p, round), bones = [p[0].distanceTo(p[1]), p[1].distanceTo(p[2])]
    const [t0, t1] = tables, lead = -t0[0][0] * bones[0]
    const first = p[1].clone().sub(p[0]).normalize()
    const steps: { c: V3; r: [number, number, number] }[] = []
    const put = (c: V3, r: [number, number, number]) => steps.push({ c, r })
    const rowsA = 18, rowsK = 8, rowsB = tail ? 12 : s.rows - rowsA - rowsK
    const read3 = (t: number[][], x: number, L: number): [number, number, number] => [Math.max(0, read(t, x, 1)) * L, Math.max(0, read(t, x, 2)) * L, Math.max(0, read(t, x, 3)) * L]
    // before the first joint: the round end inside the body
    for (let i = 0; i < 6; i++) { const x = mix(-lead, 0, (i / 6) ** 1.6); put(p[0].clone().addScaledVector(first, x), read3(t0, x / bones[0], bones[0])) }
    const endA = w.len[0] / bones[0], startB = 1 - w.len[2] / bones[1]
    for (let i = 0; i < rowsA - 6; i++) { const t = i / (rowsA - 6); put(w.at(0, t), read3(t0, t * endA, bones[0])) }
    for (let i = 0; i < rowsK; i++) {
      const t = i / rowsK, a = read3(t0, mix(endA, 1, Math.min(1, t * 2)), bones[0]), c = read3(t1, mix(0, startB, Math.max(0, t * 2 - 1)), bones[1])
      put(w.at(1, t), [0, 1, 2].map((k) => mix(a[k], c[k], t)) as [number, number, number])
    }
    const stop = tail ? 1 : t1[t1.length - 1][0]
    for (let i = 0; i < rowsB; i++) {
      const x = mix(startB, stop, tail ? i / rowsB : i / (rowsB - 1))
      put(x <= 1 ? w.at(2, (x - startB) / (1 - startB)) : p[2].clone().addScaledVector(p[2].clone().sub(p[1]), x - 1), read3(t1, Math.min(x, t1[t1.length - 1][0]), bones[1]))
    }
    if (tail) {
      const n = s.rows - steps.length
      for (let i = 0; i < n; i++) { const t = i / (n - 1), k = t < 0.4 ? 3 : 4; put(k === 3 ? w.at(3, t / 0.4) : w.at(4, (t - 0.4) / 0.6), tail(t)) }
    }
    steps.forEach(({ c, r }, i) => {
      const a = steps[Math.max(0, i - 1)].c, e = steps[Math.min(steps.length - 1, i + 1)].c
      const dir = e.clone().sub(a)
      if (dir.lengthSq() < 1e-12) dir.copy(first)
      dir.normalize()
      const side = Z.clone().addScaledVector(dir, -dir.z).normalize(), front = side.clone().cross(dir).negate()
      s.ring(i, c, front, side, r[0], r[1], r[2])
    })
    s.done()
  }

  function set(j: Joints) {
    const B = b(), w = wide(), h = B.height / 1000
    const a = (j.torso * Math.PI) / 180, along = V(Math.cos(a), Math.sin(a)), up = V(-Math.sin(a), Math.cos(a)), L = B.trunk / 1000, hip = at(j.hip)
    const wideAt = Math.min(1.12, Math.max(0.9, (B.height / 1750) * (0.51 / L)))
    for (let i = 0; i < trunk.rows; i++) {
      const u = i / (trunk.rows - 1), x = mix(-0.32, 1.18, u - Math.sin(u * Math.PI * 2) * 0.045)
      trunk.ring(i, hip.clone().addScaledVector(along, x * L), up, Z, Math.max(0, read(TRUNK, x, 1)) * L, Math.max(0, read(TRUNK, x, 2)) * L, Math.max(0, read(TRUNK, x, 3)) * L * wideAt)
    }
    trunk.done()

    // the head keeps looking down the road: it follows only part of the back's lean
    const turn = ((j.torso - PHOTO_TORSO) * 0.38 * Math.PI) / 180, k = h / PHOTO_HEIGHT, neck = at(j.shoulder)
    const ex = V(Math.cos(turn), Math.sin(turn)), ey = V(-Math.sin(turn), Math.cos(turn))
    HEAD.forEach(([y, x0, x1, half], i) => {
      const c = neck.clone().addScaledVector(ex, ((x0 + x1) / 2 - NECK[0]) * k).addScaledVector(ey, (NECK[1] - y) * k), r = ((x1 - x0) / 2) * k
      head.ring(i, c, ex, Z, r, r, half * k)
    })
    head.done()

    legs.forEach(({ side, skin, shoe }, i) => {
      const q = j.legs[i], ankle = at(q.ankle, side * w.foot)
      limb(skin, [at(j.hip, side * w.hip), at(q.knee, side * w.knee), ankle], [THIGH, SHIN], [0.075 * h])
      // the shoe: the ball of the foot over the pedal, or as far ahead of its axle as the cleat puts it
      const len = 0.158 * h, p = (-q.pitch * Math.PI) / 180, fx = V(Math.cos(p), Math.sin(p)), fy = V(-Math.sin(p), Math.cos(p))
      const heel = at(q.pedal, side * w.foot).addScaledVector(fx, -0.7 * len + q.ball / 1000).addScaledVector(fy, 0.012 + 0.006 * white.value)
      cleats[i].position.copy(at(q.pedal, side * w.foot)).addScaledVector(fy, 0.0125)
      cleats[i].rotation.z = p
      for (let r = 0; r < shoe.rows; r++) {
        const u = r / (shoe.rows - 1), x = (1 - Math.cos(u * Math.PI)) / 2, top = mix(read(SHOE, x, 1), read(SHOE_NEAR, x, 1), white.value) * len, low = mix(read(SHOE, x, 2), read(SHOE_NEAR, x, 2), white.value) * len
        shoe.ring(r, heel.clone().addScaledVector(fx, x * len).addScaledVector(fy, (top + low) / 2), fy, Z, (top - low) / 2, (top - low) / 2, Math.max(0, read(SHOE, x, 3)) * len)
      }
      shoe.done()
    })

    arms.forEach(({ side, skin }) => {
      const S = at(j.shoulder, side * w.shoulder), E = at(j.elbow, side * w.elbow), H = at(j.hand, side * handZ)
      // the forearm ends at the wrist; the hand lies on the hood and closes round it
      const wrist = H.clone().lerp(E, 0.16), knuckle = wrist.clone().add(V(0.052 * h * 0.95, -0.006 * h, 0)), end = wrist.clone().add(V(0.068 * h * 0.95, -0.03 * h, 0))
      limb(skin, [S, E, wrist, knuckle, end], [UPPER, FORE], [0.05 * h, 0.014 * h, 0.012 * h], (t) => {
        const s = Math.sqrt(Math.max(0, 1 - Math.max(0, (t - 0.62) / 0.38) ** 2))
        return [mix(0.0135, 0.0155, Math.min(1, t * 2.5)) * h * s, mix(0.0135, 0.021, Math.min(1, t * 2.5)) * h * s, mix(0.0165, 0.025, Math.min(1, t * 2.5)) * h * s]
      })
    })
  }

  return {
    group, set,
    joints(j, side = 1) {
      const w = wide()
      return { arm: [at(j.hip, side * w.hip), at(j.shoulder, side * w.shoulder), at(j.elbow, side * w.elbow), at(j.hand, side * handZ)], leg: [at(j.hip, side * w.hip), at(j.legs[side > 0 ? 0 : 1].knee, side * w.knee), at(j.legs[side > 0 ? 0 : 1].ankle, side * w.foot)] }
    },
    fade(o) {
      group.visible = o > 0.01
      there.value = o
    },
    feet(w, cleat) {
      white.value = w
      for (const c of cleats) c.visible = cleat && w > 0.5
    },
  }
}
