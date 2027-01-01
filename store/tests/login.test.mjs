/* npm run test:login   (needs "npm run db", then "npm run build" and "npm start")
   Goes through sign-in, account and admin in a real Chrome, like a customer, an owner and a staff member would. */
import { unbook } from './books.mjs'
import assert from 'node:assert/strict'
import { after, before, test } from 'node:test'
import { createClient } from '@supabase/supabase-js'
import { closeChrome, codeFor, mail, openChrome, person, run, site, sql, wait } from './browser.mjs'
const live = !process.env.DEV, db = createClient(process.env.SUPABASE_URL, process.env.SUPABASE_SECRET_KEY, { auth: { persistSession: false } }); let rulesBefore = {}
const wrong = (c, by = 1) => String((Number(c) + by) % 10 ** c.length).padStart(c.length, '0')
const staleCookie = async p => { // makes the saved session look an hour old, without waiting an hour
  const parts = (await p.cookies()).filter(c => /^tx-/.test(c.name)).sort((a, b) => a.name.localeCompare(b.name, 'en', { numeric: true })), c = parts[0], s = JSON.parse(Buffer.from(parts.map(x => x.value).join('').replace('base64-', ''), 'base64url').toString())
  s.expires_at = Math.floor(Date.now() / 1000) - 10; const v = 'base64-' + Buffer.from(JSON.stringify(s)).toString('base64url')
  for (let i = 0; i < parts.length; i++) { const { size, session, expires, ...keep } = parts[i]; const n = Math.ceil(v.length / parts.length); await p.setCookie({ ...keep, expires, url: site + c.path, value: v.slice(i * n, (i + 1) * n) }) }
  return s.refresh_token
}
const tokenIn = async p => JSON.parse(Buffer.from((await p.cookies()).filter(c => /^tx-/.test(c.name)).sort((a, b) => a.name.localeCompare(b.name)).map(x => x.value).join('').replace('base64-', ''), 'base64url').toString()).refresh_token
let asha, boss, helper, guest, forged
before(async () => {
  rulesBefore = JSON.parse(sql('select row_to_json(s) from public.shop_settings s'))
  const { data } = await db.auth.admin.createUser({ email: mail('boss'), email_confirm: true }); assert.ifError((await db.from('staff').insert({ user_id: data.user.id, email: mail('boss'), role: 'owner' })).error)
  await openChrome()
  ;[asha, boss, helper] = await Promise.all([person(390), person(), person()])
})
after(async () => {
  await closeChrome()
  const r = rulesBefore; unbook(sql, run); sql(`update public.shop_settings set name='${r.name}', whatsapp='${r.whatsapp}', free_shipping_from=${r.free_shipping_from}, shipping=${r.shipping}, cod_limit=${r.cod_limit}, prepaid_off=${r.prepaid_off}; select private.put_back(id) from public.orders where email = '${mail('guest')}'; delete from public.orders where email = '${mail('guest')}'; set session_replication_role = replica; delete from public.staff where email like '%-${run}@test.example'; set session_replication_role = origin; delete from auth.users where email like '%-${run}@test.example'`)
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
  assert.equal((await (await fetch(`http://localhost:54324/api/v1/search?query=to:${mail('stranger')}`)).json()).messages.length, 0); await helper.type('input.code', '12345678'); await helper.sees('wrong or too old')
})
test('admin: the owner gets in with the emailed code', async () => {
  await boss.go('/admin'); assert.equal(await boss.js('return location.pathname'), '/admin/login'); await boss.pic('4-admin-login'); await boss.type('input[type=email]', mail('boss')); await boss.click('Send me a code'); await boss.sees('If this email has access'); const c = await codeFor(mail('boss')); await boss.pic('5-code'); await boss.type('input.code', wrong(c)); await boss.sees('wrong or too old'); await boss.go('/admin/accounts'); assert.equal(await boss.js('return location.pathname'), '/admin/login', 'got in without the code')
  await boss.click('I already have a code'); await boss.sees('First your email'); await boss.type('input[type=email]', mail('boss')); await boss.click('I already have a code'); await boss.type('input.code', c); await boss.until('location.pathname==="/admin"'); await boss.sees('so far'); await boss.pic('6-today')
  const k = (await boss.cookies()).filter(x => /^tx-/.test(x.name)); assert.ok(k.length && k.every(x => x.name.startsWith('tx-admin') && x.path === '/admin' && x.httpOnly && x.secure === live)); assert.equal(sql(`select string_agg(action, ', ' order by id) from public.audit_log where actor_email = '${mail('boss')}' and action like '%sign%'`), 'wrong sign-in code, signed in')
})
test('admin: the owner’s code used in the shop opens only a customer account', async () => {
  const p = await person(); sql(`delete from auth.one_time_tokens where user_id = (select id from auth.users where email = '${mail('boss')}')`); const { data } = await db.auth.admin.generateLink({ type: 'magiclink', email: mail('boss') })
  await p.go('/account'); await p.type('input[type=email]', mail('boss')); await p.click('I already have a code'); await p.type('input.code', data.properties.email_otp); await p.sees('Your account')
  const jar = (await p.cookies()).filter(c => /^tx-shop/.test(c.name)); assert.ok(jar.length); for (const { size, session, ...c } of jar) await p.setCookie({ ...c, name: c.name.replace('tx-shop', 'tx-admin'), path: '/admin', url: site + '/admin' }); await p.go('/admin/customers'); assert.equal(await p.js('return location.pathname'), '/admin/login', 'a customer cookie, renamed, opened the admin')
})
test('admin: a saved shop rule shows in the shop at once', async () => {
  await boss.go('/admin/settings'); await boss.type('[name=codLimit]', '-5'); await boss.click('Save'); await boss.sees('whole rupees'); await boss.type('[name=codLimit]', '1750'); await boss.type('[name=freeShippingFrom]', '1234'); await boss.click('Save'); await boss.sees('Saved. The shop uses this now.'); forged = boss.posts.at(-1)
  await asha.go('/help'); await asha.sees('₹1,234'); await asha.sees('₹1,750'); await asha.go('/product/gaja'); assert.ok((await asha.js('return document.body.textContent')).includes('₹1,234'))
})
test('admin: owner adds a helper, who sees only their part', async () => {
  await boss.type('.people input[name=email]', mail('helper')); await boss.type('.people form [name=role]', 'maker'); await boss.click('Add'); await boss.sees('Added.'); await boss.sees(mail('helper')); assert.ok((await boss.js('return document.querySelector(".invite textarea").value')).includes(site + '/admin\n2. Sign in with ' + mail('helper')), 'the invitation'); await boss.sees('runs only on this computer'); await boss.pic('7-settings')
  await helper.go('/admin/login'); await helper.type('input[type=email]', mail('helper')); await helper.click('Send me a code'); await helper.sees('If this email has access'); await helper.type('input.code', await codeFor(mail('helper'))); await helper.until('location.pathname==="/admin/prints"'); assert.deepEqual(await helper.js('return [...document.querySelectorAll(".adm > nav a:not(.logo)")].map(a=>a.textContent.replace(/\\d+$/,""))'), ['Print queue', 'Stock', 'See the shop']); await helper.pic('8-helper')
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
  await boss.go('/admin/settings'); await boss.js(`[...document.querySelectorAll('.people li')].find(l=>l.textContent.includes(${JSON.stringify(mail('helper'))})).querySelector('.link').click()`); await boss.sees('Switched off. They are signed out now.'); await helper.go('/admin/stock'); assert.equal(await helper.js('return location.pathname'), '/admin/login'); await helper.sees('We email you a code')
})
test('admin: an old session renews, and signing out really ends it', async () => {
  await staleCookie(boss); await boss.go('/admin/customers'); assert.equal(await boss.js('return location.pathname'), '/admin/customers'); const kept = await boss.cookies(); await boss.click('Sign out'); await boss.until('location.pathname==="/admin/login"'); await boss.sees('We email you a code'); assert.equal((await boss.cookies()).filter(c => /^tx-/.test(c.name)).length, 0)
  for (const { size, session, ...c } of kept) await boss.setCookie({ ...c, url: site + c.path }); await boss.go('/admin/customers'); assert.equal(await boss.js('return location.pathname'), '/admin/login', 'a copied cookie still works after sign out')
})
test('guest: buys without an account', async () => {
  const p = guest = await person(390); await p.go('/product/ashta'); await p.click('Add to bag'); await p.until('document.querySelector(".bagbtn").textContent.trim()==="1"', 'bag shows 1'); await p.go('/bag'); await p.until('document.querySelectorAll(".bagline").length===1', 'one line in the bag'); await p.go('/checkout')
  await p.until('document.querySelector("button[form=pay]")'); await p.click('Pay ₹'); await p.sees('Check your email address.')
  for (const [k, v] of Object.entries({ email: mail('guest'), phone: '70' + String(parseInt(run, 16) % 1e8).padStart(8, '0'), name: 'Test', pin: '462001', address: '12 Sample Road', city: 'Bhopal', state: 'Madhya Pradesh' })) await p.type(`[name=${k}]`, v)
  await p.js(`[...document.querySelectorAll('[name=pay]')][1].click()`); await p.click('Place order'); await p.until('location.pathname==="/order"'); await p.sees('Pay ₹'); await p.sees('We contact you to confirm'); assert.equal(await p.js('return document.querySelector(".bagbtn").textContent.trim()'), '0'); await p.go('/account'); await p.sees('Send me a code'); await p.pic('9-guest-order')
})
test('guessing codes is stopped after 6 tries, even with the right code', async () => {
  const p = await person(); await p.go('/account'); await p.type('input[type=email]', mail('target')); await p.click('Send me a code'); await p.sees('Check your email'); const c = await codeFor(mail('target'))
  for (let i = 0; i < 6; i++) { await p.type('input.code', wrong(c, 7 + i)); await p.until('document.querySelector(".err") && document.querySelector("input.code").value===""') ; await wait(60) } await p.type('input.code', c); await p.sees('Too many tries')
})
test('customer: signs out; no page errors anywhere', async () => {
  await asha.go('/account#details'); await asha.sees('Sign out'); await asha.click('Sign out'); await asha.sees('Send me a code'); assert.equal((await asha.cookies()).filter(c => /^tx-/.test(c.name)).length, 0); assert.deepEqual([...asha.errors, ...boss.errors, ...helper.errors, ...guest.errors], [])
})
