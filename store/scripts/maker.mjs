/* npm run maker: a pretend 3D maker for this computer. It answers like the real tool on Hugging Face, but the model is always the same vase, whatever the photo shows. Nothing leaves the computer. */
import { createServer } from 'node:http'
const port = Number(process.env.MAKER_PORT ?? 5193), next = { slow: 1500 }, jobs = new Map(), calls = []
/* a twisted vase without holes: rings of points, closed at both ends. open: leaves the lid off. extra: more blocks beside it, each [x, y, z, width, height, depth] */
export function vase({ open = false, extra = [], rings = 90, round = 120, bad } = {}) {
  const p = [], t = []
  for (let r = 0; r <= rings; r++) for (let k = 0; k < round; k++) { const y = r / rings, a = k / round * Math.PI * 2 + y * 1.3, w = (.24 + .13 * Math.sin(y * 5.2 + .4)) * (1 + .09 * Math.cos(a * 8 - y * 2)); p.push(Math.cos(a) * w, y - .5, Math.sin(a) * w) }
  for (let r = 0; r < rings; r++) for (let k = 0; k < round; k++) { const a = r * round + k, b = r * round + (k + 1) % round, c = a + round, d = b + round; t.push(a, c, b, b, c, d) }
  const low = p.length / 3; p.push(0, -.5, 0, 0, .5, 0); for (let k = 0; k < round; k++) { t.push(low, k, (k + 1) % round); if (!open) t.push(low + 1, rings * round + (k + 1) % round, rings * round + k) }
  for (const [x, y, z, w, h, d] of extra) { const o = p.length / 3; for (let i = 0; i < 8; i++) p.push(x + (i & 1 ? w : 0), y - .5 + (i & 2 ? h : 0), z + (i & 4 ? d : 0)); for (const [a, b, c, e] of [[0, 2, 3, 1], [4, 5, 7, 6], [0, 1, 5, 4], [2, 6, 7, 3], [0, 4, 6, 2], [1, 3, 7, 5]]) t.push(o + a, o + b, o + c, o + a, o + c, o + e) }
  if (bad === 'index') t[5] = 9e6; if (bad === 'nan') p[4] = NaN
  const T = Buffer.from(new Uint32Array(t).buffer), P = Buffer.from(new Float32Array(p).buffer), bin = Buffer.concat([T, P])
  let j = JSON.stringify({ asset: { version: '2.0' }, scene: 0, scenes: [{ nodes: [0] }], nodes: [{ mesh: 0 }], meshes: [{ primitives: [{ attributes: { POSITION: 1 }, indices: 0, mode: 4 }] }], buffers: [{ byteLength: bin.length }], bufferViews: [{ buffer: 0, byteOffset: 0, byteLength: T.length }, { buffer: 0, byteOffset: T.length, byteLength: P.length }],
    accessors: [{ bufferView: 0, componentType: 5125, type: 'SCALAR', count: bad === 'count' ? 5e6 : t.length }, { bufferView: 1, componentType: 5126, type: 'VEC3', count: p.length / 3 }] }); while (j.length % 4) j += ' '
  const h = Buffer.alloc(20), m = Buffer.alloc(8); h.write('glTF'); h.writeUInt32LE(2, 4); h.writeUInt32LE(28 + j.length + bin.length, 8); h.writeUInt32LE(j.length, 12); h.write('JSON', 16); m.writeUInt32LE(bin.length); m.write('BIN\0', 4)
  return Buffer.concat([h, Buffer.from(j), m, bin])
}
if (import.meta.main) createServer(async (q, a) => {
  const { pathname: u, searchParams: s } = new URL(q.url, 'http://x'), out = (n, j) => { a.writeHead(n, { 'Content-Type': 'application/json' }); a.end(JSON.stringify(j)) }, got = []; for await (const c of q) got.push(c)
  const raw = Buffer.concat(got)
  if (u === '/practice/next') { Object.assign(next, JSON.parse(raw)); return out(200, {}) } // for tests. how: no, quota, drop, junk, open, index, nan, count, elsewhere. once: only the next one. slow: milliseconds
  if (u === '/practice/calls') return out(200, calls)
  if (u === '/config') return out(200, { api_prefix: '/gradio_api', dependencies: [{ id: 0, api_name: 'other' }, { id: 3, api_name: 'generate' }] })
  if (u === '/gradio_api/upload') { calls.push({ bytes: raw.length, auth: q.headers.authorization ?? '' }); return out(200, ['/tmp/practice/photo']) }
  if (u === '/gradio_api/queue/join') { const b = JSON.parse(raw); if (b.fn_index !== 3) return out(422, {}); jobs.set(b.session_hash, next.how); if (next.once) next.how = undefined; return out(200, { event_id: 'x' }) }
  if (u === '/gradio_api/queue/data') {
    const how = jobs.get(s.get('session_hash')), tell = m => a.write(`data: ${JSON.stringify(m)}\n\n`), end = (success, output) => { tell({ msg: 'process_completed', success, output }); tell({ msg: 'close_stream' }); a.end() }
    a.writeHead(200, { 'Content-Type': 'text/event-stream' }); tell({ msg: 'estimation', rank: 0 }); tell({ msg: 'process_starts' }); await new Promise(r => setTimeout(r, next.slow))
    if (how === 'drop') return a.destroy(); if (how === 'no') return end(false, { error: 'Something <b>broke</b>' }); if (how === 'quota') return end(false, { error: 'You have exceeded your free GPU quota' })
    return end(true, { data: [{ path: '/tmp/practice/' + (how ?? 'vase'), url: `${how === 'elsewhere' ? 'http://127.0.0.1:9' : 'http://localhost:' + port}/gradio_api/file=/tmp/practice/${how ?? 'vase'}` }, 'done'] })
  }
  if (u.startsWith('/gradio_api/file=')) { const how = u.split('/').pop(); a.writeHead(200, { 'Content-Type': 'application/octet-stream' }); return a.end(how === 'junk' ? Buffer.from('<html>not a model</html>') : vase({ open: how === 'open', bad: how })) }
  out(404, {})
}).listen(port, () => console.log(`Practice 3D maker on http://localhost:${port}. Every photo becomes the same vase. Close it with Ctrl+C.`)).on('error', e => { console.error(e.code === 'EADDRINUSE' ? 'The practice 3D maker is open already.' : e); process.exit(1) })
