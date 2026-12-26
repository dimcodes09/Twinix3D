import 'server-only'
/* What a file really is, whatever its name says. Looks at the first bytes, and at the whole 3MF while it passes. */
const starts = (b: Uint8Array, s: string, at = 0) => [...s].every((c, i) => b[at + i] === c.charCodeAt(0))
export const photo = (b: Uint8Array) => starts(b, 'RIFF') && starts(b, 'WEBP', 8) ? 'image/webp' : starts(b, '\x89PNG\r\n\x1a\n') ? 'image/png' : b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff ? 'image/jpeg' : ''
/* '' = not a file we take. '.model' has to be inside a 3MF, or it is some other zip */
export function sniff(b: Buffer, name: string, size: number): { kind: 'photo' | 'model'; type: string; must?: string } | null {
  const pic = photo(b); if (pic) return { kind: 'photo', type: pic }
  const ext = /\.(stl|3mf|obj)$/i.exec(name)?.[1].toLowerCase(), model = { kind: 'model' as const, type: 'application/octet-stream' }
  if (ext === '3mf') return starts(b, 'PK\x03\x04') ? { ...model, must: '.model' } : null
  if (ext === 'stl') {
    if (b.length > 84) { const n = b.readUInt32LE(80), full = 84 + 50 * n; if (n > 0 && size >= full && size <= full * 1.1 + 4096) return model } // binary: the number of triangles gives the size
    return /^\s*solid\b/i.test(b.toString('latin1', 0, 200)) && /\bfacet\s+normal\b/i.test(b.toString('latin1')) ? model : null
  }
  if (ext === 'obj') return !b.includes(0) && /^\s*v\s+[-+.\d]/m.test(b.toString('latin1')) ? model : null
  return null
}
/* reads the beginning of a stream and gives the whole stream back */
export async function peek(body: ReadableStream<Uint8Array>, want: number) {
  const r = body.getReader(), got: Uint8Array[] = []; let n = 0, end = false
  while (n < want) { const x = await r.read(); if (x.done) { end = true; break } got.push(x.value); n += x.value.length }
  const first = Buffer.concat(got)
  return { first, all: new ReadableStream<Uint8Array>({ start(c) { if (first.length) c.enqueue(first); if (end) c.close() }, async pull(c) { const x = await r.read(); if (x.done) c.close(); else c.enqueue(x.value) }, cancel: e => r.cancel(e) }) }
}
/* lets a stream through, but breaks it off when it is too long or the words never came. Nothing is saved then */
export function guard(most: number, must?: string) {
  let n = 0, seen = !must, tail = Buffer.alloc(0)
  return new TransformStream<Uint8Array, Uint8Array>({
    transform(b, c) { n += b.length; if (n > most) throw Error('too_big'); if (!seen) { const x = Buffer.concat([tail, b]); seen = x.includes(must!); tail = x.subarray(-must!.length) } c.enqueue(b) },
    flush() { if (!seen) throw Error('wrong_file') },
  })
}
