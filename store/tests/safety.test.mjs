/* npm run test:safety   (needs "npm run db", then "npm run build" and "npm start")
   What strangers may try: guessing sign-in codes, locking somebody out, walking through orders, sending files that hurt, and messages that never end. Each visitor here gets an address of their own. */
import { unbook } from './books.mjs'
import { createClient } from '@supabase/supabase-js'
import assert from 'node:assert/strict'
import { createHmac, randomBytes } from 'node:crypto'
import { after, before, test } from 'node:test'
import { deflateSync } from 'node:zlib'
import { closeChrome, codeFor, mail, openChrome, person, run, site, sql, wait } from './browser.mjs'
const key = process.env.SUPABASE_SECRET_KEY, n = parseInt(run, 16), ip = i => `198.51.${n % 250}.${i}`, print = s => createHmac('sha256', key).update(s).digest('hex').slice(0, 32), wrong = c => String((Number(c) + 1) % 1e8).padStart(8, '0')
/* the address, as our own server hears it and as Cloudflare says it. Each listens only to its own */
const from = i => ({ 'x-forwarded-for': ip(i), 'cf-connecting-ip': ip(i) })
const at = (p, i) => p.cdp('Network.setExtraHTTPHeaders', { headers: from(i) }), kept = p => p.js('return JSON.parse(localStorage.getItem("twinix-1") || "{}")')
/* the same request as from the page, with other contents and from another address */
const again = async (post, args, i, path) => { const h = Object.fromEntries(Object.entries(post.headers).map(([k, v]) => [k.toLowerCase(), v])), r = await fetch(site + path, { method: 'POST', body: JSON.stringify(args), headers: { 'content-type': 'text/plain;charset=UTF-8', 'next-action': h['next-action'], accept: 'text/x-component', origin: site, ...from(i) } }); return r.text() }
const chunk = Buffer.alloc(16 * 1024, 'M'), png = (w, h) => { const b = Buffer.alloc(25); b.write('\x89PNG\r\n\x1a\n', 0, 'latin1'); b.writeUInt32BE(13, 8); b.write('IHDR', 12, 'latin1'); b.writeUInt32BE(w, 16); b.writeUInt32BE(h, 20); b[24] = 8; return Buffer.concat([b, deflateSync(Buffer.alloc(2000))]) }
const put = async (name, body, i = 9) => { const t = performance.now(), r = await fetch(site + '/request/files', { method: 'PUT', body, headers: { origin: site, 'x-key': randomBytes(16).toString('hex'), 'x-name': name, ...from(i) } }); return { status: r.status, say: await r.text(), ms: performance.now() - t } }
let me, spy
before(async () => { await openChrome(); [me, spy] = await Promise.all([person(390), person()]); await Promise.all([at(me, 1), at(spy, 2)]) })
after(async () => {
  await closeChrome(); const ids = sql(`select 'r/' || id from public.quote_files where request_id is null and return_id is null and name like '${run}%'`).split('\n').filter(Boolean); if (ids.length) await createClient(process.env.SUPABASE_URL, key, { auth: { persistSession: false } }).storage.from('requests').remove(ids)
  unbook(sql, run); sql(`delete from public.orders where email like '%-${run}@test.example'; delete from public.quote_files where request_id is null and return_id is null and name like '${run}%'; delete from auth.users where email like '%-${run}@test.example'`) })

test('every page says what a browser may load, and that nobody may frame it', async () => {
  for (const p of ['/', '/shop', '/checkout', '/account', '/admin/login', '/help', '/request/files', '/nothing-here']) {
    const h = (await fetch(site + p)).headers, csp = h.get('content-security-policy') ?? ''
    assert.match(csp, /default-src 'self'/, p); assert.match(csp, /frame-ancestors 'none'/, p); assert.match(csp, /object-src 'none'/, p); assert.ok(!/(^|[ ;])(\*|https:|http:)([ ;]|$)/.test(csp), p + ' lets everybody in: ' + csp); assert.ok(!csp.includes("'unsafe-eval'"), p)
    assert.equal(h.get('x-content-type-options'), 'nosniff'); assert.equal(h.get('cross-origin-opener-policy'), 'same-origin-allow-popups'); assert.match(h.get('strict-transport-security'), /max-age=31536000/); assert.equal(h.get('x-powered-by'), null)
  }
})
test('before opening day Google may read the pages but lists none', async () => {
  assert.ok(!(await (await fetch(site + '/robots.txt')).text()).includes('Sitemap')); assert.ok(!(await (await fetch(site + '/sitemap.xml')).text()).includes('<loc>'))
  for (const p of ['/', '/shop', '/shop/lamps', '/product/gaja', '/help']) assert.match(await (await fetch(site + p)).text(), /<meta name="robots" content="noindex/, p)
  assert.match((await fetch(site + '/admin/login')).headers.get('x-robots-tag'), /noindex/)
})
test('a stranger who asks for codes all day does not lock the real person out', async () => {
  await spy.go('/account'); await spy.type('input[type=email]', mail('nisha')); await spy.click('Send me a code'); await spy.sees('Check your email'); const post = spy.posts.at(-1), code = await codeFor(mail('nisha')); let last = ''
  for (let i = 0; i < 6; i++) last = await again(post, [mail('nisha'), ''], 2, '/account'); assert.match(last, /Too many codes asked for/)
  assert.ok(!/Too many|just sent/i.test(await again(post, [mail('nisha'), ''], 1, '/account')), 'the real person is refused too')
  // and the code that is already in the inbox can be typed without asking for another
  await me.go('/account'); await me.click('I already have a code'); await me.sees('First your email'); await me.type('input[type=email]', mail('nisha')); await me.click('I already have a code'); await me.sees('Type the newest code'); await me.pic('1-have-a-code')
  // six wrong guesses from elsewhere stop the stranger, not her
  await spy.type('input.code', wrong(code)); await spy.sees('wrong or too old'); const guess = spy.posts.at(-1); for (let i = 0; i < 6; i++) last = await again(guess, [mail('nisha'), wrong(code)], 2, '/account'); assert.match(last, /Too many tries/)
  assert.equal(code.length, 8); assert.match(await again(guess, [mail('nisha'), code.slice(0, 6)], 3, '/account'), /has 8 digits/); await me.type('input.code', code); await me.sees('Your account')
})
test('too many renewals in one network: nobody is signed out by it', async () => {
  const parts = (await me.cookies()).filter(c => /^tx-/.test(c.name)).sort((a, b) => a.name.localeCompare(b.name, 'en', { numeric: true })), s = JSON.parse(Buffer.from(parts.map(x => x.value).join('').replace('base64-', ''), 'base64url').toString()); s.expires_at = Math.floor(Date.now() / 1000) - 10
  const v = 'base64-' + Buffer.from(JSON.stringify(s)).toString('base64url'), size = Math.ceil(v.length / parts.length), cookie = parts.map((c, i) => `${c.name}=${v.slice(i * size, (i + 1) * size)}`).join('; '), ask = () => fetch(site + '/account/refresh?to=/account', { redirect: 'manual', headers: { cookie, ...from(4) } }), row = `renew-ip:${print(ip(4))}`
  sql(`insert into private.attempts (key, hits, resets_at) values ('${row}', 9999, now() + interval '5 minutes')`); const no = await ask(); assert.equal(no.status, 503); assert.equal(no.headers.getSetCookie().filter(c => c.startsWith('tx-')).length, 0, 'the session was thrown away')
  sql(`delete from private.attempts where key = '${row}'`); const ok = await ask(); assert.equal(ok.status, 307); assert.ok(ok.headers.getSetCookie().some(c => c.startsWith('tx-shop') && !/max-age=0/i.test(c)), 'was not renewed afterwards')
})
test('knowing a mobile number is not enough to find somebody’s order', async () => {
  await spy.go('/order'); await spy.type('[name=no]', 'TX2001'); await spy.type('[name=contact]', '9000000000'); await spy.click('Track it'); await spy.sees('We cannot find an order'); const post = spy.posts.at(-1), who = '9' + String(n % 1e9).padStart(9, '0'); let r = ''
  for (let i = 0; i < 12; i++) assert.match(await again(post, [`TX${5000 + i}`, who], 20 + i, '/order'), /cannot find/); r = await again(post, ['TX5999', who], 90, '/order'); assert.match(r, /too many|wait/i, 'thirteen order numbers with one mobile number')
})
test('pictures that unpack to gigabytes, and files made to keep the server busy, are refused at once', async () => {
  for (const [w, h, ok] of [[30000, 30000, false], [0, 10, false], [8000, 5001, false], [4000, 3000, true]]) { const r = await put(run + '.png', png(w, h)); assert.equal(r.status, ok ? 200 : 415, `${w} × ${h}: ${r.say}`) }
  for (const [name, body] of [['.obj', Buffer.alloc(4e6, '\n')], ['.obj', Buffer.alloc(4e6, 'v ')], ['.stl', Buffer.concat([Buffer.from('solid x\nfacet'), Buffer.alloc(4e6, ' ')])]]) { const r = await put(run + name, body); assert.equal(r.status, 415, name + r.say); assert.ok(r.ms < 2500, `${name} took ${Math.round(r.ms)} ms`) }
  assert.equal((await put(run + '.obj', 'o cone\n# made by hand\n\tv 1 2 3\nv -1 .5 0\n')).status, 200); assert.equal((await put(run + '.stl', 'solid x\n facet normal 0 0 1\n outer loop\n')).status, 200)
})
test('messages without an end are cut off', async () => {
  const flood = async (path, headers) => { let sent = 0; const body = new ReadableStream({ pull(c) { if (sent > 40e6) return c.close(); sent += chunk.length; c.enqueue(chunk) } }); const r = await fetch(site + path, { method: 'POST', body, duplex: 'half', headers }).then(x => x.status, () => 'cut'); return [r, sent] }
  for (const [path, headers] of [['/pay/razorpay', { 'x-razorpay-signature': 'x' }], ['/parcel/news', { 'x-api-key': process.env.SHIPROCKET_HOOK_TOKEN }]]) { const [r, sent] = await flood(path, headers); assert.ok(r === 413 || r === 'cut', path + ' answered ' + r); assert.ok(sent < 20e6, `${path} read ${sent} bytes`) }
})
test('on a shared computer nothing private stays behind', async () => {
  await me.go('/product/heera'); await me.click('Add to bag'); await me.until('document.querySelector(".bagbtn").textContent.trim()==="1"'); await me.go('/checkout'); await me.until('document.querySelector("form#pay")')
  for (const [k, v] of Object.entries({ email: mail('nisha'), phone: '6' + String(n % 1e9).padStart(9, '0'), name: 'Nisha Test', pin: '462001', address: '12 Sample Road', city: 'Bhopal', state: 'Madhya Pradesh' })) await me.type(`[name=${k}]`, v)
  await me.js(`[...document.querySelectorAll('[name=pay]')][1].click()`); await me.click('Place order'); await me.until('location.pathname==="/order"'); await me.sees('Thank you.'); const link = await me.js('return location.hash'); assert.match(link, /^#TX\d+\.[0-9a-f]{32}$/); assert.equal((await kept(me)).orders.length, 1)
  await me.go('/account#details'); await me.click('Sign out'); await me.sees('Send me a code'); const left = await kept(me); assert.deepEqual([left.orders, left.asks, left.now], [[], [], null])
  // a guest can do the same without an account
  await spy.go('/order' + link); await spy.sees('Thank you.'); await spy.js(`localStorage.setItem('twinix-1', JSON.stringify({ ...JSON.parse(localStorage.getItem('twinix-1') || '{}'), orders: [{ no: '${link.slice(1).split('.')[0]}', key: '${link.split('.')[1]}', at: new Date().toISOString() }] }))`)
  await spy.go('/help'); await spy.go('/order'); await spy.sees('Ordered here:'); await spy.pic('2-forget'); await spy.click('Forget them on this device'); await spy.until('!document.body.innerText.includes("Ordered here:")'); assert.equal((await kept(spy)).orders.length, 0)
})
test('no page errors anywhere', async () => { await wait(100); assert.deepEqual([...me.errors, ...spy.errors], []) })
