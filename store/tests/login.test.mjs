/* npm run test:login   (needs "npm run db", then "npm run build" and "npm start")
   Goes through sign-in, account and admin in a real Chrome, like a customer, an owner and a staff member would. */
import assert from 'node:assert/strict'
import { spawn, execFileSync } from 'node:child_process'
import { createHmac, randomUUID } from 'node:crypto'
import { mkdtempSync, rmSync, mkdirSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { after, before, test } from 'node:test'
import { createClient } from '@supabase/supabase-js'
const site = process.env.SITE ?? 'http://localhost:5190', live = !process.env.DEV, run = randomUUID().slice(0, 6), mail = n => `${n}-${run}@test.example`, wait = ms => new Promise(r => setTimeout(r, ms)), shots = process.env.SHOTS
if (!/127\.0\.0\.1|localhost/.test(process.env.SUPABASE_URL)) throw Error('Only run this on the local database.')
const db = createClient(process.env.SUPABASE_URL, process.env.SUPABASE_SECRET_KEY, { auth: { persistSession: false } })
const sql = q => execFileSync('docker', ['exec', 'supabase_db_twinix', 'psql', '-U', 'postgres', '-qAt', '-c', q], { encoding: 'utf8' }).trim()
const totp = (b32, t = Date.now()) => { const bits = [...b32].map(c => 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567'.indexOf(c).toString(2).padStart(5, '0')).join(''), n = Buffer.alloc(8); n.writeBigUInt64BE(BigInt(Math.floor(t / 30000))); const h = createHmac('sha1', Buffer.from(bits.match(/.{8}/g).map(b => parseInt(b, 2)))).update(n).digest(); return String((h.readUInt32BE(h[19] & 15) & 0x7fffffff) % 1e6).padStart(6, '0') }
async function codeFor(to) { for (let i = 0; i < 40; i++) { const m = (await (await fetch(`http://localhost:54324/api/v1/search?query=${encodeURIComponent('to:' + to)}`)).json()).messages[0]; if (m) return m.Subject.match(/\d{6}/)[0]; await wait(150) } throw Error('no email for ' + to) }
const wrong = c => String((Number(c) + 1) % 1e6).padStart(6, '0')

let chrome, ws, id = 0; const wants = new Map(), hear = new Map(), prof = mkdtempSync(join(tmpdir(), 'twinix-')); let rulesBefore = {}
const send = (method, params = {}, sessionId) => new Promise((ok, no) => { wants.set(++id, r => r.error ? no(Error(method + ': ' + r.error.message)) : ok(r.result)); ws.send(JSON.stringify({ id, method, params, sessionId })) })
async function person(width = 1200) { // a separate browser with its own cookies
  const { browserContextId } = await send('Target.createBrowserContext'), { targetId } = await send('Target.createTarget', { url: 'about:blank', browserContextId }), { sessionId: s } = await send('Target.attachToTarget', { targetId, flatten: true })
  const errors = [], posts = []; hear.set(s, m => { if (m.method === 'Runtime.exceptionThrown') errors.push(m.params.exceptionDetails.exception?.description); if (m.method === 'Runtime.consoleAPICalled' && m.params.type === 'error') errors.push(m.params.args.map(a => a.value ?? a.description).join(' ')); if (m.method === 'Network.requestWillBeSent' && m.params.request.method === 'POST') posts.push(m.params.request) })
  await send('Page.enable', {}, s); await send('Runtime.enable', {}, s); await send('Network.enable', {}, s); await send('Emulation.setDeviceMetricsOverride', { width, height: 820, deviceScaleFactor: 1, mobile: width < 600 }, s)
  const js = async x => { const r = await send('Runtime.evaluate', { expression: `(async()=>{${x}})()`, awaitPromise: true, returnByValue: true }, s); if (r.exceptionDetails) throw Error(r.exceptionDetails.exception?.description); return r.result.value }
  const until = async (x, what = x) => { for (let i = 0; i < 80; i++) { if (await js(`return !!(${x})`).catch(() => false)) return; await wait(100) } throw Error(`never happened: ${what}. Page says: ` + await js('return location.pathname+" "+document.body.innerText.slice(0,500)')) }
  const sees = t => until(`document.body.innerText.includes(${JSON.stringify(t)})`, 'text ' + t)
  return { js, until, sees, errors, posts,
    go: async p => { await send('Page.navigate', { url: site + p }, s); await wait(150); await until('document.readyState==="complete" && document.querySelector("h1") && Object.keys(document.querySelector("h1")).some(k=>k.startsWith("__react"))', 'loaded ' + p) },
    type: (sel, v) => js(`const e=document.querySelector(${JSON.stringify(sel)}),P=e.tagName==='SELECT'?HTMLSelectElement:HTMLInputElement;e.focus();Object.getOwnPropertyDescriptor(P.prototype,'value').set.call(e,${JSON.stringify(v)});e.dispatchEvent(new Event(e.tagName==='SELECT'?'change':'input',{bubbles:true}))`),
    click: t => js(`const b=[...document.querySelectorAll('button,a')].find(b=>b.offsetParent&&b.innerText.trim().startsWith(${JSON.stringify(t)}));if(!b)throw Error('no button '+${JSON.stringify(t)});b.click()`),
    cookies: async () => (await send('Network.getCookies', { urls: [site + '/', site + '/admin'] }, s)).cookies, setCookie: c => send('Network.setCookie', c, s),
    pic: async n => { if (!shots) return; mkdirSync(shots, { recursive: true }); await wait(250); writeFileSync(join(shots, n + '.png'), Buffer.from((await send('Page.captureScreenshot', { captureBeyondViewport: false }, s)).data, 'base64')) } }
}
const staleCookie = async p => { // makes the saved session look an hour old, without waiting an hour
  const parts = (await p.cookies()).filter(c => /^tx-/.test(c.name)).sort((a, b) => a.name.localeCompare(b.name, 'en', { numeric: true })), c = parts[0], s = JSON.parse(Buffer.from(parts.map(x => x.value).join('').replace('base64-', ''), 'base64url').toString())
  s.expires_at = Math.floor(Date.now() / 1000) - 10; const v = 'base64-' + Buffer.from(JSON.stringify(s)).toString('base64url')
  for (let i = 0; i < parts.length; i++) { const { size, session, expires, ...keep } = parts[i]; const n = Math.ceil(v.length / parts.length); await p.setCookie({ ...keep, expires, url: site + c.path, value: v.slice(i * n, (i + 1) * n) }) }
  return s.refresh_token
}
const tokenIn = async p => JSON.parse(Buffer.from((await p.cookies()).filter(c => /^tx-/.test(c.name)).sort((a, b) => a.name.localeCompare(b.name)).map(x => x.value).join('').replace('base64-', ''), 'base64url').toString()).refresh_token
let asha, boss, helper, guest, secret, forged
before(async () => {
  await fetch(site + '/help').catch(() => { throw Error('Start the shop first: npm run build, then npm start') })
  rulesBefore = JSON.parse(sql('select row_to_json(s) from public.shop_settings s'))
  const { data } = await db.auth.admin.createUser({ email: mail('boss'), email_confirm: true }); assert.ifError((await db.from('staff').insert({ user_id: data.user.id, email: mail('boss'), role: 'owner' })).error)
  chrome = spawn('/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', ['--headless=new', '--remote-debugging-port=9340', '--user-data-dir=' + prof, '--no-first-run'], { stdio: 'ignore' })
  let v; for (let i = 0; i < 60 && !v; i++) { await wait(150); v = await fetch('http://127.0.0.1:9340/json/version').then(r => r.json()).catch(() => null) }
  ws = new WebSocket(v.webSocketDebuggerUrl); await new Promise(r => ws.onopen = r); ws.onmessage = e => { const m = JSON.parse(e.data); if (m.id) wants.get(m.id)?.(m); else hear.get(m.sessionId)?.(m) }
  ;[asha, boss, helper] = await Promise.all([person(390), person(), person()])
})
after(async () => {
  ws?.close(); chrome?.kill(); await wait(400); rmSync(prof, { recursive: true, force: true, maxRetries: 5 })
  const r = rulesBefore; sql(`update public.shop_settings set name='${r.name}', whatsapp='${r.whatsapp}', free_shipping_from=${r.free_shipping_from}, shipping=${r.shipping}, cod_limit=${r.cod_limit}, prepaid_off=${r.prepaid_off}; set session_replication_role = replica; delete from public.staff where email like '%-${run}@test.example'; set session_replication_role = origin; delete from auth.users where email like '%-${run}@test.example'`)
})

test('customer: signs up with a code, wrong codes are refused', async () => {
  await asha.go('/account'); await asha.sees('Sign in'); await asha.pic('1-account'); await asha.type('input[type=email]', 'nonsense'); await asha.click('Send me a code'); await asha.sees('Check your email address.')
  await asha.type('input[type=email]', mail('asha').toUpperCase()); await asha.click('Send me a code'); await asha.sees('Check your email'); const c = await codeFor(mail('asha')); await asha.pic('2-code')
  await asha.type('input.code', wrong(c)); await asha.sees('wrong or too old'); await asha.type('input.code', c); await asha.sees('Your account'); await asha.sees('Custom requests')
  const k = (await asha.cookies()).filter(x => /^tx-/.test(x.name)); assert.ok(k.length && k.every(x => x.httpOnly && x.secure === live && x.sameSite === 'Lax' && x.name.startsWith('tx-shop'))); assert.equal(await asha.js('return document.cookie'), '')
})
test('customer: details are checked, saved and still there after a reload', async () => {
  await asha.click('Your details'); await asha.sees('House number'); await asha.type('[name=name]', 'Asha Rao'); await asha.type('[name=phone]', '12345'); await asha.click('Save'); await asha.sees('10-digit mobile')
  await asha.type('[name=phone]', '+91 98765 43210'); await asha.type('[name=line]', '12 Sample Road'); await asha.click('Save'); await asha.sees('Add your city'); await asha.type('[name=city]', 'Pune'); await asha.type('[name=pin]', '411001'); await asha.type('[name=state]', 'Maharashtra'); await asha.click('Save'); await asha.sees('Saved.'); await asha.pic('3-details')
  await asha.go('/help'); await asha.go('/account#details'); await asha.sees('House number'); assert.deepEqual(await asha.js('return ["name","phone","line","city","pin","state"].map(n=>document.querySelector(`[name=${n}]`).value)'), ['Asha Rao', '9876543210', '12 Sample Road', 'Pune', '411001', 'Maharashtra'])
})
test('customer: an old session renews itself without signing out', async () => {
  const old = await staleCookie(asha); await asha.go('/account'); await asha.sees('Custom requests'); assert.notEqual(await tokenIn(asha), old, 'was not renewed'); await asha.go('/account'); await asha.sees('Custom requests')
})
test('customer: a customer session does not open the admin', async () => { await asha.go('/admin/orders'); assert.equal(await asha.js('return location.pathname'), '/admin/login'); await asha.sees('Shop admin') })
test('admin: a stranger learns nothing', async () => {
  await helper.go('/admin/login'); await helper.type('input[type=email]', mail('stranger')); await helper.click('Send me a code'); await helper.sees('If this email has access'); await wait(700)
  assert.equal((await (await fetch(`http://localhost:54324/api/v1/search?query=to:${mail('stranger')}`)).json()).messages.length, 0); await helper.type('input.code', '123456'); await helper.sees('wrong or too old')
})
test('admin: owner sets up the second step', async () => {
  await boss.go('/admin'); assert.equal(await boss.js('return location.pathname'), '/admin/login'); await boss.pic('4-admin-login'); await boss.type('input[type=email]', mail('boss')); await boss.click('Send me a code'); await boss.sees('If this email has access'); await boss.type('input.code', await codeFor(mail('boss')))
  await boss.sees('Set up your second step'); await boss.until('document.querySelector(".qr img")?.naturalWidth>0', 'QR code'); await boss.pic('5-setup'); await boss.go('/admin/accounts'); assert.equal(await boss.js('return location.pathname'), '/admin/login', 'got in without the second step'); await boss.until('document.querySelector(".secret")')
  secret = await boss.js('return document.querySelector(".secret").textContent.replace(/\\s/g,"")'); await boss.type('input.code', wrong(totp(secret))); await boss.sees('not right'); await boss.type('input.code', totp(secret)); await boss.until('location.pathname==="/admin"'); await boss.sees('December so far'); await boss.pic('6-today')
  const k = (await boss.cookies()).filter(x => /^tx-/.test(x.name)); assert.ok(k.length && k.every(x => x.name.startsWith('tx-admin') && x.path === '/admin' && x.httpOnly && x.secure === live))
})
test('admin: a saved shop rule shows in the shop at once', async () => {
  await boss.go('/admin/settings'); await boss.type('[name=codLimit]', '-5'); await boss.click('Save'); await boss.sees('whole rupees'); await boss.type('[name=codLimit]', '1750'); await boss.type('[name=freeShippingFrom]', '1234'); await boss.click('Save'); await boss.sees('Saved. The shop uses this now.'); forged = boss.posts.at(-1)
  await asha.go('/help'); await asha.sees('₹1,234'); await asha.sees('₹1,750'); await asha.go('/product/gaja'); assert.ok((await asha.js('return document.body.textContent')).includes('₹1,234'))
})
test('admin: owner adds a helper, who sees only their part', async () => {
  await boss.type('.people input[name=email]', mail('helper')); await boss.type('.people form [name=role]', 'maker'); await boss.click('Add'); await boss.sees('Added.'); await boss.sees(mail('helper')); await boss.pic('7-settings')
  await helper.go('/admin/login'); await helper.type('input[type=email]', mail('helper')); await helper.click('Send me a code'); await helper.sees('If this email has access'); await helper.type('input.code', await codeFor(mail('helper'))); await helper.sees('Set up your second step'); await helper.until('document.querySelector(".secret")')
  await helper.type('input.code', totp(await helper.js('return document.querySelector(".secret").textContent.replace(/\\s/g,"")'))); await helper.until('location.pathname==="/admin/prints"'); assert.deepEqual(await helper.js('return [...document.querySelectorAll(".adm > nav a:not(.logo)")].map(a=>a.textContent.replace(/\\d+$/,""))'), ['Print queue', 'Stock', 'See the shop']); await helper.pic('8-helper')
  for (const p of ['', '/accounts', '/customers', '/settings', '/orders', '/products/new']) { await helper.go('/admin' + p); assert.equal(await helper.js('return location.pathname'), '/admin/prints', p + ' is open to a maker') }
})
test('forged requests to change shop rules are refused', async () => {
  const jar = async p => (await p.cookies()).map(c => `${c.name}=${c.value}`).join('; '), body = forged.postData.replace(/"codLimit":\d+/, '"codLimit":49999'), limit = () => sql('select cod_limit from public.shop_settings'); assert.ok(body.includes('49999'), body.slice(0, 200))
  for (const [cookie, origin] of [['', site], [await jar(asha), site], [await jar(helper), site], [await jar(boss), 'https://evil.example']]) { await fetch(site + '/admin/settings', { method: 'POST', body, redirect: 'manual', headers: { 'content-type': forged.headers['Content-Type'] ?? 'text/plain;charset=UTF-8', 'next-action': forged.headers['Next-Action'] ?? forged.headers['next-action'], accept: 'text/x-component', cookie, origin } }); assert.equal(limit(), '1750') }
  await fetch(site + '/admin/settings', { method: 'POST', body, headers: { 'content-type': forged.headers['Content-Type'] ?? 'text/plain;charset=UTF-8', 'next-action': forged.headers['Next-Action'] ?? forged.headers['next-action'], accept: 'text/x-component', cookie: await jar(boss), origin: site } }); assert.equal(limit(), '49999', 'the same request from the owner should work, or this test proves nothing')
  await boss.go('/admin/settings'); await boss.type('[name=codLimit]', String(rulesBefore.cod_limit)); await boss.type('[name=freeShippingFrom]', String(rulesBefore.free_shipping_from)); await boss.click('Save'); await boss.sees('Saved. The shop uses this now.') // through the form, so the shop's pages refresh too
  await asha.go('/help'); await asha.sees('₹' + rulesBefore.cod_limit.toLocaleString('en-IN'))
})
test('admin: switching a helper off locks them out on their next click', async () => {
  await boss.go('/admin/settings'); await boss.js(`[...document.querySelectorAll('.people li')].find(l=>l.textContent.includes(${JSON.stringify(mail('helper'))})).querySelector('.link').click()`); await boss.sees('Switched off. They are signed out now.'); await helper.go('/admin/stock'); assert.equal(await helper.js('return location.pathname'), '/admin/login'); await helper.sees('First your email')
})
test('admin: an old session renews, and signing out really ends it', async () => {
  await staleCookie(boss); await boss.go('/admin/customers'); assert.equal(await boss.js('return location.pathname'), '/admin/customers'); const kept = await boss.cookies(); await boss.click('Sign out'); await boss.until('location.pathname==="/admin/login"'); await boss.sees('First your email'); assert.equal((await boss.cookies()).filter(c => /^tx-/.test(c.name)).length, 0)
  for (const { size, session, ...c } of kept) await boss.setCookie({ ...c, url: site + c.path }); await boss.go('/admin/customers'); assert.equal(await boss.js('return location.pathname'), '/admin/login', 'a copied cookie still works after sign out')
})
test('guest: buys without an account', async () => {
  const p = guest = await person(390); await p.go('/product/ashta'); await p.click('Add to bag'); await p.until('document.querySelector(".bagbtn").textContent.trim()==="1"', 'bag shows 1'); await p.go('/bag'); await p.until('document.querySelectorAll(".bagline").length===1', 'one line in the bag'); await p.go('/checkout')
  await p.until('document.querySelector("button[form=pay]")'); await p.click('Pay ₹'); await p.sees('Check your email address.')
  for (const [k, v] of Object.entries({ email: 't@example.com', phone: '9876543210', name: 'Test', pin: '411001', address: '12 Sample Road', city: 'Pune', state: 'Maharashtra' })) await p.type(`[name=${k}]`, v)
  await p.click('Pay ₹'); await p.until('location.pathname==="/order"'); await p.sees('TX1042'); assert.equal(await p.js('return document.querySelector(".bagbtn").textContent.trim()'), '0'); await p.go('/account'); await p.sees('Send me a code'); await p.pic('9-guest-order')
})
test('guessing codes is stopped after 6 tries, even with the right code', async () => {
  const p = await person(); await p.go('/account'); await p.type('input[type=email]', mail('target')); await p.click('Send me a code'); await p.sees('Check your email'); const c = await codeFor(mail('target'))
  for (let i = 0; i < 6; i++) { await p.type('input.code', String((Number(c) + 7 + i) % 1e6).padStart(6, '0')); await p.until('document.querySelector(".err") && document.querySelector("input.code").value===""') ; await wait(60) } await p.type('input.code', c); await p.sees('Too many tries')
})
test('customer: signs out; no page errors anywhere', async () => {
  await asha.go('/account#details'); await asha.sees('Sign out'); await asha.click('Sign out'); await asha.sees('Send me a code'); assert.equal((await asha.cookies()).filter(c => /^tx-/.test(c.name)).length, 0); assert.deepEqual([...asha.errors, ...boss.errors, ...helper.errors, ...guest.errors], [])
})
