/* npm run test:orders
   Orders, coupons, held stock and payments, straight at the local database: sums, races for the last piece, late and double payments, and who may see what. */
import { unbook } from './books.mjs'
import assert from 'node:assert/strict'
import { createHash, createHmac, randomBytes, randomUUID } from 'node:crypto'
import { execFileSync } from 'node:child_process'
import { after, before, test } from 'node:test'
import { createClient } from '@supabase/supabase-js'
const { SUPABASE_URL: url, SUPABASE_PUBLISHABLE_KEY: pub, SUPABASE_SECRET_KEY: secret } = process.env
if (!/127\.0\.0\.1|localhost/.test(url)) throw Error('Only run this on the local database.')
const run = randomUUID().slice(0, 6), mail = n => `${n}-${run}@test.example`, make = (key = pub) => createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } }), all = make(secret)
const sql = q => execFileSync('docker', ['exec', '-i', 'supabase_db_twinix', 'psql', '-U', 'postgres', '-qAt', '-v', 'ON_ERROR_STOP=1', '-c', q], { encoding: 'utf8' }).trim()
const totp = b32 => { const bits = [...b32.replace(/=+$/, '')].map(c => 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567'.indexOf(c).toString(2).padStart(5, '0')).join(''), n = Buffer.alloc(8); n.writeBigUInt64BE(BigInt(Math.floor(Date.now() / 30000))); const h = createHmac('sha1', Buffer.from(bits.match(/.{8}/g).map(b => parseInt(b, 2)))).update(n).digest(); return String((h.readUInt32BE(h[19] & 15) & 0x7fffffff) % 1e6).padStart(6, '0') }
async function signedIn(name, role) {
  const { data, error } = await all.auth.admin.generateLink({ type: 'magiclink', email: mail(name) }); assert.ifError(error)
  const db = make(), r = await db.auth.verifyOtp({ email: mail(name), token: data.properties.email_otp, type: 'email' }); assert.ifError(r.error); db.id = r.data.user.id
  if (role) { assert.ifError((await all.from('staff').insert({ user_id: db.id, email: mail(name), role })).error); const f = await db.auth.mfa.enroll({ factorType: 'totp', friendlyName: 'a' }); assert.ifError((await db.auth.mfa.challengeAndVerify({ factorId: f.data.id, code: totp(f.data.totp.secret) })).error) }
  return db
}
const nothing = r => assert.ok(r.error || !r.data?.length, 'got data: ' + JSON.stringify(r.data)), key = () => createHash('sha256').update(randomBytes(9)).digest('hex')
let who = 0; const someone = () => { const n = String(++who).padStart(4, '0'); return { email: mail('c' + n), phone: '9' + String(parseInt(run, 16) % 1e5).padStart(5, '0') + n } }
let rules; const line = (p, o = {}) => ({ slug: p.slug, colour: 'neel', size: 0, mat: 'pla', qty: 1, ...o })
/* the sum by hand, in plain steps, so it does not copy the database's own */
const sum = (items, pct, pay) => { const off = Math.round(items * pct / 100), left = items - off, pre = pay === 'online' ? Math.round(left * rules.prepaid_off / 100) : 0; return left - pre + (left >= rules.free_shipping_from ? 0 : rules.shipping) }
const order = (lines, total, o = {}) => all.rpc('place_order', { p: { key_hash: key(), prev: '', request: 'r', user_id: null, pay: 'online', coupon: '', total, lines, name: 'Test Person', line: '12 Sample Road', city: 'Pune', state: 'Maharashtra', pin: '411001', gstin: '', ...someone(), ...o } })
const good = async (...a) => { const r = await order(...a); assert.ifError(r.error); return r.data }, bad = async (say, ...a) => { const r = await order(...a); assert.equal(r.error?.message, say) }
const thing = async (name, o = {}, qty = null) => { const id = randomUUID(), { stock, ...x } = o; const r = await owner.rpc('save_product', { p: { id, live: true, name, what: 'Order test ' + run, about: '', cat: 'Desk', price: 500, was: null, tag: null, hero: false, to_order: true, days: 4, grams: 100, hours: 10, colour: 'neel', light: false, plant: false, sizes: [{ name: 'Regular', mm: 100, add: 0 }, { name: 'Large', mm: 200, add: 250 }], materials: [{ id: 'pla', add: 0 }, { id: 'resin', add: 99 }], theme: null, shot: '/shots/gaja', model: null, photos: [], ...x }, private_part: { cost: null, original: null, original_name: null }, stock: qty === null ? null : [{ colour: 'neel', size: 0, mat: 'pla', qty }], seen: null }); assert.ifError(r.error); return { id, slug: r.data } }
const left = p => Number(sql(`select coalesce(sum(qty), 0) from public.product_stock where product_id = '${p.id}'`)), of = no => JSON.parse(sql(`select row_to_json(x) from (select o.*, (select json_agg(i order by n) from order_items i where i.order_id = o.id) lines, (select json_agg(c.cost order by n) from order_costs c where c.order_id = o.id) costs, (select coalesce(json_agg(say order by f.id), '[]') from order_flags f where f.order_id = o.id) flags, (select count(*) from payments p where p.order_id = o.id) pays from orders o where no = '${no}') x`))
const rz = async o => { const id = 'order_' + randomBytes(7).toString('hex'); assert.ifError((await all.from('orders').update({ rz_order: id }).eq('id', o.id)).error); return id }, pay = (r, rupees, id = 'pay_' + randomBytes(7).toString('hex')) => all.rpc('record_payment', { p_rz_order: r, p_payment: id, p_amount: rupees * 100, p_method: 'upi' })
const lapse = no => sql(`update public.orders set hold_until = now() - interval '1 second' where no = '${no}'; select private.let_go()`)
let anon, asha, ravi, owner, packer, maker, a, b
before(async () => {
  anon = make(); [asha, ravi, owner, packer, maker] = await Promise.all([signedIn('asha'), signedIn('ravi'), signedIn('owner', 'owner'), signedIn('packer', 'packer'), signedIn('maker', 'maker')])
  rules = (await anon.from('shop_settings').select('*').single()).data; a = await thing('OrdA', {}, 5); b = await thing('OrdB', { price: 333, to_order: false }, 3)
})
after(() => unbook(sql, run) + sql(`delete from public.refunds where order_id in (select id from public.orders where email like '%-${run}@test.example'); delete from public.payments where order_id in (select id from public.orders where email like '%-${run}@test.example'); delete from public.orders where email like '%-${run}@test.example'; delete from public.coupons where code like '${run.toUpperCase()}%'; delete from public.products where what like '%${run}'; set session_replication_role = replica; delete from public.staff where email like '%-${run}@test.example'; set session_replication_role = origin; delete from auth.users where email like '%-${run}@test.example'`))

test('the sums are right, the shelf is used first, and the order keeps the prices of the day', async () => {
  const items = (500 + 250 + 99) * 2 + 500 * 7 + 333, o = await good([line(a, { size: 1, mat: 'resin', qty: 2 }), line(a, { qty: 7 }), line(b)], sum(items, 0, 'online')), r = of(o.no)
  assert.equal(items, 5531); assert.deepEqual([r.items, r.prepaid_off, r.shipping, r.total, r.status], [5531, 277, 0, 5254, 'unpaid'], 'by hand: 5% of 5531 is 276.55, so 277'); assert.deepEqual(r.lines.map(l => [l.price, l.qty, l.held]), [[849, 2, 0], [500, 7, 5], [333, 1, 1]]); assert.equal(r.days, 4)
  const one = mat => Number(sql(`select 100 * private.gram_price('${mat}', 'neel') + 10 * hour from public.running_costs`)); assert.deepEqual(r.costs, [Math.round(one('resin') * 4), Math.round(one('pla')), Math.round(one('pla'))], 'making cost: 100 g of plastic and 10 hours, and four times that at twice the height'); assert.equal(left(a), 0); assert.equal(left(b), 2)
  sql(`update public.products set price = 9999, name = 'New name' where id = '${a.id}'`); assert.deepEqual(of(o.no).lines[1].price, 500); assert.equal(of(o.no).lines[1].name, 'OrdA'); sql(`update public.products set price = 500, name = 'OrdA' where id = '${a.id}'`)
  lapse(o.no); assert.equal(of(o.no).status, 'expired'); assert.equal(left(a), 5, 'pieces did not come back'); assert.equal(left(b), 3); sql('select private.let_go()'); assert.equal(left(a), 5, 'came back twice')
})
test('changed prices and nonsense are refused, and leave nothing behind', async () => {
  const n = sql('select count(*) from public.orders'), t = sum(500, 0, 'online')
  await bad('price_changed', [line(a)], 1); await bad('price_changed', [line(a)], t - 1); await bad('gone', [line({ slug: 'nope' })], t); await bad('gone', [line(a, { size: 5 })], t); await bad('gone', [line(a, { mat: 'petg' })], t); await bad('bad_line', [line(a, { qty: -3 })], t); await bad('bad_line', [line(a, { qty: 0 })], t); await bad('bad_line', [line(a, { qty: 500 })], t); await bad('bad_line', [line(a, { size: -1 })], t); await bad('bad_line', [], t); await bad('coupon', [line(a)], t, { coupon: 'NOPE' })
  assert.ok((await order([line(a), line(a)], sum(1000, 0, 'online'))).error, 'the same line twice'); assert.ok((await order([line(a)], t, { phone: '123' })).error); assert.ok((await order([line(a)], t, { pay: 'free' })).error); await bad('sold_out', [line(b, { qty: 4 })], sum(1332, 0, 'online')); await bad('sold_out', [line(b, { colour: 'mango' })], sum(333, 0, 'online'))
  const hid = await thing('OrdHid', { live: false }); await bad('gone', [line(hid)], t); assert.equal(sql('select count(*) from public.orders'), n); assert.equal(left(a), 5); assert.equal(left(b), 3)
})
test('twelve people want the last piece at the same moment: one gets it', async () => {
  const p = await thing('OrdLast', { to_order: false }, 1), r = await Promise.all(Array.from({ length: 12 }, (_, i) => order([line(p)], sum(500, 0, i % 2 ? 'cod' : 'online'), { pay: i % 2 ? 'cod' : 'online' })))
  assert.equal(r.filter(x => !x.error).length, 1); assert.ok(r.filter(x => x.error).every(x => x.error.message === 'sold_out')); assert.equal(left(p), 0)
})
test('pressing twice makes one order. A changed bag starts over and frees the first', async () => {
  const k = key(), me = someone(), t = sum(333, 0, 'online'), r = await Promise.all(Array.from({ length: 6 }, () => order([line(b)], t, { key_hash: k, ...me }))); assert.equal(new Set(r.map(x => x.data?.no)).size, 1); assert.equal(left(b), 2)
  await bad('start_over', [line(b, { qty: 2 })], sum(666, 0, 'online'), { key_hash: k, request: 'other', ...me }); const two = await good([line(b, { qty: 3 })], sum(999, 0, 'online'), { prev: k, request: 'other', ...me }); assert.equal(of(r[0].data.no).status, 'expired'); assert.equal(left(b), 0); lapse(two.no); await bad('start_over', [line(b)], t, { key_hash: k, ...me }); assert.equal(left(b), 3)
})
test('an order that went through is never made again by a changed second press', async () => {
  const k = key(), me = someone(), t = sum(333, 0, 'cod'), one = await good([line(b)], t, { pay: 'cod', key_hash: k, ...me }), n = Number(sql('select count(*) from public.orders'))
  for (const o of [{ key_hash: k, request: 'new street' }, { prev: k }, { prev: k, request: 'new street' }]) { const r = await good([line(b)], t, { pay: 'cod', ...me, ...o }); assert.deepEqual(r, { no: one.no, already: true }) } assert.equal(Number(sql('select count(*) from public.orders')), n)
  const k2 = key(), two = await good([line(b)], sum(333, 0, 'online'), { key_hash: k2, ...me }); await pay(await rz(two), sum(333, 0, 'online')); assert.equal((await good([line(b)], t, { pay: 'cod', prev: k2, request: 'x', ...me })).no, two.no)
  await owner.rpc('move_order', { p_no: one.no, p_from: 'new', p_to: 'cancelled' }); await bad('start_over', [line(b)], t, { pay: 'cod', key_hash: k, ...me }); assert.notEqual((await good([line(b)], t, { pay: 'cod', prev: k, ...me })).no, one.no); sql(`update public.product_stock set qty = 3 where product_id = '${b.id}'`)
})
test('payments: once, late, twice, wrong amount', async () => {
  const t = sum(333, 0, 'online'), o = await good([line(b)], t), r = await rz(o), id = 'pay_' + randomBytes(7).toString('hex'); assert.deepEqual([...new Set((await Promise.all(Array.from({ length: 8 }, () => pay(r, t, id)))).map(x => x.data))], ['confirmed']); assert.deepEqual([of(o.no).pays, of(o.no).flags, of(o.no).status], [1, [], 'confirmed'])
  lapse(o.no); assert.equal(of(o.no).status, 'confirmed', 'a paid order ran out'); await pay(r, t); assert.match(of(o.no).flags[0], /Paid twice/); assert.equal(left(b), 2)
  const low = await good([line(b)], t), lr = await rz(low); await pay(lr, 1); assert.equal(of(low.no).status, 'unpaid', 'one rupee bought it'); assert.match(of(low.no).flags[0], /Paid ₹1\.00 instead of/); lapse(low.no)
  const late = await good([line(b, { qty: 2 })], sum(666, 0, 'online')), r2 = await rz(late); lapse(late.no); assert.equal(left(b), 2); await pay(r2, sum(666, 0, 'online')); assert.equal(of(late.no).status, 'confirmed'); assert.equal(left(b), 0, 'late order did not take its pieces'); assert.match(of(late.no).flags[0], /after its time was up/)
  sql(`update public.product_stock set qty = 1 where product_id = '${b.id}'`); const x = await good([line(b)], t), r3 = await rz(x); lapse(x.no); await good([line(b)], t); await pay(r3, t); assert.equal(of(x.no).status, 'confirmed'); assert.match(of(x.no).flags[0], /sold out since/); assert.equal((await pay('order_unknown1', 5)).data, null)
  // more than a day late: an old price or coupon does not come back by itself
  const t2 = sum(500, 0, 'online'), old = await good([line(a)], t2), r4 = await rz(old); lapse(old.no); sql(`update public.orders set created_at = now() - interval '25 hours' where no = '${old.no}'`); assert.equal((await pay(r4, t2)).data, 'new'); assert.match(of(old.no).flags[0], /more than a day late/); assert.ok(of(old.no).paid_at, 'the money was not written down')
})
test('starting payments and never finishing them does not hold pieces all day', async () => {
  const t = sum(500, 0, 'online'), me = someone(), here = 'v' + run, go = (o, p = 'online') => order([line(a)], p === 'cod' ? sum(500, 0, 'cod') : t, { ...o, pay: p }), says = (r, w) => assert.equal(r.error?.message, w)
  for (let i = 0; i < 8; i++) { const r = await go({ ...me, visitor: '' }); assert.ifError(r.error); lapse(r.data.no) } says(await go({ ...me, visitor: '' }), 'never_paid'); assert.ifError((await go({ ...me, visitor: '' }, 'cod')).error, 'cash on delivery stays open'); assert.ifError((await go({ visitor: '' })).error, 'somebody else was stopped too')
  for (let i = 0; i < 20; i++) { const r = await go({ visitor: here }); assert.ifError(r.error) } says(await go({ visitor: here }), 'never_paid'); assert.ifError((await go({ visitor: here + 'x' })).error)
  const who = someone(); let prev = ''; for (let i = 0; i < 12; i++) { const k = key(), r = await order([line(a)], t, { ...who, visitor: 'w' + run, key_hash: k, prev, request: 'r' + i }); assert.ifError(r.error, 'changing the address counted as a new order'); prev = k }
  sql(`update private.starters set at = now() - interval '25 hours' where visitor = '${here}'; select private.let_go()`); assert.equal(sql(`select count(*) from private.starters where visitor = '${here}'`), '0', 'kept longer than a day'); assert.ifError((await go({ visitor: here })).error)
})
test('coupons: lowest order, last day, switched off, uses in all, once per customer', async () => {
  const C = run.toUpperCase(), add = (n, o) => owner.from('coupons').insert({ code: C + n, off: 10, ...o }); for (const [n, o] of [['MIN', { min_order: 600 }], ['END', { ends_on: '2020-01-01' }], ['OFF', { active: false }], ['ONE', { max_uses: 1 }], ['EACH', { once_each: true, off: 33 }]]) assert.ifError((await add(n, o)).error)
  assert.ok((await add('BAD', { off: 100 })).error, 'a free-for-all coupon'); const t = sum(500, 10, 'online')
  await bad('coupon', [line(a)], t, { coupon: C + 'MIN' }); await good([line(a, { qty: 2 })], sum(1000, 10, 'online'), { coupon: C + 'MIN' }); await bad('coupon', [line(a)], t, { coupon: C + 'END' }); await bad('coupon', [line(a)], t, { coupon: C + 'OFF' })
  const race = await Promise.all(Array.from({ length: 8 }, () => order([line(a)], t, { coupon: C + 'ONE' }))); assert.equal(race.filter(r => !r.error).length, 1); lapse(race.find(r => !r.error).data.no); await good([line(a)], t, { coupon: C + 'ONE' })
  const me = someone(), t3 = sum(500, 33, 'online'); await good([line(a)], t3, { coupon: C + 'EACH', ...me }); await bad('coupon', [line(a)], t3, { coupon: C + 'EACH', ...someone(), phone: me.phone }); await bad('coupon', [line(a)], t3, { coupon: C + 'EACH', ...someone(), email: me.email }); await good([line(a)], t3, { coupon: C + 'EACH' })
  for (const db of [anon, asha, packer, maker]) { nothing(await db.from('coupons').select('*')); assert.ok((await db.from('coupons').insert({ code: C + 'X', off: 90 })).error); nothing(await db.from('coupons').update({ off: 90 }).eq('code', C + 'MIN').select()) }
  assert.ok((await owner.from('coupons').delete().eq('code', C + 'EACH')).error, 'a used coupon vanished'); assert.equal(sql(`select count(*) from public.audit_log where action = 'coupon added' and target = '${C}MIN'`), '1')
})
test('cash on delivery stops at the limit, and one person cannot hold the whole shelf', async () => {
  const n = Math.ceil((rules.cod_limit + 1) / 500); assert.ok(n < 19); await bad('cod_limit', [line(a, { qty: n })], sum(500 * n, 0, 'cod'), { pay: 'cod' }); const me = someone(), t = sum(500, 0, 'cod')
  for (let i = 0; i < 4; i++) assert.equal((await good([line(a)], t, { pay: 'cod', ...me })).status, 'new'); await bad('too_many', [line(a)], t, { pay: 'cod', ...me }); await bad('too_many', [line(a)], t, { pay: 'cod', ...someone(), phone: me.phone })
  assert.equal((await good([line(a)], sum(500, 0, 'online'), me)).status, 'unpaid', 'cash orders in somebody\'s name stop them from paying online')
})
test('orders are seen only by their customer, the owner and the packer. Nobody can write one', async () => {
  const o = await good([line(a)], sum(500, 0, 'cod'), { pay: 'cod', user_id: asha.id }), see = 'no, phone, line, order_items(name)'
  assert.equal((await asha.from('orders').select(see)).data.length, 1); for (const db of [anon, ravi, maker]) for (const t of ['orders', 'order_items', 'order_costs', 'payments', 'order_flags']) nothing(await db.from(t).select(t === 'orders' ? 'no' : '*'))
  for (const t of ['order_costs', 'payments', 'order_flags']) nothing(await asha.from(t).select('*')); for (const t of ['order_costs', 'payments']) nothing(await packer.from(t).select('*')); assert.ok((await packer.from('orders').select(see).eq('no', o.no)).data.length); assert.ok((await owner.from('order_costs').select('cost')).data.length)
  for (const db of [asha, packer, owner]) for (const c of ['key_hash', 'request', 'rz_order', '*']) assert.ok((await db.from('orders').select(c)).error, c + ' can be read')
  for (const db of [anon, asha, packer, owner]) {
    assert.ok((await db.from('orders').update({ total: 1 }).eq('no', o.no)).error); assert.ok((await db.from('orders').update({ status: 'confirmed' }).eq('no', o.no)).error); assert.ok((await db.from('orders').delete().eq('no', o.no)).error); assert.ok((await db.from('orders').insert({ no: 'TX1' })).error); assert.ok((await db.from('payments').insert({ id: 'pay_fakefake', order_id: o.id, amount: 100 })).error); assert.ok((await db.from('order_items').update({ price: 1 }).eq('order_id', o.id)).error)
    for (const [f, x] of [['place_order', { p: {} }], ['record_payment', { p_rz_order: 'x', p_payment: 'pay_fakefake', p_amount: 1, p_method: '' }], ['drop_order', { p_id: o.id }]]) assert.ok((await db.rpc(f, x)).error, f + ' is open')
  }
})
test('staff confirm and cancel cash orders. Cancelling returns the pieces once', async () => {
  const p = await thing('OrdCan', {}, 2), t = sum(1000, 0, 'cod'), o = await good([line(p, { qty: 2 })], t, { pay: 'cod' }), move = (db, no, to) => db.rpc('move_order', { p_no: no, p_from: of(no).status, p_to: to }); assert.equal(left(p), 0)
  for (const db of [anon, asha, maker]) assert.ok((await move(db, o.no, 'cancelled')).error, 'anyone can cancel'); assert.ok((await move(packer, o.no, 'delivered')).error); assert.equal((await move(packer, o.no, 'confirmed')).data, 'confirmed'); assert.ok((await move(packer, o.no, 'confirmed')).error); assert.equal((await move(owner, o.no, 'cancelled')).data, 'cancelled'); assert.equal(left(p), 2); assert.ok((await move(owner, o.no, 'cancelled')).error); assert.equal(left(p), 2)
  const paid = await good([line(p)], sum(500, 0, 'online')); await pay(await rz(paid), sum(500, 0, 'online')); assert.equal((await move(packer, paid.no, 'cancelled')).error.message, 'owner_only'); assert.equal((await move(owner, paid.no, 'cancelled')).data, 'cancelled'); assert.equal(sql(`select sum(r.amount) / 100 from public.refunds r join public.orders o on o.id = r.order_id where o.no = '${paid.no}'`), String(sum(500, 0, 'online'))); assert.equal(sql(`select count(*) from public.audit_log where target = '${o.no}'`), '2')
})
test('saving stock in the editor cannot undo a sale made meanwhile', async () => {
  const p = await thing('OrdEd', {}, 4), { data: now } = await owner.from('products').select('*').eq('id', p.id).single(), save = (was, stock) => owner.rpc('save_product', { p: now, private_part: { cost: null, original: null, original_name: null, stock_was: was }, stock, seen: now.updated_at }), row = qty => [{ colour: 'neel', size: 0, mat: 'pla', qty }]
  await good([line(p)], sum(500, 0, 'online')); assert.match((await save(row(4), row(10))).error.message, /stock_moved/); assert.equal(left(p), 3); assert.ifError((await save(row(3), row(10))).error); assert.equal(left(p), 10)
})
test('a wishlist belongs to one person', async () => {
  assert.ifError((await asha.from('wishlist_items').insert({ product_id: a.id })).error); nothing(await ravi.from('wishlist_items').select('*')); nothing(await anon.from('wishlist_items').select('*')); assert.ok((await ravi.from('wishlist_items').insert({ product_id: a.id, user_id: asha.id })).error); nothing(await ravi.from('wishlist_items').delete().eq('user_id', asha.id).select()); assert.equal((await asha.from('wishlist_items').select('*')).data.length, 1)
})
