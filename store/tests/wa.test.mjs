/* npm run test:wa   The shop before paying online is switched on: people order on WhatsApp, with the order already written. */
import { after, before, test } from 'node:test'
import assert from 'node:assert/strict'
import { createHash, randomBytes } from 'node:crypto'
import { closeChrome, openChrome, person, wait } from './browser.mjs'
import { all, clean, good, json, run, signedIn, someone, sql } from './db.mjs'
let p, rules, owner; const A = '.orwa a', said = (sel = A) => p.js(`const a=document.querySelector(${JSON.stringify(sel)});return a&&{to:a.href.split('?')[0],text:new URL(a.href).searchParams.get('text'),tab:a.target}`), inr = n => '₹' + n.toLocaleString('en-IN')
before(async () => { rules = json('select * from public.shop_settings')[0]; assert.ok(rules.whatsapp, 'the practice shop needs a WhatsApp number in Settings'); owner = await signedIn('wa', 'owner'); await openChrome(); p = await person(390) })
after(async () => { await closeChrome(); sql(`set session_replication_role = replica; create temp table g as select id from public.quote_requests where email like '%-${run}@test.example'; create temp table q as select id from public.quotes where request_id in (select id from g); delete from public.quote_costs where quote_id in (select id from q); delete from public.emails where request_id in (select id from g); delete from public.quote_messages where request_id in (select id from g); delete from public.quotes where id in (select id from q); delete from public.quote_requests where id in (select id from g)`); clean() })

test('the product page writes what was chosen', async () => {
  await p.go('/product/gaja'); let m = await said(); assert.equal(m.to, 'https://wa.me/' + rules.whatsapp); assert.equal(m.tab, '_blank'); assert.match(m.text, /^Hi .+, I would like to order:\n1 × Gaja \(.+\), Mango, regular, 11 cm, PLA: ₹899\nTotal with delivery: ₹/)
  assert.ok(m.text.includes(inr(899 + (899 < rules.free_shipping_from ? rules.shipping : 0))), m.text)
  await p.js(`document.querySelector('.spool[aria-label=Rani]').click()`); await wait(60); await p.js(`[...document.querySelectorAll('.opt')].find(b=>b.textContent.startsWith('Large')).click()`); await wait(60); await p.js(`document.querySelector('[aria-label="One more"]').click()`); await p.type('#pin', '462001'); await p.click('Check'); await wait(200)
  m = await said(); assert.match(m.text, /\n2 × Gaja \(.+\), Rani, large, 16 cm, PLA: ₹2,698\nPincode: 462001\n/)
  await p.type('#pin', '12'); assert.ok(!(await said()).text.includes('Pincode'), 'half a pincode')
})
test('the bag offers cash and WhatsApp, without the discount for paying online', async () => {
  await p.go('/product/gaja'); await p.click('Add to bag'); await p.until('document.querySelector(".bagbtn").textContent.trim()==="1"'); await p.go('/bag'); await p.sees('To pay')
  assert.equal(await p.js('return document.body.innerText.includes("off for paying online")'), false); assert.equal(await p.js('return document.querySelector(".sum a.btn[href$=checkout]").textContent'), 'Cash on delivery'); const shown = await p.js('return document.querySelector(".tot dd").textContent'); assert.ok((await said()).text.includes('Total with delivery: ' + shown), shown)
  await p.go('/checkout'); await p.sees('Opens soon'); await p.sees('Place order'); assert.ok((await said()).text.includes(shown))
})
test('above the limit for cash only WhatsApp is left', async () => {
  await p.go('/bag'); await p.sees('To pay'); for (let i = 0; i < Math.ceil(rules.cod_limit / 899); i++) { await p.js(`document.querySelector('[aria-label="One more"]').click()`); await wait(60) }
  await p.sees('we agree how you pay'); assert.equal(await p.js('return document.querySelector(".sum a.btn[href$=checkout]")'), null); await p.go('/checkout'); await p.until(`document.querySelector('.orwa a')`); assert.equal(await p.js('return [...document.querySelectorAll("button")].some(b=>b.textContent==="Place order")'), false)
})
test('a price for a request is accepted on WhatsApp', async () => {
  const key = randomBytes(16).toString('hex'), r = good(await all.rpc('add_request', { p: { key_hash: createHash('sha256').update(key).digest('hex'), request: 'r', user_id: null, slug: 'gaja', title: '', colour: 'neel', exact: '', mat: 'pla', size: 0, size_name: '', scale: 100, grams: 0, qty: 30, needed_by: null, notes: '', name: 'Test Buyer', pin: '462001', company: '', gstin: '', files: [], ...someone() } }))
  good(await owner.rpc('send_quote', { p: { no: r.no, from: 'new', seen: 0, title: 'Gaja', colour: 'neel', mat: 'pla', size_name: 'Regular', qty: 30, each: 800, shipping: 0, days: 5, hold: 7, say: '', cost: 100, files: [], key_hash: '' } }))
  await p.go(`/request#${r.no}.${key}`); await p.sees('Your price is ready.'); const m = await said('a.btn[href*="wa.me"]'); assert.match(m.text, new RegExp(`I accept your price for request ${r.no}: Gaja, 30 pieces, ₹24,000 with delivery`)); assert.equal(await p.js('return document.body.innerText.includes("Accept and pay")'), false)
})
test('no page errors', () => assert.deepEqual(p.errors, []))
