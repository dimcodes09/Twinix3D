/* What Cloudflare starts: the shop itself, a door for big files, and the timers. */
import { AsyncLocalStorage } from 'node:async_hooks'
import shop from './.open-next/worker.js'
export { DOQueueHandler } from './.open-next/worker.js'

/* The shop would read every message into memory as a whole, twice. A server here has 128 MB, and one customer's model file may have 50. So files go around that: lib/server/body.ts takes them from here while they arrive.
   Anything else has to be small, and is cut off when it is not. */
const files = globalThis[Symbol.for('twinix-files')] = new AsyncLocalStorage(), doors = ['/request/files', '/admin/files'], MOST = 9e6
async function small(request) {
  if (Number(request.headers.get('content-length')) > MOST) return null
  const r = request.body.getReader(), got = []; let n = 0
  for (;;) { const x = await r.read(); if (x.done) return new Blob(got).arrayBuffer(); n += x.value.length; if (n > MOST) { await r.cancel().catch(() => {}); return null } got.push(x.value) }
}
async function answer(request, env, ctx) {
  const pass = { in: null, out: null }; let ask = request
  if (request.body) {
    const { method, headers, cf } = request
    if (method === 'PUT' && doors.includes(new URL(request.url).pathname)) { pass.in = request.body; ask = new Request(request.url, { method, headers, cf }) }
    else { const body = await small(request); if (!body) return new Response('That is too big.', { status: 413, headers: { 'Cache-Control': 'no-store' } }); ask = new Request(request.url, { method, headers, cf, body }) }
  }
  const r = await files.run(pass, () => shop.fetch(ask, env, ctx)); if (!pass.out) return r
  const size = Number(r.headers.get('content-length')); return new Response(size ? pass.out.pipeThrough(new FixedLengthStream(size)) : pass.out, r)
}

/* The timers knock on the shop's own doors, with the key only they know. The same times as in wrangler.jsonc: waiting emails, then payments, refunds, parcels and old files, then photos to turn into 3D */
const jobs = { '*/5 * * * *': '/mail/send', '7 * * * *': '/pay/check', '* * * * *': '/custom/photo/work' }
async function scheduled({ cron }, env, ctx) {
  const door = jobs[cron]; if (!door || (door === '/custom/photo/work' && !env.PHOTO3D_URL)) return
  const r = await shop.fetch(new Request(new URL(door, env.SITE_URL), { method: 'POST', headers: { Authorization: 'Bearer ' + env.CRON_SECRET } }), env, ctx), says = (await r.text()).slice(0, 300)
  if (r.ok) console.log('timer', door, says); else throw Error(`timer ${door}: ${r.status} ${says}`)
}
export default { fetch: answer, scheduled }
