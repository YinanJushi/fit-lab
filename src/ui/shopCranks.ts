// The model's cranks and pedals are part of one mesh with the frame. This finds them again, piece by piece,
// so they can turn. Works on the triangles alone; positions in metres.
interface Cut { rest: Uint32Array; crank: Uint32Array; right: Uint32Array; left: Uint32Array }

/** null when this mesh holds none of them */
export function splitCranks(pos: Float32Array, idx: ArrayLike<number>, bb: { x: number; y: number }): Cut | null {
  const n = pos.length / 3, up = new Uint32Array(n).map((_, i) => i)
  const top = (i: number) => { while (up[i] !== i) { up[i] = up[up[i]]; i = up[i] } return i }
  // points that lie on one spot belong together, whichever face they are on
  const spots = new Map<number, number>()
  for (let i = 0; i < n; i++) {
    const x = pos[i * 3] - bb.x, y = pos[i * 3 + 1] - bb.y
    if (Math.abs(x) > 0.27 || Math.abs(y) > 0.12) continue
    const k = Math.round((x + 0.3) * 5e4) + Math.round((y + 0.15) * 5e4) * 4e4 + Math.round((pos[i * 3 + 2] + 0.2) * 5e4) * 1.6e9
    const a = spots.get(k)
    if (a === undefined) spots.set(k, i)
    else up[top(i)] = top(a)
  }
  for (let i = 0; i < idx.length; i += 3) { const a = top(idx[i]); up[top(idx[i + 1])] = a; up[top(idx[i + 2])] = top(a) }
  const box = new Map<number, number[]>()
  for (let i = 0; i < n; i++) {
    const r = top(i), b = box.get(r) ?? [9, -9, 9, -9, 9, -9]
    for (let c = 0; c < 3; c++) { const v = pos[i * 3 + c]; b[c * 2] = Math.min(b[c * 2], v); b[c * 2 + 1] = Math.max(b[c * 2 + 1], v) }
    box.set(r, b)
  }
  const kind = new Map<number, number>()
  for (const [r, [x0, x1, y0, y1, z0, z1]] of box) {
    const cx = (x0 + x1) / 2 - bb.x, z = Math.abs((z0 + z1) / 2)
    if (x0 < bb.x - 0.235 || x1 > bb.x + 0.235 || y0 < bb.y - 0.085 || y1 > bb.y + 0.085 || z < 0.047 || (z0 < 0 && z1 > 0)) continue
    kind.set(r, Math.abs(cx) > 0.15 && z > 0.066 ? (cx > 0 ? 2 : 3) : 1)
  }
  if (!kind.size) return null
  const out: number[][] = [[], [], [], []]
  for (let i = 0; i < idx.length; i += 3) out[kind.get(top(idx[i])) ?? 0].push(idx[i], idx[i + 1], idx[i + 2])
  const [rest, crank, right, left] = out.map((l) => Uint32Array.from(l))
  return { rest, crank, right, left }
}
