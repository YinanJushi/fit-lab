// The name on the down tube, drawn here by hand: one pen, no font. Each stroke is a line of points
// [x, y, pen width]; x-height is 100, the baseline is y = 0. Thin going up, thick coming down.
const STROKES = [
  // S, with a wide entry swash that runs back under itself
  [[118, 196, 5], [116, 222, 8], [92, 238, 9], [60, 228, 13], [42, 196, 21], [50, 160, 27], [76, 124, 29], [92, 84, 28], [82, 38, 23], [46, 6, 15], [2, 0, 9], [-34, 18, 8], [-36, 44, 11], [-14, 50, 8]],
  // t and its long bar
  [[108, 20, 6], [136, 74, 6], [160, 132, 6], [172, 170, 7]],
  [[176, 192, 17], [166, 140, 22], [152, 78, 22], [146, 32, 20], [158, 4, 13], [184, 12, 7], [206, 36, 5]],
  [[116, 128, 8], [160, 136, 11], [214, 140, 9], [262, 152, 4]],
  // e
  [[206, 36, 5], [238, 56, 6], [260, 82, 8], [250, 102, 10], [228, 92, 15], [216, 56, 21], [226, 16, 18], [254, 0, 11], [286, 18, 6], [306, 54, 5]],
  // v
  [[306, 54, 5], [320, 90, 7], [334, 98, 13], [340, 66, 21], [346, 24, 20], [356, 3, 11], [380, 30, 6], [402, 76, 7], [398, 102, 9], [390, 86, 7], [412, 74, 5], [430, 78, 5]],
  // e
  [[420, 74, 5], [446, 68, 6], [472, 86, 8], [462, 103, 10], [440, 92, 15], [428, 56, 21], [438, 16, 18], [466, 0, 11], [496, 20, 6], [518, 62, 5]],
  // n, and the tail that sweeps back under the word
  [[518, 62, 5], [532, 94, 8], [544, 96, 14], [540, 62, 21], [530, 22, 21], [524, 0, 16]],
  [[527, 14, 8], [548, 62, 6], [578, 96, 9], [600, 92, 17], [602, 58, 21], [596, 22, 20], [614, 0, 13], [652, 10, 10], [706, 38, 10], [768, 64, 8], [820, 72, 3]],
]
const SLANT = 0.34, WIDE = 1.22
/** low capitals: the whole name has to sit on a 48 mm tube */
const low = (y) => (y > 100 ? 100 + (y - 100) * 0.42 : y)

/** Quads along every stroke with round ends: [[x, y], …] three by three, x from 0 to `length`, y from 0 up */
export function steven(length) {
  const tri = []
  for (const raw of STROKES) {
    const s = raw.map(([x, y, w]) => [x * WIDE, low(y), w * 1.3])
    const P = [], n = 14, at = (i) => s[Math.min(s.length - 1, Math.max(0, i))]
    for (let i = 0; i < s.length - 1; i++) for (let k = 0; k < n + (i === s.length - 2 ? 1 : 0); k++) {
      const [a, b, c, d] = [at(i - 1), at(i), at(i + 1), at(i + 2)], t = k / n
      // centripetal spacing, so tight turns stay round
      const g = (p, q) => Math.max(Math.hypot(q[0] - p[0], q[1] - p[1]), 1e-3) ** 0.5
      const t1 = g(a, b), t2 = t1 + g(b, c), t3 = t2 + g(c, d), u = t1 + (t2 - t1) * t
      const L = (p, q, x, y) => p.map((v, j) => (v * (y - u) + q[j] * (u - x)) / (y - x))
      const A1 = a === b ? b : L(a, b, 0, t1), A2 = L(b, c, t1, t2), A3 = c === d ? c : L(c, d, t2, t3)
      P.push(L(L(A1, A2, 0, t2), L(A2, A3, t1, t3), t1, t2))
    }
    const Q = P.map(([x, y, w]) => [x + y * SLANT, y, w / 2])
    const E = Q.map((p, i) => { const a = Q[Math.max(0, i - 1)], b = Q[Math.min(Q.length - 1, i + 1)], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, nx = -(b[1] - a[1]) / l, ny = (b[0] - a[0]) / l; return [[p[0] + nx * p[2], p[1] + ny * p[2]], [p[0] - nx * p[2], p[1] - ny * p[2]]] })
    // four strips across, so a wide stroke can bend round the tube
    const cut = (i, k) => [0, 1].map((a) => E[i][0][a] + (E[i][1][a] - E[i][0][a]) * (k / 4))
    for (let i = 0; i < E.length - 1; i++) for (let k = 0; k < 4; k++) tri.push(cut(i, k), cut(i, k + 1), cut(i + 1, k), cut(i, k + 1), cut(i + 1, k + 1), cut(i + 1, k))
    for (const [x, y, r] of [Q[0], Q[Q.length - 1]]) for (let k = 0; k < 12; k++) { const f = (j) => [x + r * Math.cos((j * Math.PI) / 6), y + r * Math.sin((j * Math.PI) / 6)]; tri.push([x, y], f(k), f(k + 1)) }
  }
  const X = tri.map((p) => p[0]), Y = tri.map((p) => p[1]), x0 = Math.min(...X), y0 = Math.min(...Y), k = length / (Math.max(...X) - x0)
  return { tri: tri.map(([x, y]) => [(x - x0) * k, (y - y0) * k]), height: (Math.max(...Y) - y0) * k }
}
