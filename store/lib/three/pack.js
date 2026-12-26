/* Our own small 3D file: positions in 16 bits, normals in 8, then squeezed by meshoptimizer.
   About 5 times smaller than the first version, and it never holds the original model's full detail. */
import * as THREE from 'three'
const MAGIC = 0x31585754 // "TWX1"

/* geometry in, bytes out. `most` = the most triangles to keep */
export async function pack(g, most) {
  const [{ MeshoptEncoder: E }, { MeshoptSimplifier: S }] = await Promise.all([import('meshoptimizer/encoder'), import('meshoptimizer/simplifier')]); await Promise.all([E.ready, S.ready])
  const src = g.attributes.position, n = g.index ? g.index.count : src.count, at = i => g.index ? g.index.getX(i) : i
  g.computeBoundingBox(); const b = g.boundingBox, far = Math.max(...b.min.toArray().map(Math.abs), ...b.max.toArray().map(Math.abs)), K = 32000 / far, q = v => Math.round(v * K)

  // 1. join corners that sit on the same spot, and drop triangles that have no area left
  const seen = new Map(), P = []; let I = new Uint32Array(n), k = 0
  const spot = i => { const x = q(src.getX(i)), y = q(src.getY(i)), z = q(src.getZ(i)), key = (x + 32768) * 4294967296 + (y + 32768) * 65536 + z + 32768; let v = seen.get(key); if (v === undefined) { v = P.length / 3; seen.set(key, v); P.push(x / K, y / K, z / K) } return v }
  for (let i = 0; i + 2 < n; i += 3) { const a = spot(at(i)), c = spot(at(i + 1)), d = spot(at(i + 2)); if (a !== c && c !== d && a !== d) { I[k++] = a; I[k++] = c; I[k++] = d } }
  I = I.slice(0, k); if (k < 3) throw Error('empty model')
  // 2. fewer triangles, keeping the shape
  const pos = new Float32Array(P), full = I; if (k > most * 3) I = S.simplify(I, pos, 3, most * 3, .02)[0]
  if (I.length > most * 4.5) I = S.simplifySloppy(I, pos, 3, null, most * 3, .1)[0]
  // 3. smooth where the surface is round, sharp where it has an edge
  const F = new Float32Array(I.length), N = cornerNormals(pos, I, full), verts = new Map(), V = []
  for (let i = 0; i < I.length; i++) {
    const p = I[i] * 3, nx = Math.round(N[i * 3] * 127), ny = Math.round(N[i * 3 + 1] * 127), nz = Math.round(N[i * 3 + 2] * 127), key = I[i] * 16777216 + (nx + 128) * 65536 + (ny + 128) * 256 + nz + 128
    let v = verts.get(key); if (v === undefined) { v = V.length / 6; verts.set(key, v); V.push(q(pos[p]), q(pos[p + 1]), q(pos[p + 2]), nx, ny, nz) } F[i] = v
  }
  let ix = Uint32Array.from(F); const [map, count] = E.reorderMesh(ix, true, true), buf = new ArrayBuffer(count * 12), a = new Int16Array(buf), c = new Int8Array(buf)
  for (let v = 0; v < V.length / 6; v++) { const t = map[v]; if (t === 0xffffffff) continue; a.set(V.slice(v * 6, v * 6 + 3), t * 6); c.set(V.slice(v * 6 + 3, v * 6 + 6), t * 12 + 8) }
  const vb = E.encodeVertexBuffer(new Uint8Array(buf), count, 12), ib = E.encodeIndexBuffer(new Uint8Array(ix.buffer), ix.length, 4)
  const out = new Uint8Array(24 + vb.length + ib.length), h = new DataView(out.buffer); [MAGIC, count, ix.length, 0, vb.length, ib.length].forEach((x, i) => h.setUint32(i * 4, x, true)); h.setFloat32(12, K, true)
  out.set(vb, 24); out.set(ib, 24 + vb.length); return out
}

/* One normal per triangle corner: the average of the detailed model's triangles around that point which face roughly the same way.
   Taking them from the detailed model keeps a light copy looking round. */
function faces(pos, I) {
  const T = I.length / 3, f = new Float32Array(T * 3), area = new Float32Array(T)
  for (let t = 0; t < T; t++) {
    const a = I[t * 3] * 3, b = I[t * 3 + 1] * 3, c = I[t * 3 + 2] * 3, ux = pos[b] - pos[a], uy = pos[b + 1] - pos[a + 1], uz = pos[b + 2] - pos[a + 2], vx = pos[c] - pos[a], vy = pos[c + 1] - pos[a + 1], vz = pos[c + 2] - pos[a + 2]
    const x = uy * vz - uz * vy, y = uz * vx - ux * vz, z = ux * vy - uy * vx, l = Math.hypot(x, y, z) || 1e-12; f[t * 3] = x / l; f[t * 3 + 1] = y / l; f[t * 3 + 2] = z / l; area[t] = l
  }
  return [f, area]
}
function cornerNormals(pos, I, full) {
  const [f] = faces(pos, I), [g, area] = full === I ? faces(pos, I) : faces(pos, full), alike = full === I ? .825 : .5, start = new Uint32Array(pos.length / 3 + 1), out = new Float32Array(I.length * 3) // 34 degrees, or 60 for a light copy
  for (const v of full) start[v + 1]++
  for (let v = 1; v < start.length; v++) start[v] += start[v - 1]
  const fill = start.slice(), near = new Uint32Array(full.length); for (let i = 0; i < full.length; i++) near[fill[full[i]]++] = i / 3 | 0
  for (let i = 0; i < I.length; i++) {
    const t = (i / 3 | 0) * 3; let x = 0, y = 0, z = 0
    for (let j = start[I[i]]; j < start[I[i] + 1]; j++) { const o = near[j] * 3; if (f[t] * g[o] + f[t + 1] * g[o + 1] + f[t + 2] * g[o + 2] > alike) { const w = area[near[j]]; x += g[o] * w; y += g[o + 1] * w; z += g[o + 2] * w } }
    if (!x && !y && !z) { x = f[t]; y = f[t + 1]; z = f[t + 2] }
    const l = Math.hypot(x, y, z) || 1; out[i * 3] = x / l; out[i * 3 + 1] = y / l; out[i * 3 + 2] = z / l
  }
  return out
}

export async function unpack(bytes) {
  const { MeshoptDecoder: D } = await import('meshoptimizer/decoder'); await D.ready
  const h = new DataView(bytes); if (bytes.byteLength < 24 || h.getUint32(0, true) !== MAGIC) throw Error('not one of our models')
  const nv = h.getUint32(4, true), ni = h.getUint32(8, true), K = h.getFloat32(12, true), vl = h.getUint32(16, true), il = h.getUint32(20, true)
  const v = new Uint8Array(nv * 12), ix = new Uint8Array(ni * 4); D.decodeVertexBuffer(v, nv, 12, new Uint8Array(bytes, 24, vl)); D.decodeIndexBuffer(ix, ni, 4, new Uint8Array(bytes, 24 + vl, il))
  const s = new Int16Array(v.buffer), p = new Float32Array(nv * 3), n = new Int8Array(nv * 4), c = new Int8Array(v.buffer)
  for (let i = 0; i < nv; i++) for (let k = 0; k < 3; k++) { p[i * 3 + k] = s[i * 6 + k] / K; n[i * 4 + k] = c[i * 12 + 8 + k] }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(p, 3)); g.setAttribute('normal', new THREE.InterleavedBufferAttribute(new THREE.InterleavedBuffer(n, 4), 3, 0, true)); g.setIndex(new THREE.BufferAttribute(new Uint32Array(ix.buffer), 1)); g.computeBoundingBox(); return g
}
