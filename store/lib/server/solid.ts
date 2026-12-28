/* A 3D model on the server: read it, check it, draw it from all sides, turn it into a print file.
   Customers get the drawings and never the model, so this may only be used on the server. No graphics card and no library needed. */
import { deflateSync } from 'node:zlib'
import { AROUND, FRAME, SIDES } from '../solid'

/* at: x, y, z per point, y is up, standing on 0, longest side 100 mm. of: three points per triangle */
export type Solid = { at: Float32Array; of: Uint32Array; box: number[]; vol: number; area: number; tris: number; parts: number; holes: number }
type Gltf = { extensionsRequired?: string[]; nodes?: { mesh?: number; matrix?: number[]; rotation?: number[]; scale?: number[] }[]; meshes?: { primitives: { attributes: Record<string, number>; indices?: number; mode?: number }[] }[]; accessors?: { bufferView?: number; byteOffset?: number; componentType: number; count: number; type: string; sparse?: unknown }[]; bufferViews?: { byteOffset?: number; byteLength: number; byteStride?: number }[] }
const same = (v: number[] | undefined, to: number[]) => !v || (v.length === to.length && v.every((x, i) => Math.abs(x - to[i]) < 1e-6))
const no = (why: string): never => { throw Error('model: ' + why) }

/* The file comes from outside, so nothing in it is believed: every length is checked before it is used */
export function readGlb(b: Uint8Array): Solid {
  const v = new DataView(b.buffer, b.byteOffset, b.byteLength); if (b.length < 28 || v.getUint32(0, true) !== 0x46546c67 || v.getUint32(4, true) !== 2) no('not a GLB file')
  const head = v.getUint32(12, true); if (v.getUint32(16, true) !== 0x4e4f534a || head > 2e6 || 28 + head > b.length) no('its list is broken')
  const j = JSON.parse(new TextDecoder().decode(b.subarray(20, 20 + head))) as Gltf, start = 28 + head, size = Math.min(v.getUint32(20 + head, true), b.length - start); if (v.getUint32(24 + head, true) !== 0x004e4942) no('it has no shape in it')
  if (j.extensionsRequired?.length) no('it is packed in a way we do not read')
  if (j.nodes?.some(n => n.mesh !== undefined && !(same(n.matrix, [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]) && same(n.rotation, [0, 0, 0, 1]) && same(n.scale, [1, 1, 1])))) no('it is turned in a way we do not read')
  const list = (n: number | undefined, wide: number, types: number[]) => {
    const a = j.accessors?.[n ?? -1], w = j.bufferViews?.[a?.bufferView ?? -1]; if (!a || !w || a.sparse || !types.includes(a.componentType) || a.type !== (wide === 3 ? 'VEC3' : 'SCALAR')) return no('a list is missing')
    const one = a.componentType === 5123 ? 2 : a.componentType === 5121 ? 1 : 4, step = w.byteStride ?? one * wide, from = (w.byteOffset ?? 0) + (a.byteOffset ?? 0)
    if (!Number.isInteger(a.count) || a.count < 3 || a.count > 6e6 || !Number.isInteger(from) || from < 0 || step < one * wide || from + step * (a.count - 1) + one * wide > size) no('a list is too long')
    return { count: a.count, get: (i: number, k: number) => { const p = start + from + i * step + k * one; return a.componentType === 5126 ? v.getFloat32(p, true) : one === 4 ? v.getUint32(p, true) : one === 2 ? v.getUint16(p, true) : v.getUint8(p) } }
  }
  const pts: number[] = [], of: number[] = []
  for (const m of j.meshes ?? []) for (const p of m.primitives) {
    if ((p.mode ?? 4) !== 4) continue
    const a = list(p.attributes.POSITION, 3, [5126]), ix = p.indices === undefined ? null : list(p.indices, 1, [5121, 5123, 5125]), first = pts.length / 3, n = ix?.count ?? a.count
    if (n % 3 || of.length + n > 3.6e6 || first + a.count > 3e6) no('it is too heavy')
    for (let i = 0; i < a.count; i++) for (let k = 0; k < 3; k++) { const x = a.get(i, k); if (!Number.isFinite(x) || Math.abs(x) > 1e6) no('a point is nowhere'); pts.push(x) }
    for (let i = 0; i < n; i++) { const x = ix ? ix.get(i, 0) : i; if (x >= a.count) no('a triangle has no corner'); of.push(first + x) }
  }
  if (of.length < 12) no('it is empty')
  return check(pts, of)
}

/* leaves out what the AI made by mistake: crumbs that float in the air, and flat flakes on the ground, which were the shadow in the photo. A real second piece stays */
function tidy(at: number[], of: number[]): [number[], number[]] {
  const up = new Uint32Array(at.length / 3).map((_, i) => i), root = (i: number) => { while (up[i] !== i) i = up[i] = up[up[i]]; return i }, all = new Map<number, { area: number; low: number; high: number }>()
  for (let t = 0; t < of.length; t += 3) { up[root(of[t + 1])] = root(of[t]); up[root(of[t + 2])] = root(of[t]) }
  for (let t = 0; t < of.length; t += 3) {
    const [a, b, c] = [of[t] * 3, of[t + 1] * 3, of[t + 2] * 3], ux = at[b] - at[a], uy = at[b + 1] - at[a + 1], uz = at[b + 2] - at[a + 2], vx = at[c] - at[a], vy = at[c + 1] - at[a + 1], vz = at[c + 2] - at[a + 2], k = root(of[t]); let p = all.get(k); if (!p) all.set(k, p = { area: 0, low: Infinity, high: -Infinity })
    p.area += Math.hypot(uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx) / 2; p.low = Math.min(p.low, at[a + 1], at[b + 1], at[c + 1]); p.high = Math.max(p.high, at[a + 1], at[b + 1], at[c + 1])
  }
  if (all.size < 2) return [at, of]
  let main = { area: 0, low: 0, high: 0 }; for (const p of all.values()) if (p.area > main.area) main = p
  const tall = main.high - main.low, bad = (p: typeof main) => p !== main && (p.area < main.area * .01 || (p.area < main.area * .25 && p.high - p.low < tall * .025 && p.high < main.low + tall * .08)), to = new Map<number, number>(), pts: number[] = [], ix: number[] = []
  for (let t = 0; t < of.length; t += 3) { if (bad(all.get(root(of[t]))!)) continue; for (let k = 0; k < 3; k++) { const i = of[t + k]; let x = to.get(i); if (x === undefined) { x = pts.length / 3; to.set(i, x); pts.push(at[3 * i], at[3 * i + 1], at[3 * i + 2]) } ix.push(x) } }
  return [pts, ix]
}

/* joins points in the same place, stands it up at 100 mm, and finds out whether it can be printed */
function check(pts: number[], raw: number[]): Solid {
  const n = pts.length / 3, seen = new Map<string, number>(), to = new Uint32Array(n), keep: number[] = []
  for (let i = 0; i < n; i++) { const k = pts[3 * i] + ',' + pts[3 * i + 1] + ',' + pts[3 * i + 2]; let x = seen.get(k); if (x === undefined) { x = keep.length / 3; seen.set(k, x); keep.push(pts[3 * i], pts[3 * i + 1], pts[3 * i + 2]) } to[i] = x }
  const ix: number[] = []; for (let t = 0; t < raw.length; t += 3) { const a = to[raw[t]], b = to[raw[t + 1]], c = to[raw[t + 2]]; if (a !== b && b !== c && a !== c) ix.push(a, b, c) }
  if (ix.length < 12) no('it is empty')
  const [clean, left] = tidy(keep, ix), at = Float32Array.from(clean), of = Uint32Array.from(left), m = at.length / 3, lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity]
  for (const p of of) for (let k = 0; k < 3; k++) { const x = at[3 * p + k]; if (x < lo[k]) lo[k] = x; if (x > hi[k]) hi[k] = x }
  const most = Math.max(hi[0] - lo[0], hi[1] - lo[1], hi[2] - lo[2]); if (!(most > 1e-9)) no('it has no size')
  const s = 100 / most, mid = [(lo[0] + hi[0]) / 2, lo[1], (lo[2] + hi[2]) / 2]; for (let i = 0; i < at.length; i++) at[i] = (at[i] - mid[i % 3]) * s
  // every edge of something printable belongs to exactly two triangles
  const edges = new Float64Array(of.length), up = new Uint32Array(m).map((_, i) => i), root = (i: number) => { while (up[i] !== i) i = up[i] = up[up[i]]; return i }
  let vol = 0, area = 0
  for (let t = 0; t < of.length; t += 3) {
    const a = of[t], b = of[t + 1], c = of[t + 2]; [[a, b], [b, c], [c, a]].forEach(([p, q], k) => { edges[t + k] = Math.min(p, q) * m + Math.max(p, q) }); up[root(b)] = root(a); up[root(c)] = root(a)
    const ax = at[3 * a], ay = at[3 * a + 1], az = at[3 * a + 2], bx = at[3 * b], by = at[3 * b + 1], bz = at[3 * b + 2], cx = at[3 * c], cy = at[3 * c + 1], cz = at[3 * c + 2]
    vol += (ax * (by * cz - bz * cy) + ay * (bz * cx - bx * cz) + az * (bx * cy - by * cx)) / 6
    area += Math.hypot((by - ay) * (cz - az) - (bz - az) * (cy - ay), (bz - az) * (cx - ax) - (bx - ax) * (cz - az), (bx - ax) * (cy - ay) - (by - ay) * (cx - ax)) / 2
  }
  edges.sort(); let holes = 0; for (let i = 0; i < edges.length;) { let k = i; while (k < edges.length && edges[k] === edges[i]) k++; if (k - i !== 2) holes++; i = k }
  if (vol < 0) { for (let t = 0; t < of.length; t += 3) { const x = of[t]; of[t] = of[t + 1]; of[t + 1] = x } vol = -vol } // inside out
  const roots = new Set<number>(); for (const p of of) roots.add(root(p))
  return { at, of, box: lo.map((x, k) => (hi[k] - x) * s), vol: vol / 1000, area: area / 100, tris: of.length / 3, parts: roots.size, holes }
}

/* TWINIX 3D, in dots, so nothing has to be installed to write it */
const MARK = ['11111 10001 11111 10001 11111 10001 00000 11110 11110', '00100 10001 00100 11001 00100 01010 00000 00001 10001', '00100 10101 00100 10101 00100 00100 00000 01110 10001', '00100 11011 00100 10011 00100 01010 00000 00001 10001', '00100 10001 11111 10001 11111 10001 00000 11110 11110'].map(l => l.replaceAll(' ', '0'))

/* Draws it from all sides onto one sheet: light and see-through, two bytes a dot. The page adds the colour */
export function draw(s: Solid, sides = SIDES, size = FRAME): { data: Uint8Array; width: number; height: number } {
  const { at, of } = s, n = at.length / 3, R = size * 2, wide = Math.min(sides, AROUND), W = wide * size, H = Math.ceil(sides / wide) * size, data = new Uint8Array(W * H * 2), nor = new Float32Array(at.length)
  for (let t = 0; t < of.length; t += 3) {
    const a = of[t] * 3, b = of[t + 1] * 3, c = of[t + 2] * 3, ux = at[b] - at[a], uy = at[b + 1] - at[a + 1], uz = at[b + 2] - at[a + 2], vx = at[c] - at[a], vy = at[c + 1] - at[a + 1], vz = at[c + 2] - at[a + 2], x = uy * vz - uz * vy, y = uz * vx - ux * vz, z = ux * vy - uy * vx
    for (const p of [a, b, c]) { nor[p] += x; nor[p + 1] += y; nor[p + 2] += z }
  }
  let round = 0; for (let i = 0; i < n; i++) { const l = Math.hypot(nor[3 * i], nor[3 * i + 1], nor[3 * i + 2]) || 1; nor[3 * i] /= l; nor[3 * i + 1] /= l; nor[3 * i + 2] /= l; round = Math.max(round, Math.hypot(at[3 * i], at[3 * i + 2])) }
  const tilt = .24, ct = Math.cos(tilt), st = Math.sin(tilt), tall = s.box[1], far = 5 * Math.max(round, tall / 2), zoom = Math.min(R * .86 / (2 * round), R * .86 / (tall * ct + 2 * round * st)) * .92, flat = round * zoom / 2 * .95, low = size * .49 + tall / 2 * ct * zoom / 2, two = s.holes > 0 // with holes one can look inside, so both sides of the skin are drawn
  const X = new Float32Array(n), Y = new Float32Array(n), Z = new Float32Array(n), L = new Float32Array(n), deep = new Float32Array(R * R), lit = new Float32Array(R * R)
  for (let f = 0; f < sides; f++) {
    const a = f / sides * Math.PI * 2, ca = Math.cos(a), sa = Math.sin(a); deep.fill(-Infinity); lit.fill(-1)
    for (let i = 0; i < n; i++) {
      const x0 = at[3 * i], y0 = at[3 * i + 1] - tall / 2, z0 = at[3 * i + 2], x = x0 * ca + z0 * sa, z1 = z0 * ca - x0 * sa, y = y0 * ct - z1 * st, z = y0 * st + z1 * ct, k = zoom * far / (far - z)
      X[i] = R / 2 + x * k; Y[i] = R * .49 - y * k; Z[i] = z
      const nx = nor[3 * i] * ca + nor[3 * i + 2] * sa, nz1 = nor[3 * i + 2] * ca - nor[3 * i] * sa, ny = nor[3 * i + 1]
      L[i] = .24 + .16 * (ny * .5 + .5) + .5 * Math.max(0, nx * -.42 + ny * .62 + nz1 * .66) + .1 * Math.max(0, nx * .8 + nz1 * .3) // a lamp from the upper left, a weak one from the right, and the room
    }
    for (let t = 0; t < of.length; t += 3) {
      const p = of[t], q = of[t + 1], r = of[t + 2], x0 = X[p], y0 = Y[p], x1 = X[q], y1 = Y[q], x2 = X[r], y2 = Y[r], ar = (x1 - x0) * (y2 - y0) - (x2 - x0) * (y1 - y0); if (two ? ar === 0 : ar >= 0) continue
      const l = Math.max(0, Math.ceil(Math.min(x0, x1, x2) - .5)), e = Math.min(R - 1, Math.floor(Math.max(x0, x1, x2) - .5)), u = Math.max(0, Math.ceil(Math.min(y0, y1, y2) - .5)), d = Math.min(R - 1, Math.floor(Math.max(y0, y1, y2) - .5)), dim = ar > 0 ? .6 : 1
      for (let y = u; y <= d; y++) for (let x = l; x <= e; x++) {
        const px = x + .5, py = y + .5, w1 = ((px - x0) * (y2 - y0) - (x2 - x0) * (py - y0)) / ar, w2 = ((x1 - x0) * (py - y0) - (px - x0) * (y1 - y0)) / ar, w0 = 1 - w1 - w2; if (w0 < 0 || w1 < 0 || w2 < 0) continue
        const z = w0 * Z[p] + w1 * Z[q] + w2 * Z[r], k = y * R + x; if (z > deep[k]) { deep[k] = z; lit[k] = (w0 * L[p] + w1 * L[q] + w2 * L[r]) * dim }
      }
    }
    const left = f % wide * size, top = Math.floor(f / wide) * size
    for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
      let sum = 0, on = 0; for (const k of [2 * y * R + 2 * x, 2 * y * R + 2 * x + 1, (2 * y + 1) * R + 2 * x, (2 * y + 1) * R + 2 * x + 1]) if (lit[k] >= 0) { sum += lit[k]; on++ }
      const far = Math.hypot((x + .5 - size / 2) / flat, (y + .5 - low) / (flat * .36)), dark = far < 1 ? .28 * (1 - far) ** 1.3 : 0, solid = on / 4, all = solid + (1 - solid) * dark // a soft shadow on the table under it
      if (all) { const o = ((top + y) * W + left + x) * 2; data[o] = on ? Math.min(255, sum / on * 255 * solid / all) : 0; data[o + 1] = all * 255 }
    }
    const dot = Math.max(1, Math.round(size / 240)), mx = left + Math.round((size - MARK[0].length * dot) / 2), my = top + size - 9 * dot
    for (let y = 0; y < 5 * dot; y++) for (let x = 0; x < MARK[0].length * dot; x++) if (MARK[Math.floor(y / dot)][Math.floor(x / dot)] === '1') { const o = ((my + y) * W + mx + x) * 2; if (!data[o + 1]) data[o + 1] = 105 }
  }
  return { data, width: W, height: H }
}

/* The sheet as a file. WebP where sharp runs, and PNG, about six times as heavy, where it does not */
export async function pack(p: { data: Uint8Array; width: number; height: number }, plain = false): Promise<{ body: Buffer; type: string }> {
  const sharp = plain ? null : await import('sharp').then(m => m.default, () => null)
  if (sharp) return { body: await sharp(p.data, { raw: { width: p.width, height: p.height, channels: 2 } }).webp({ quality: 82, alphaQuality: 90, effort: 5 }).toBuffer(), type: 'image/webp' }
  const line = p.width * 2, raw = Buffer.alloc((line + 1) * p.height)
  for (let y = 0; y < p.height; y++) { raw[y * (line + 1)] = 1; for (let x = 0; x < line; x++) raw[y * (line + 1) + 1 + x] = p.data[y * line + x] - (x > 1 ? p.data[y * line + x - 2] : 0) }
  const { crc32 } = await import('node:zlib'), part = (name: string, b: Buffer) => { const o = Buffer.alloc(12 + b.length); o.writeUInt32BE(b.length); o.write(name, 4, 'latin1'); b.copy(o, 8); o.writeUInt32BE(crc32(o.subarray(4, 8 + b.length)), 8 + b.length); return o }
  const top = Buffer.alloc(13); top.writeUInt32BE(p.width); top.writeUInt32BE(p.height, 4); top[8] = 8; top[9] = 4
  return { body: Buffer.concat([Buffer.from('\x89PNG\r\n\x1a\n', 'latin1'), part('IHDR', top), part('IDAT', deflateSync(raw, { level: 9 })), part('IEND', Buffer.alloc(0))]), type: 'image/png' }
}

/* The print file: longest side in mm, standing on the bed. Only for whoever prints */
export function toStl(s: Solid, mm: number): Buffer {
  const b = Buffer.alloc(84 + 50 * s.tris), k = mm / 100; b.write('Twinix 3D, made from a photo'); b.writeUInt32LE(s.tris, 80)
  for (let t = 0; t < s.tris; t++) for (let c = 0; c < 3; c++) { const p = s.of[3 * t + c] * 3, o = 84 + 50 * t + 12 + 12 * c; b.writeFloatLE(s.at[p] * k, o); b.writeFloatLE(-s.at[p + 2] * k, o + 4); b.writeFloatLE(s.at[p + 1] * k, o + 8) } // print files point up along z
  return b
}
