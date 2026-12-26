/* Small real files, and files that only pretend, made on the spot for the tests. */
import { deflateSync, crc32 } from 'node:zlib'
const box = [[0, 0, 0, 1, 1, 0, 1, 0, 0], [0, 0, 0, 0, 1, 0, 1, 1, 0], [0, 0, 1, 1, 0, 1, 1, 1, 1], [0, 0, 1, 1, 1, 1, 0, 1, 1], [0, 0, 0, 1, 0, 0, 1, 0, 1], [0, 0, 0, 1, 0, 1, 0, 0, 1], [0, 1, 0, 1, 1, 1, 1, 1, 0], [0, 1, 0, 0, 1, 1, 1, 1, 1], [0, 0, 0, 0, 0, 1, 0, 1, 1], [0, 0, 0, 0, 1, 1, 0, 1, 0], [1, 0, 0, 1, 1, 0, 1, 1, 1], [1, 0, 0, 1, 1, 1, 1, 0, 1]]
/* a box of w x d x h mm. fill: more triangles, to make a heavy file */
export function stl(w = 60, d = 40, h = 30, fill = 0) {
  const n = box.length + fill, b = Buffer.alloc(84 + 50 * n); b.write('made for a test'); b.writeUInt32LE(n, 80)
  box.forEach((t, i) => t.forEach((v, k) => b.writeFloatLE(v * [w, d, h][k % 3], 84 + 50 * i + 12 + 4 * k))); return b
}
export const stlText = () => Buffer.from('solid test\n' + box.map(t => `facet normal 0 0 0\nouter loop\n${[0, 3, 6].map(k => `vertex ${t[k] * 20} ${t[k + 1] * 20} ${t[k + 2] * 20}`).join('\n')}\nendloop\nendfacet\n`).join('') + 'endsolid test\n')
export const obj = () => Buffer.from('# a box\n' + box.map(t => [0, 3, 6].map(k => `v ${t[k] * 20} ${t[k + 1] * 20} ${t[k + 2] * 20}`).join('\n')).join('\n') + '\n' + box.map((_, i) => `f ${i * 3 + 1} ${i * 3 + 2} ${i * 3 + 3}`).join('\n') + '\n')
export function zip(files) { // stored, not squeezed
  const at = [], out = []; let n = 0
  for (const [name, text] of Object.entries(files)) { const b = Buffer.from(text), f = Buffer.from(name), h = Buffer.alloc(30); h.write('PK\x03\x04', 'latin1'); h.writeUInt16LE(20, 4); h.writeUInt32LE(crc32(b), 14); h.writeUInt32LE(b.length, 18); h.writeUInt32LE(b.length, 22); h.writeUInt16LE(f.length, 26); at.push([f, b, n]); out.push(h, f, b); n += 30 + f.length + b.length }
  const from = n; for (const [f, b, o] of at) { const h = Buffer.alloc(46); h.write('PK\x01\x02', 'latin1'); h.writeUInt16LE(20, 4); h.writeUInt16LE(20, 6); h.writeUInt32LE(crc32(b), 16); h.writeUInt32LE(b.length, 20); h.writeUInt32LE(b.length, 24); h.writeUInt16LE(f.length, 28); h.writeUInt32LE(o, 42); out.push(h, f); n += 46 + f.length }
  const e = Buffer.alloc(22); e.write('PK\x05\x06', 'latin1'); e.writeUInt16LE(at.length, 8); e.writeUInt16LE(at.length, 10); e.writeUInt32LE(n - from, 12); e.writeUInt32LE(from, 16); return Buffer.concat([...out, e])
}
export const mf3 = () => zip({ '[Content_Types].xml': '<?xml version="1.0"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="model" ContentType="application/vnd.ms-package.3dmanufacturing-3dmodel+xml"/></Types>',
  '_rels/.rels': '<?xml version="1.0"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Target="/3D/3dmodel.model" Id="r0" Type="http://schemas.microsoft.com/3dmanufacturing/2013/01/3dmodel"/></Relationships>',
  '3D/3dmodel.model': `<?xml version="1.0"?><model unit="millimeter" xmlns="http://schemas.microsoft.com/3dmanufacturing/core/2015/02"><resources><object id="1" type="model"><mesh><vertices>${box.flatMap(t => [0, 3, 6].map(k => `<vertex x="${t[k] * 20}" y="${t[k + 1] * 20}" z="${t[k + 2] * 20}"/>`)).join('')}</vertices><triangles>${box.map((_, i) => `<triangle v1="${i * 3}" v2="${i * 3 + 1}" v3="${i * 3 + 2}"/>`).join('')}</triangles></mesh></object></resources><build><item objectid="1"/></build></model>` })
/* a photo with soft waves of colour. where: hides a place in it, like a phone does */
export function png(w = 480, h = 360, where = '') {
  const chunk = (t, d) => { const b = Buffer.concat([Buffer.from(t), d]), l = Buffer.alloc(4), c = Buffer.alloc(4); l.writeUInt32BE(d.length); c.writeUInt32BE(crc32(b)); return Buffer.concat([l, b, c]) }, raw = Buffer.alloc((w * 3 + 1) * h), head = Buffer.alloc(13)
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const o = y * (w * 3 + 1) + 1 + x * 3, k = Math.hypot(x - w / 2, y - h / 2) < h / 3; raw[o] = k ? 210 : 235 - y / 6; raw[o + 1] = k ? 120 - y / 8 : 225; raw[o + 2] = k ? 60 : 205 + x / 20 }
  head.writeUInt32BE(w, 0); head.writeUInt32BE(h, 4); head[8] = 8; head[9] = 2; return Buffer.concat([Buffer.from('\x89PNG\r\n\x1a\n', 'latin1'), chunk('IHDR', head), ...(where ? [chunk('tEXt', Buffer.from('Comment\0' + where))] : []), chunk('IDAT', deflateSync(raw)), chunk('IEND', Buffer.alloc(0))])
}
