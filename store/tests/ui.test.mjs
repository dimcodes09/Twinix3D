/* Small comforts that are easy to break without noticing. */
import { test, before, after } from 'node:test'
import assert from 'node:assert/strict'
const { openChrome, closeChrome, person } = await import('./browser.mjs')
let phone, laptop
before(async () => { await openChrome(); [phone, laptop] = await Promise.all([person(390), person(1200)]) }); after(closeChrome)
const away = 'document.querySelector(".chat").classList.contains("away")', to = (who, y) => who.js(`scrollTo(0, ${y})`)

test('on a phone the chat button steps aside while scrolling down, and comes back', async () => {
  await phone.go('/shop'); assert.equal(await phone.js(`return ${away}`), false); await to(phone, 500); await phone.until(away, 'hidden while going down')
  await to(phone, 300); await phone.until(`!${away}`, 'back when going up'); await to(phone, 700); await phone.until(away); await to(phone, 99999); await phone.until(`!${away}`, 'there at the end of the page')
})
test('on a phone it leaves while you type, on a laptop it stays', async () => {
  await phone.go('/bulk'); await phone.js('document.querySelector("[name=name]").focus()'); await phone.until(away, 'hidden while typing')
  await laptop.go('/shop'); await to(laptop, 500); await new Promise(r => setTimeout(r, 300)); assert.equal(await laptop.js(`return ${away}`), false)
})
test('checkout fills in the state when we deliver in only one', async () => {
  await phone.go('/product/gaja'); await phone.click('Add to bag'); await phone.until('document.querySelector(".bagbtn").textContent.trim()==="1"'); await phone.go('/checkout'); await phone.until('document.querySelector("[name=state]")')
  const [value, choices] = await phone.js('const s=document.querySelector("[name=state]");return [s.value,[...s.options].filter(o=>!o.disabled).map(o=>o.value)]'); assert.equal(value, choices.length === 1 ? choices[0] : '')
})
test('a weak phone gets fewer dots instead of fewer frames, a good one stays sharp', async () => {
  Object.assign(globalThis, { matchMedia: () => ({ matches: false }), innerWidth: 390, document: { hidden: false, addEventListener() {} } })
  const { loop } = await import('../lib/three/kit.js'), sharp = gap => { let tick, r = 1.6, n = performance.now(); loop({ getPixelRatio: () => r, setPixelRatio: v => { r = v }, setAnimationLoop: f => { tick = f } }, () => {}); for (let i = 0; i < 600; i++) tick(n += gap(r, i)); return +r.toFixed(2) }
  assert.equal(sharp(() => 16.7), 1.6); assert.equal(sharp((r, i) => i % 9 ? 16.7 : 90), 1.6, 'a few bumps while loading'); assert.equal(sharp(r => Math.max(16.7, 45 * (r / 1.6) ** 2)), 1.12); assert.equal(sharp(() => 33.3), 1.6, 'a phone saving battery')
})
test('with paying online switched on, nobody is sent to WhatsApp to order', async () => {
  await phone.go('/product/gaja'); assert.equal(await phone.js('return document.querySelectorAll(".orwa").length'), 0); await phone.go('/bag'); await phone.sees('To pay'); assert.equal(await phone.js('return document.querySelectorAll(".orwa").length'), 0); await phone.sees('Checkout')
})
test('no page errors', () => assert.deepEqual([...phone.errors, ...laptop.errors], []))
