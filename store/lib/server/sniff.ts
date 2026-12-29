import 'server-only'
/* What a file really is, whatever its name says. Looks at the first bytes, and at the whole 3MF while it passes. */
const starts = (b: Uint8Array, s: string, at = 0) => [...s].every((c, i) => b[at + i] === c.charCodeAt(0))
const kindOf = (b: Uint8Array) => starts(b, 'RIFF') && starts(b, 'WEBP', 8) ? 'image/webp' : starts(b, '\x89PNG\r\n\x1a\n') ? 'image/png' : b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff ? 'image/jpeg' : ''
/* width × height, read from the first bytes. A small file can unpack to gigabytes and take down the browser that shows it. 0 = could not find it */
function pixels(b: Uint8Array): number {
  const v = new DataView(b.buffer, b.byteOffset, b.byteLength), at = (i: number, n: number) => b.length >= i + n
  if (starts(b, '\x89PNG')) return at(16, 8) ? v.getUint32(16) * v.getUint32(20) : 0
  if (starts(b, 'RIFF')) {
    if (starts(b, 'VP8X', 12) && at(24, 6)) return (1 + v.getUint16(24, true) + b[26] * 65536) * (1 + v.getUint16(27, true) + b[29] * 65536)
    if (starts(b, 'VP8L', 12) && at(21, 4)) { const n = v.getUint32(21, true); return ((n & 0x3fff) + 1) * (((n >>> 14) & 0x3fff) + 1) }
    return starts(b, 'VP8 ', 12) && at(26, 4) ? (v.getUint16(26, true) & 0x3fff) * (v.getUint16(28, true) & 0x3fff) : 0
  }
  for (let i = 2; at(i, 9);) { const m = b[i + 1]; if (b[i] !== 0xff) return 0; if (m === 0xff) { i++; continue } if (m >= 0xc0 && m <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(m)) return v.getUint16(i + 5) * v.getUint16(i + 7); i += 2 + v.getUint16(i + 2) }
  return 0
}
/* a photo we can show without harm: at most 40 megapixels. Our own pages send far smaller ones */
export const photo = (b: Uint8Array) => { const type = kindOf(b), n = type && pixels(b); return n && n <= 40e6 ? type : '' }
/* '' = not a file we take. '.model' has to be inside a 3MF, or it is some other zip */
export function sniff(b: Buffer, name: string, size: number): { kind: 'photo' | 'model'; type: string; must?: string } | null {
  const pic = photo(b); if (pic) return { kind: 'photo', type: pic }
  const ext = /\.(stl|3mf|obj)$/i.exec(name)?.[1].toLowerCase(), model = { kind: 'model' as const, type: 'application/octet-stream' }
  if (ext === '3mf') return starts(b, 'PK\x03\x04') ? { ...model, must: '.model' } : null
  if (ext === 'stl') {
    if (b.length > 84) { const n = b.readUInt32LE(80), full = 84 + 50 * n; if (n > 0 && size >= full && size <= full * 1.1 + 4096) return model } // binary: the number of triangles gives the size
    return /^\s*solid\b/i.test(b.toString('latin1', 0, 200)) && /\bfacet\s{1,20}normal\b/i.test(b.toString('latin1', 0, 65536)) ? model : null
  }
  if (ext === 'obj') { const s = b.toString('latin1', 0, 65536); return !s.includes('\0') && /^[ \t]*v[ \t]+[-+.\d]/m.test(s) ? model : null } // blanks only within the line: a file of empty lines must not keep the server busy
  return null
}
/* reads the beginning of a stream and gives the whole stream back */
export async function peek(body: ReadableStream<Uint8Array>, want: number) {
  const r = body.getReader(), got: Uint8Array[] = []; let n = 0, end = false
  while (n < want) { const x = await r.read(); if (x.done) { end = true; break } got.push(x.value); n += x.value.length }
  const first = Buffer.concat(got)
  return { first, all: new ReadableStream<Uint8Array>({ start(c) { if (first.length) c.enqueue(first); if (end) c.close() }, async pull(c) { const x = await r.read(); if (x.done) c.close(); else c.enqueue(x.value) }, cancel: e => r.cancel(e) }) }
}
/* lets a stream through, but breaks it off when it is too long or the words never came. Ask why() afterwards: not every server tells the receiver that the file was broken off, and then it was saved */
export function guard(most: number, must?: string) {
  let n = 0, seen = !must, tail = Buffer.alloc(0), why = ''; const stop = (w: string) => { why = w; return Error(w) }
  return { why: () => why, through: new TransformStream<Uint8Array, Uint8Array>({
    transform(b, c) { n += b.length; if (n > most) throw stop('too_big'); if (!seen) { const x = Buffer.concat([tail, b]); seen = x.includes(must!); tail = x.subarray(-must!.length) } c.enqueue(b) },
    flush() { if (!seen) throw stop('wrong_file') },
  }) }
}
