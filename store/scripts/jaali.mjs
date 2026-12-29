/* Sculpts Jaali, the lattice orb, from its formula and packs it for the shop. The first version was too coarse and its rims looked torn.
   node scripts/jaali.mjs [folder, public/models] */
import * as THREE from 'three'
import { writeFileSync } from 'node:fs'
import { pack, unpack } from '../lib/three/pack.js'
const to = process.argv[2] ?? 'public/models', { sin, cos, abs, max, min, hypot } = Math, W = 6.4, FOOT = .035
const smax = (a, b, k) => { const h = max(k - abs(a - b), 0) / k; return max(a, b) + h * h * k * .25 }
/* a wall that follows a gyroid, cut round by a ball, with soft rims and a small flat foot */
const f = (x, y, z) => {
  const v = y - 1, g = (sin(x * W) * cos(v * W) + sin(v * W) * cos(z * W) + sin(z * W) * cos(x * W)) / W / 1.25
  return smax(smax(abs(g) - .05, hypot(x, v, z) - 1, .085), FOOT - y, .03)
}
/* the surface of a formula, as squares: one point in every cell the surface passes through */
function surface(res) {
  const lo = [-1.06, -.04, -1.06], s = 2.12 / res, n = res + 1, F = new Float32Array(n ** 3), id = (x, y, z) => x + n * (y + n * z), at = new Int32Array(n ** 3).fill(-1), P = [], I = []
  for (let z = 0; z < n; z++) for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) F[id(x, y, z)] = f(lo[0] + x * s, lo[1] + y * s, lo[2] + z * s)
  for (let z = 0; z < n - 1; z++) for (let y = 0; y < n - 1; y++) for (let x = 0; x < n - 1; x++) {
    let c = 0; const a = [0, 0, 0]
    for (let e = 0; e < 12; e++) { const k = e >> 2, A = [0, 0, 0], B = [0, 0, 0]; A[(k + 1) % 3] = B[(k + 1) % 3] = e & 1; A[(k + 2) % 3] = B[(k + 2) % 3] = (e >> 1) & 1; B[k] = 1; const p = F[id(x + A[0], y + A[1], z + A[2])], q = F[id(x + B[0], y + B[1], z + B[2])]; if (p < 0 === q < 0) continue; const t = p / (p - q); for (let i = 0; i < 3; i++) a[i] += A[i] + (B[i] - A[i]) * t; c++ }
    if (c) { at[id(x, y, z)] = P.length / 3; P.push(lo[0] + (x + a[0] / c) * s, lo[1] + (y + a[1] / c) * s - FOOT, lo[2] + (z + a[2] / c) * s) }
  }
  const step = [[1, 0, 0], [0, 1, 0], [0, 0, 1]]
  for (let z = 1; z < n - 1; z++) for (let y = 1; y < n - 1; y++) for (let x = 1; x < n - 1; x++) for (let k = 0; k < 3; k++) {
    const inside = F[id(x, y, z)] < 0, d = step[k]; if (inside === F[id(x + d[0], y + d[1], z + d[2])] < 0) continue
    const u = step[(k + 1) % 3], v = step[(k + 2) % 3], w = (i, j) => at[id(x - i * u[0] - j * v[0], y - i * u[1] - j * v[1], z - i * u[2] - j * v[2])], q = [w(0, 0), w(1, 0), w(1, 1), w(0, 1)]; if (!inside) q.reverse(); I.push(q[0], q[1], q[2], q[0], q[2], q[3])
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setIndex(I); return g
}
const g = surface(190)
for (const [name, most] of [['gyroid', 72000], ['gyroid-lite', 21000]]) { const out = await pack(g, most); writeFileSync(`${to}/${name}.bin`, out); const b = await unpack(out.buffer.slice(0)); b.computeBoundingBox(); console.log(name, (out.length >> 10) + ' KB', b.index.count / 3 + ' triangles, from ' + g.index.count / 3, 'stands at', b.boundingBox.min.y.toFixed(3), 'top', b.boundingBox.max.y.toFixed(3)) }
