/* Our own small 3D file, back into plain numbers. No 3D library in here, so it can run beside the page. */
export const MAGIC = 0x31585754 // "TWX1"
export async function unpackRaw(bytes) {
  const { MeshoptDecoder: D } = await import('meshoptimizer/decoder'); await D.ready
  const h = new DataView(bytes); if (bytes.byteLength < 24 || h.getUint32(0, true) !== MAGIC) throw Error('not one of our models')
  const nv = h.getUint32(4, true), ni = h.getUint32(8, true), K = h.getFloat32(12, true), vl = h.getUint32(16, true), il = h.getUint32(20, true)
  const v = new Uint8Array(nv * 12), ix = new Uint8Array(ni * 4); D.decodeVertexBuffer(v, nv, 12, new Uint8Array(bytes, 24, vl)); D.decodeIndexBuffer(ix, ni, 4, new Uint8Array(bytes, 24 + vl, il))
  const s = new Int16Array(v.buffer), position = new Float32Array(nv * 3), normal8 = new Int8Array(nv * 4), c = new Int8Array(v.buffer)
  for (let i = 0; i < nv; i++) for (let k = 0; k < 3; k++) { position[i * 3 + k] = s[i * 6 + k] / K; normal8[i * 4 + k] = c[i * 12 + 8 + k] }
  return { position, normal8, index: new Uint32Array(ix.buffer) }
}
