/* Two things the stage needs to know about a shape, worked out once from its triangles:
   - contact: a small picture of how dark the bed gets under it, for a soft shadow that costs nothing while it turns
   - path: how far the outline is from the middle at every height and angle, so the nozzle follows the real shape
   No 3D library in here. It runs beside the page (maker.worker.js), or in the page for a file somebody just opened. */
const N = 128, ROWS = 44, TURN = 72
function blur(a, r) { // three box blurs look like a soft round one
  const b = new Float32Array(a.length), w = 2 * r + 1
  for (let k = 0; k < 3; k++) for (const [step, line] of [[1, N], [N, 1]]) {
    for (let j = 0; j < N; j++) { let s = 0; const at = i => i < 0 || i >= N ? 0 : a[j * line + i * step]; for (let i = -r; i <= r; i++) s += at(i); for (let i = 0; i < N; i++) { b[j * line + i * step] = s / w; s += at(i + r + 1) - at(i - r) } }
    a.set(b)
  }
  return a
}
export function footing({ position: P, index: I }) {
  let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9, y0 = 1e9, y1 = -1e9
  for (let i = 0; i < P.length; i += 3) { const x = P[i], y = P[i + 1], z = P[i + 2]; if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; if (z < z0) z0 = z; if (z > z1) z1 = z }
  const wide = Math.max(x1 - x0, z1 - z0), unit = Math.max(y1 - y0, wide * .8) / 2.2 || 1, half = wide / 2 * 1.12 + unit * .62, cx = (x0 + x1) / 2, cz = (z0 + z1) / 2, k = N / (2 * half)

  /* the lowest surface above every spot of the bed */
  const low = new Float32Array(N * N).fill(1e9), gx = i => (P[i * 3] - cx + half) * k, gz = i => (P[i * 3 + 2] - cz + half) * k, put = (x, z, y) => { const c = (z | 0) * N + (x | 0); if (y < low[c]) low[c] = y }, n = I ? I.length : P.length / 3
  for (let t = 0; t + 2 < n; t += 3) {
    const a = I ? I[t] : t, b = I ? I[t + 1] : t + 1, c = I ? I[t + 2] : t + 2, ax = gx(a), az = gz(a), bx = gx(b), bz = gz(b), qx = gx(c), qz = gz(c), ay = P[a * 3 + 1] - y0, by = P[b * 3 + 1] - y0, cy = P[c * 3 + 1] - y0
    put(ax, az, ay); put((ax + bx + qx) / 3, (az + bz + qz) / 3, (ay + by + cy) / 3)
    const l = Math.min(ax, bx, qx), r = Math.max(ax, bx, qx), u = Math.min(az, bz, qz), d = Math.max(az, bz, qz), area = (bx - ax) * (qz - az) - (qx - ax) * (bz - az); if ((r - l < 1 && d - u < 1) || Math.abs(area) < 1e-6) continue
    for (let z = Math.max(0, Math.floor(u)); z <= Math.min(N - 1, d); z++) for (let x = Math.max(0, Math.floor(l)); x <= Math.min(N - 1, r); x++) {
      const px = x + .5, pz = z + .5, v = ((px - ax) * (qz - az) - (qx - ax) * (pz - az)) / area, w = ((bx - ax) * (pz - az) - (px - ax) * (bz - az)) / area
      if (v >= 0 && w >= 0 && v + w <= 1) put(px, pz, ay + (by - ay) * v + (cy - ay) * w)
    }
  }
  const near = new Float32Array(N * N), far = new Float32Array(N * N), cell = 1 / k / unit
  for (let i = 0; i < low.length; i++) if (low[i] < 1e8) { const y = low[i] / unit; near[i] = Math.exp(-y / .1); far[i] = Math.exp(-y / 1.1) }
  blur(near, Math.max(1, Math.round(.045 / cell))); blur(far, Math.max(1, Math.round(.17 / cell)))
  const contact = new Uint8Array(N * N); for (let i = 0; i < contact.length; i++) { const x = (i % N + .5) / N * 2 - 1, z = ((i / N | 0) + .5) / N * 2 - 1, edge = Math.min(1, (1 - Math.max(Math.abs(x), Math.abs(z))) * 8); contact[i] = 255 * edge * (1 - (1 - .72 * near[i]) * (1 - .5 * far[i])) }

  /* the outline, seen from the middle */
  const path = new Float32Array(ROWS * TURN), tall = y1 - y0 || 1
  for (let i = 0; i < P.length; i += 3) { const x = P[i] - cx, z = P[i + 2] - cz, r = Math.hypot(x, z), c = Math.min(ROWS - 1, (P[i + 1] - y0) / tall * ROWS | 0) * TURN + ((Math.atan2(z, x) / (Math.PI * 2) + 1) * TURN | 0) % TURN; if (r > path[c]) path[c] = r }
  for (let j = 0; j < ROWS; j++) {
    const o = j * TURN, has = []; for (let i = 0; i < TURN; i++) if (path[o + i]) has.push(i)
    if (!has.length) { if (j) path.copyWithin(o, o - TURN, o); else path.fill(wide * .3, 0, TURN); continue }
    for (let h = 0; h < has.length; h++) { const a = has[h], b = has[(h + 1) % has.length], gap = ((b - a + TURN) % TURN) || TURN; for (let g = 1; g < gap; g++) path[o + (a + g) % TURN] = path[o + a] + (path[o + b] - path[o + a]) * g / gap }
  }
  return { contact, path, cx, cz, half, foot: y0, tall }
}
/* how far out the nozzle stands at a height (0 to 1) and an angle */
export function outline(f, h, a) {
  const y = Math.min(ROWS - 1.001, Math.max(0, h * ROWS - .5)), x = ((a / (Math.PI * 2) % 1) + 1) % 1 * TURN, j = y | 0, i = x | 0, u = y - j, v = x - i, at = (r, c) => f.path[r * TURN + c % TURN]
  return (at(j, i) * (1 - v) + at(j, i + 1) * v) * (1 - u) + (at(j + 1, i) * (1 - v) + at(j + 1, i + 1) * v) * u
}
export const CONTACT = N
