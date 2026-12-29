/* The shop's own shapes, worked out by formula. No 3D library in here, so it can run beside the page (maker.worker.js). */
const S = Math.sin, C = Math.cos, PI = Math.PI
function normalsOf(P, I) {
  const N = new Float32Array(P.length)
  for (let t = 0; t < I.length; t += 3) {
    const a = I[t] * 3, b = I[t + 1] * 3, c = I[t + 2] * 3, ux = P[b] - P[a], uy = P[b + 1] - P[a + 1], uz = P[b + 2] - P[a + 2], vx = P[c] - P[a], vy = P[c + 1] - P[a + 1], vz = P[c + 2] - P[a + 2]
    const x = uy * vz - uz * vy, y = uz * vx - ux * vz, z = ux * vy - uy * vx; for (const v of [a, b, c]) { N[v] += x; N[v + 1] += y; N[v + 2] += z }
  }
  return N
}
/* the first and last point of every ring sit on the same spot: give them one normal, then make all of them length 1 */
function finish(N, rows, seg) {
  for (let j = 0; j < rows; j++) { const a = j * (seg + 1) * 3, b = a + seg * 3; for (let k = 0; k < 3; k++) N[a + k] = N[b + k] = N[a + k] + N[b + k] }
  for (let i = 0; i < N.length; i += 3) { const l = Math.hypot(N[i], N[i + 1], N[i + 2]) || 1; N[i] /= l; N[i + 1] /= l; N[i + 2] /= l }
  return N
}
function rings(rows, seg) { const I = new Uint32Array((rows - 1) * seg * 6); let n = 0; for (let j = 0; j < rows - 1; j++) for (let i = 0; i < seg; i++) { const a = j * (seg + 1) + i, b = a + seg + 1; I[n++] = a; I[n++] = b; I[n++] = a + 1; I[n++] = b; I[n++] = b + 1; I[n++] = a + 1 } return I }

/* closed shells with a real wall thickness. profile(t, a) gives the radius: outer wall up, lip, inner wall down, floor */
export function shell(profile, { h = 2, wall = .06, seg = 220, rows = 120, floor = .07 } = {}) {
  const P = []; let n = 0
  const add = (y, f) => { for (let i = 0; i <= seg; i++) { const a = i / seg * PI * 2, r = Math.max(f(a), 0); P.push(C(a) * r, y, S(a) * r) } n++ }
  add(0, () => 0); add(0, a => profile(0, a) * .985)
  for (let j = 0; j <= rows; j++) { const t = j / rows; add(t * h, a => profile(t, a)) }
  for (let j = rows; j >= 0; j--) { const t = Math.max(j / rows, floor / h); add(t * h, a => profile(t, a) - wall); if (t === floor / h) break }
  add(floor, () => 0)
  const position = new Float32Array(P), index = rings(n, seg); return { position, normal: finish(normalsOf(position, index), n, seg), index }
}
export const forms = {
  twist: () => shell((t, a) => (.46 + .2 * S(t * PI * 1.05 + .25) - .1 * t) * (1 + .13 * C(5 * (a + t * 2.3))), { h: 2.1, rows: 160 }),
  pleat: () => shell((t, a) => (.34 + .52 * Math.pow(S(PI * (t * .86 + .07)), .7)) * (1 + .055 * Math.abs(S(16 * a + S(t * PI * 2) * 1.2))), { h: 1.7, rows: 130, seg: 380, wall: .03 }),
  wave: () => shell((t, a) => (.62 + .16 * t) * (1 + .045 * S(9 * a) * S(t * PI * 5)) + .02 * S(t * PI * 10), { h: 1.15, rows: 110, wall: .07 }),
  facet: () => shell((t, a) => { const k = 7, tw = a + t * .9, s = PI * 2 / k, m = ((tw % s) + s) % s - s / 2; return (.36 + .34 * S(t * PI * .8 + .35)) * C(s / 2) / C(m) }, { h: 1.6, rows: 90, seg: 280 }),
  bloom: () => shell((t, a) => .3 + .75 * Math.pow(t, 1.7) * (1 + .16 * C(8 * a + t * 1.2)) + .12 * (1 - t), { h: 1.0, rows: 90, wall: .045 }),
  /* a round lamp: big old craters first, then smaller ones on top */
  moon: () => {
    const X = 260, Y = 180, many = 190, cr = new Float64Array(many * 5), P = new Float32Array((X + 1) * (Y + 1) * 3); let s = 7; const R = () => (s = (s * 16807) % 2147483647) / 2147483647
    for (let i = 0; i < many * 5; i += 5) { const z = R() * 2 - 1, a = R() * PI * 2, q = Math.sqrt(1 - z * z), r = .028 + .17 * Math.pow(R(), 5) + .03 * R(); cr[i] = q * C(a); cr[i + 1] = z; cr[i + 2] = q * S(a); cr[i + 3] = r; cr[i + 4] = C(r * 1.5) }
    let n = 0
    for (let j = 0; j <= Y; j++) for (let i = 0; i <= X; i++) {
      const v = j / Y * PI, u = i / X * PI * 2, x = -C(u) * S(v), y = C(v), z = S(u) * S(v); let h = .012 * (S(x * 5 + S(y * 4) * 2) * C(z * 4 + y * 3)) + .003 * S(x * 23 + S(z * 17)) * S(y * 21 + S(x * 13))
      // most craters are far from any one point: skip those before the slow maths
      for (let k = 0; k < many * 5; k += 5) { const near = x * cr[k] + y * cr[k + 1] + z * cr[k + 2]; if (near <= cr[k + 4]) continue; const r = cr[k + 3], d = Math.acos(near > 1 ? 1 : near) / r; if (d < 1.5) h += r * .12 * (d < 1 ? d * d * d * 1.4 - 1 : .4 * (1 - (d - 1) / .5) ** 2) }
      P[n++] = x * (1 + h); P[n++] = y * (1 + h) + 1; P[n++] = z * (1 + h)
    }
    const index = rings(Y + 1, X); return { position: P, normal: finish(normalsOf(P, index), Y + 1, X), index, round: 1 }
  },
}
