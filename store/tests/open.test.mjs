/* npm run test:open   The shop as it will be on opening day. scripts/open.mjs builds that copy and starts this. */
import { unbook } from './books.mjs'
import assert from 'node:assert/strict'
import { after, before, test } from 'node:test'
import { createClient } from '@supabase/supabase-js'
import { closeChrome, codeFor, mail, openChrome, person, run, site, sql } from './browser.mjs'
if (!process.env.FORGOT) throw Error('Start this with: npm run test:open')
const db = createClient(process.env.SUPABASE_URL, process.env.SUPABASE_PUBLISHABLE_KEY), n = parseInt(run, 16), un = s => s.replace(/&amp;/g, '&').replace(/&#x27;/g, "'").replace(/&quot;/g, '"').replace(/&lt;/g, '<').replace(/&gt;/g, '>')
const read = async path => { const r = await fetch(site + path), html = await r.text(), one = re => un(html.match(re)?.[1] ?? ''); return { status: r.status, html, title: one(/<title>(.*?)<\/title>/), say: one(/<meta name="description" content="(.*?)"/), robots: one(/<meta name="robots" content="(.*?)"/), home: one(/<link rel="canonical" href="(.*?)"/), pic: one(/<meta property="og:image" content="(.*?)"/), h1: (html.match(/<h1[ >]/g) ?? []).length, facts: [...html.matchAll(/<script type="application\/ld\+json">(.*?)<\/script>/gs)].flatMap(m => JSON.parse(m[1])['@graph']) } }
const inBag = (p, slug) => p.js(`localStorage.setItem('twinix-1', JSON.stringify({ bag: [{ slug: '${slug}', colour: 'neel', size: 0, mat: 'pla', qty: 1 }] }))`), fill = async (p, i) => { for (const [k, v] of Object.entries({ email: mail('open' + i), phone: `7${i}${String(n % 1e8).padStart(8, '0')}`, name: 'Open Test', pin: '462001', address: '12 Sample Road', city: 'Bhopal', state: 'Madhya Pradesh' })) await p.type(`[name=${k}]`, v); await p.js(`[...document.querySelectorAll('[name=pay]')][1].click()`) }
const orders = i => Number(sql(`select count(*) from public.orders where email = '${mail('open' + i)}'`)); let p, q, live
before(async () => { live = (await db.from('products').select('slug, name, cat, price, hidden:live').eq('live', true)).data; await openChrome(); [p, q] = await Promise.all([person(390), person()]) })
after(async () => { await closeChrome(); unbook(sql, run); sql(`delete from public.orders where email like '%-${run}@test.example'; delete from auth.users where email like '%-${run}@test.example'`) })

test('Google gets the list of pages, and only the public ones', async () => {
  const robots = await (await fetch(site + '/robots.txt')).text(); assert.match(robots, new RegExp(`Sitemap: ${site}/sitemap.xml`)); assert.match(robots, /Disallow: \/admin/)
  const map = [...(await (await fetch(site + '/sitemap.xml')).text()).matchAll(/<loc>(.*?)<\/loc>/g)].map(m => un(m[1])); assert.equal(new Set(map).size, map.length); for (const x of live) assert.ok(map.includes(`${site}/product/${x.slug}`), x.slug)
  for (const x of map) assert.ok(!/bag|checkout|account|order|request|admin|invoice/.test(x.replace(site, '')), x); const pages = await Promise.all(map.map(u => read(u.replace(site, '') || '/')))
  for (const [i, r] of pages.entries()) { const u = map[i]; assert.equal(r.status, 200, u); assert.match(r.robots, /^index, follow/, u); assert.equal(r.home.replace(/\/$/, ''), u.replace(/\/$/, ''), 'its own address on ' + u); assert.equal(r.h1, 1, u + ' has ' + r.h1 + ' h1'); assert.ok(r.title.length > 10 && r.title.length <= 70, `${r.title.length} letters: ${r.title}`); assert.ok(r.say.length >= 60 && r.say.length <= 175, `${u} ${r.say.length} letters: ${r.say}`); assert.equal((await fetch(r.pic)).status, 200, 'picture of ' + u); assert.match(r.html, /only-a-test/, 'Search Console tag') }
  for (const k of ['title', 'say']) assert.equal(new Set(pages.map(r => r[k])).size, pages.length, 'two pages share a ' + k)
})
test('what Google reads about a product is what the page says', async () => {
  const x = live.find(l => l.slug === 'gaja') ?? live[0], r = await read('/product/' + x.slug), it = r.facts.find(f => f['@type'] === 'Product'), o = it.offers
  assert.equal(o.price, x.price); assert.equal(o.priceCurrency, 'INR'); assert.ok(it.name.startsWith(x.name)); assert.ok(it.image.length >= 2 && it.image.every(u => u.startsWith(site))); for (const u of it.image) assert.equal((await fetch(u)).status, 200, u)
  assert.equal(o.shippingDetails.shippingDestination.addressCountry, 'IN'); assert.ok(r.facts.some(f => f['@type'] === 'BreadcrumbList' && f.itemListElement.length === 3)); assert.ok((await read('/')).facts.some(f => f['@type'] === 'OnlineStore'))
  if (!Number(sql(`select count(*) from public.reviews r join public.products p on p.id = r.product_id where p.slug = '${x.slug}'`))) assert.equal(it.aggregateRating, undefined, 'stars nobody gave')
})
test('private pages stay out of Google', async () => { for (const x of ['/bag', '/checkout', '/account', '/order', '/request', '/invoice']) assert.match((await read(x)).robots, /noindex/, x) })
test('nothing says "sample" or "being built" any more', async () => {
  for (const x of ['/', '/shop', '/product/gaja', '/custom', '/bulk', '/help', '/order', '/request', '/bag', '/checkout', '/account']) { await p.go(x); const t = await p.js('return document.body.innerText'); for (const no of [/still being built/i, /example until/i, /draft rules/i, /sample order/i, /TX1038/, /practice/i, /pretend/i, /test mode/i, /are samples/i, /\[your|\[name/i]) assert.ok(!no.test(t), `${x} still says ${no}`) }
  await p.go('/product/gaja'); await p.type('#pin', '462001'); await p.click('Check'); await p.sees('Reaches 462001'); assert.ok(!(await p.js('return document.body.innerText')).includes('Shiprocket')); await p.go('/order#TX1038'); await p.sees('That link does not open')
})
test('the robot check lets people through without a word', async () => {
  await q.go('/help'); await inBag(q, 'gaja'); await q.go('/checkout'); await q.until('document.querySelector("form#pay")'); await fill(q, 1); await q.click('Place order'); await q.until('location.pathname==="/order"', 'ordered with the robot check on'); assert.equal(orders(1), 1)
  await q.go('/account'); await q.type('input[type=email]', mail('openasha')); await q.click('Send me a code'); await q.sees('Check your email'); await q.type('input.code', await codeFor(mail('openasha'))); await q.sees('Your account')
})
test('without the check nothing goes through, and the person hears what to do', async () => {
  await p.cdp('Network.setBlockedURLs', { urls: ['*challenges.cloudflare.com*'] }); await inBag(p, 'gaja'); await p.go('/checkout'); await p.until('document.querySelector("form#pay")'); await fill(p, 2); await p.click('Place order'); await p.sees('We could not check that you are a person'); assert.equal(orders(2), 0); p.errors.length = 0
  await p.go('/account'); await p.type('input[type=email]', mail('nobody')); await p.click('Send me a code'); await p.sees('We could not check that you are a person'); await p.cdp('Network.setBlockedURLs', { urls: [] }); p.errors.length = 0
})
test('an open shop never takes test payments', async () => {
  const html = await (await fetch(process.env.FORGOT + '/checkout')).text(); assert.ok(!html.includes('rzp_test_forgotten')); await q.cdp('Page.navigate', { url: process.env.FORGOT + '/checkout' }); await q.until('location.port==="5197" && document.querySelector("h1")'); await q.js(`localStorage.setItem('twinix-1', JSON.stringify({ bag: [{ slug: 'gaja', colour: 'neel', size: 0, mat: 'pla', qty: 1 }] })); location.reload()`); await q.until('document.querySelector("form#pay") && document.querySelectorAll("[name=pay]").length===2'); assert.equal(await q.js('return document.querySelectorAll("[name=pay]")[0].disabled'), true, 'paying online with test keys is possible')
})
test('no page errors, and our own rules refuse nothing we need', () => assert.deepEqual([...p.errors, ...q.errors], []))
