/* npm run test:security
   Attacks the local database the way an outsider would: with the public key, straight at the API, skipping our website. */
import assert from 'node:assert/strict'
import { createHmac, randomUUID } from 'node:crypto'
import { execFileSync } from 'node:child_process'
import { after, before, test } from 'node:test'
import { createClient } from '@supabase/supabase-js'
const { SUPABASE_URL: url, SUPABASE_PUBLISHABLE_KEY: pub, SUPABASE_SECRET_KEY: secret } = process.env
if (!/127\.0\.0\.1|localhost/.test(url)) throw Error('Only run this on the local database.')
const run = randomUUID().slice(0, 8), mail = n => `${n}-${run}@test.example`, make = (key = pub) => createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } }), all = make(secret)
const sql = q => execFileSync('docker', ['exec', '-i', 'supabase_db_twinix', 'psql', '-U', 'postgres', '-At', '-v', 'ON_ERROR_STOP=1', '-c', q], { encoding: 'utf8' }).trim()
export function totp(b32, t = Date.now()) {
  const bits = [...b32.replace(/=+$/, '')].map(c => 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567'.indexOf(c).toString(2).padStart(5, '0')).join(''), key = Buffer.from(bits.match(/.{8}/g).map(b => parseInt(b, 2))), n = Buffer.alloc(8); n.writeBigUInt64BE(BigInt(Math.floor(t / 30000)))
  const h = createHmac('sha1', key).update(n).digest(), o = h[19] & 15; return String((h.readUInt32BE(o) & 0x7fffffff) % 1e6).padStart(6, '0')
}
async function signedIn(name) { // a real session, using a code made by the login system instead of an email
  const { data, error } = await all.auth.admin.generateLink({ type: 'magiclink', email: mail(name) }); assert.ifError(error)
  const db = make(), r = await db.auth.verifyOtp({ email: mail(name), token: data.properties.email_otp, type: 'email' }); assert.ifError(r.error)
  return Object.assign(db, { id: r.data.user.id })
}
async function secondStep(db) {
  const { data, error } = await db.auth.mfa.enroll({ factorType: 'totp', friendlyName: 'a' }); assert.ifError(error)
  const go = () => db.auth.mfa.challengeAndVerify({ factorId: data.id, code: totp(data.totp.secret) }); let r = await go()
  if (r.error?.status === 500) r = await go() // the login system refuses two people in the same instant
  assert.ifError(r.error); return data
}
const nothing = r => assert.ok(r.error || !r.data?.length, 'got data: ' + JSON.stringify(r.data))
const role = async db => (await db.rpc('my_role')).data
const address = { line: '12 Sample Road', city: 'Pune', state: 'Maharashtra', pin: '411001' }
let anon, asha, ravi, owner, maker, maker2, half
before(async () => {
  anon = make(); [asha, ravi, owner, maker, maker2, half] = await Promise.all(['asha', 'ravi', 'owner', 'maker', 'maker2', 'half'].map(signedIn))
  for (const [db, n, r] of [[owner, 'owner', 'owner'], [maker, 'maker', 'maker'], [maker2, 'maker2', 'maker'], [half, 'half', 'owner']]) assert.ifError((await all.from('staff').insert({ user_id: db.id, email: mail(n), role: r })).error)
  await Promise.all([secondStep(owner), secondStep(maker), secondStep(maker2)])
  for (const [db, n, p] of [[asha, 'Asha', '9876543210'], [ravi, 'Ravi', '9876500000']]) assert.ifError((await db.rpc('save_details', { p_name: n, p_phone: p, p_line: address.line, p_city: address.city, p_state: address.state, p_pin: address.pin })).error)
})
after(() => sql(`delete from public.products where what like '%${run}'; set session_replication_role = replica; delete from public.staff where email like '%-${run}@test.example'; set session_replication_role = origin; delete from auth.users where email like '%-${run}@test.example'`))

test('a customer sees their own details and nobody else’s', async () => {
  for (const t of ['profiles', 'addresses']) {
    const { data } = await asha.from(t).select('*'); assert.equal(data.length, 1); assert.equal(data[0].user_id, asha.id)
    nothing(await asha.from(t).select('*').eq('user_id', ravi.id)); nothing(await anon.from(t).select('*'))
  }
})
test('a customer cannot change, delete, or plant another’s data', async () => {
  for (const t of ['profiles', 'addresses']) nothing(await asha.from(t).update(t === 'profiles' ? { name: 'x' } : { city: 'xx' }).eq('user_id', ravi.id).select())
  nothing(await asha.from('addresses').delete().eq('user_id', ravi.id).select())
  assert.ok((await asha.from('addresses').insert({ ...address, user_id: ravi.id, is_default: false })).error)
  assert.ok((await asha.from('addresses').update({ user_id: ravi.id }).eq('user_id', asha.id)).error, 'gave an address away')
  assert.ok((await asha.from('profiles').insert({ user_id: randomUUID(), name: 'x' })).error)
  assert.equal((await ravi.from('profiles').select('name').single()).data.name, 'Ravi')
})
test('customers and strangers get nothing from staff areas', async () => {
  for (const db of [anon, asha]) {
    nothing(await db.from('staff').select('*')); nothing(await db.from('audit_log').select('*')); assert.equal(await role(db), null)
    assert.ok((await db.from('staff').insert({ user_id: asha.id, email: mail('asha'), role: 'owner' })).error, 'made themselves owner')
    nothing(await db.from('shop_settings').update({ cod_limit: 1 }).eq('id', true).select())
    for (const [f, a] of [['take_attempt', { p_key: 'x', p_max: 1, p_seconds: 1 }], ['user_id_of', { p_email: mail('ravi') }]]) assert.ok((await db.rpc(f, a)).error, f + ' is open')
  }
  assert.ok((await anon.rpc('save_details', { p_name: 'x', p_phone: '', p_line: '', p_city: '', p_state: '', p_pin: '' })).error)
})
test('writing "owner" into your own account does not make you staff', async () => {
  const db = await signedIn('sly'); await db.auth.updateUser({ data: { role: 'owner', aal: 'aal2' } }); await db.auth.refreshSession(); assert.equal(await role(db), null)
  await secondStep(db); assert.equal(await role(db), null); nothing(await db.from('staff').select('*'))
})
test('an owner’s email code alone is not enough', async () => {
  assert.equal(await role(half), null); nothing(await half.from('staff').select('*')); nothing(await half.from('audit_log').select('*'))
  nothing(await half.from('shop_settings').update({ cod_limit: 1 }).eq('id', true).select()); assert.ok((await half.from('staff').insert({ user_id: asha.id, email: mail('asha'), role: 'owner' })).error)
})
test('staff get only their own area', async () => {
  assert.equal(await role(maker), 'maker'); nothing(await maker.from('staff').select('*')); nothing(await maker.from('audit_log').select('*')); nothing(await maker.from('profiles').select('*'))
  nothing(await maker.from('staff').update({ role: 'owner' }).eq('user_id', maker.id).select()); nothing(await maker.from('shop_settings').update({ cod_limit: 1 }).eq('id', true).select()); assert.equal(await role(maker), 'maker')
})
test('an owner can do the job, and it is logged', async () => {
  assert.equal(await role(owner), 'owner'); const { data: was } = await owner.from('shop_settings').select('cod_limit').single()
  assert.equal((await owner.from('shop_settings').update({ cod_limit: was.cod_limit + 1 }).eq('id', true).select()).data.length, 1)
  const { data } = await owner.from('audit_log').select('*').order('id', { ascending: false }).limit(1).single(); assert.equal(data.actor, owner.id); assert.deepEqual(data.detail, { cod_limit: [was.cod_limit, was.cod_limit + 1] })
  await owner.from('shop_settings').update({ cod_limit: was.cod_limit }).eq('id', true)
  assert.ok((await owner.from('shop_settings').update({ prepaid_off: 90 }).eq('id', true)).error, 'silly value accepted')
})
test('nobody can edit or erase the log', async () => {
  for (const db of [owner, all]) { assert.ok((await db.from('audit_log').update({ action: 'x' }).gt('id', 0)).error); assert.ok((await db.from('audit_log').delete().gt('id', 0)).error) }
  assert.ok((await owner.from('audit_log').insert({ action: 'fake' })).error); assert.throws(() => sql('truncate public.audit_log'))
})
test('switching a person off, signing out and resetting an authenticator work at once', async () => {
  await owner.from('staff').update({ active: false }).eq('user_id', maker.id); assert.equal(await role(maker), null)
  await owner.from('staff').update({ active: true }).eq('user_id', maker.id); assert.equal(await role(maker), 'maker')
  const { data } = await all.auth.admin.mfa.listFactors({ userId: maker.id }); for (const f of data.factors) assert.ifError((await all.auth.admin.mfa.deleteFactor({ userId: maker.id, id: f.id })).error)
  assert.equal(await role(maker), null, 'a lost phone still opens the admin')
  const db = await signedIn('packer'); await all.from('staff').insert({ user_id: db.id, email: mail('packer'), role: 'packer' }); await secondStep(db); assert.equal(await role(db), 'packer')
  const { data: { session } } = await db.auth.getSession(); await db.auth.signOut({ scope: 'local' })
  const stolen = createClient(url, pub, { global: { headers: { Authorization: 'Bearer ' + session.access_token } }, auth: { persistSession: false } }); assert.equal(await role(stolen), null, 'an old token still works after sign out')
})
test('the second step runs out after 12 hours', async () => {
  const db = await signedIn('late'); await all.from('staff').insert({ user_id: db.id, email: mail('late'), role: 'packer' }); await secondStep(db); assert.equal(await role(db), 'packer')
  sql(`update auth.mfa_factors set created_at = now() - interval '2 days' where user_id = '${db.id}'; update auth.mfa_amr_claims set created_at = now() - interval '13 hours', updated_at = now() - interval '13 hours' where session_id in (select id from auth.sessions where user_id = '${db.id}')`)
  await db.auth.refreshSession(); assert.equal(await role(db), null)
})
test('the last owner cannot be removed', () => { assert.throws(() => sql(`begin; update public.staff set active = false where role = 'owner'; rollback`), /last_owner/) })
test('passwords do not work, not even through the login system itself', async () => {
  const pass = 'Attack-' + run + '-99', victim = mail('victim'); await anon.auth.signUp({ email: victim, password: pass }) // sign up as someone else first
  const v = await signedIn('victim'); assert.ok((await make().auth.signInWithPassword({ email: victim, password: pass })).error, 'took over an account')
  await v.auth.updateUser({ password: pass }); assert.ok((await make().auth.signInWithPassword({ email: victim, password: pass })).error)
  assert.equal(sql("select count(*) from auth.users where encrypted_password <> ''"), '0')
})
const thing = (id, o = {}) => ({ id, live: true, name: 'Test', what: 'Test thing ' + run, about: '', cat: 'Desk', price: 500, was: null, tag: null, hero: false, to_order: true, days: 2, grams: 40, hours: 3, colour: 'neel', light: false, plant: false, sizes: [{ name: 'Regular', mm: 100, add: 0 }], materials: [{ id: 'pla', add: 0 }], theme: null, shot: `/files/p/${id}/shot-1`, model: null, form: null, photos: [], ...o })
const save = (db, p, o = {}) => db.rpc('save_product', { p, private_part: { cost: 123, original: `p/${p.id}/original-1`, original_name: 'mine.stl' }, stock: [{ colour: 'neel', size: 0, mat: 'pla', qty: 3 }], seen: null, ...o })
test('products: only an owner can add, change or delete them, and it is logged', async () => {
  const id = randomUUID(), hid = randomUUID()
  for (const db of [anon, asha, maker2, half]) { assert.ok((await save(db, thing(randomUUID()))).error, 'someone else added a product'); assert.ok((await db.from('products').insert({ ...thing(randomUUID()), slug: 'x' + run })).error) }
  const r = await save(owner, thing(id)); assert.ifError(r.error); assert.match(r.data, /^test-test-thing/); assert.ifError((await save(owner, thing(hid, { live: false, name: 'Hidden' }))).error)
  for (const db of [anon, asha]) {
    assert.equal((await db.from('products').select('name, product_stock(qty)').eq('id', id).single()).data.product_stock[0].qty, 3); nothing(await db.from('products').select('*').eq('id', hid)); nothing(await db.from('product_stock').select('*').eq('product_id', hid))
    nothing(await db.from('products').update({ price: 1 }).eq('id', id).select()); nothing(await db.from('products').delete().eq('id', id).select()); nothing(await db.from('product_stock').update({ qty: 999 }).eq('product_id', id).select())
  }
  for (const db of [anon, asha, maker2, half]) { nothing(await db.from('product_private').select('*')); nothing(await db.from('products').select('*, product_private(cost)').eq('id', id).not('product_private', 'is', null)) } // making cost and file names stay ours
  nothing(await maker2.from('products').update({ price: 1 }).eq('id', id).select()); assert.equal((await maker2.rpc('add_stock', { p_id: id, p_colour: 'neel', p_size: 0, p_mat: 'pla', p_by: 1 })).data, 4); assert.equal((await asha.rpc('add_stock', { p_id: id, p_colour: 'neel', p_size: 0, p_mat: 'pla', p_by: 5 })).data, null)
  const { data: now } = await owner.from('products').select('updated_at').eq('id', id).single(); assert.ifError((await save(owner, thing(id, { price: 650 }), { stock: null, seen: now.updated_at })).error); assert.match((await save(owner, thing(id, { price: 700 }), { seen: now.updated_at })).error.message, /changed_elsewhere/)
  assert.deepEqual((await owner.from('products').select('price, product_stock(qty)').eq('id', id).single()).data, { price: 650, product_stock: [{ qty: 4 }] })
  const { data: log } = await owner.from('audit_log').select('action, detail, target').eq('target', 'Test').order('id'); assert.deepEqual(log.slice(-2).map(l => l.action), ['product added', 'product changed']); assert.deepEqual(log.at(-1).detail, { price: [500, 650] })
  await owner.from('products').delete().in('id', [id, hid]); assert.equal(sql(`select count(*) from public.product_stock where product_id = '${id}'`), '0')
})
const offer = (db, p, o = {}) => db.rpc('offer_product', { p, p_original: null, p_original_name: null, p_stock: null, p_stock_was: null, p_seen: null, ...o })
test('a product helper: adds products that stay hidden, changes only their own, and sees nothing else', async () => {
  const a = await signedIn('lena'), b = await signedIn('omar'), mine = randomUUID(), theirs = randomUUID(), shops = randomUUID(), seen = async id => sql(`select to_json(updated_at)#>>'{}' from public.products where id = '${id}'`), row = id => JSON.parse(sql(`select row_to_json(x) from (select p.live, p.hero, p.tag, p.price, s.cost, s.asks, s.added_by from public.products p join public.product_private s on s.product_id = p.id where p.id = '${id}') x`))
  for (const [db, n] of [[a, 'lena'], [b, 'omar']]) { assert.ifError((await all.from('staff').insert({ user_id: db.id, email: mail(n), role: 'lister' })).error); assert.ok((await offer(db, thing(randomUUID()))).error, 'worked without the second step'); await secondStep(db); assert.equal(await role(db), 'lister') }
  assert.ifError((await save(owner, thing(shops, { live: false, name: 'Secret' }))).error)
  // whatever they ask for, it is hidden, not on the home page, and waits
  assert.ifError((await offer(a, thing(mine, { live: true, hero: true, tag: 'Best seller' }), { p_stock: [{ colour: 'neel', size: 0, mat: 'pla', qty: 2 }] })).error); assert.deepEqual(row(mine), { live: false, hero: false, tag: 'New', price: 500, cost: null, asks: true, added_by: a.id }); assert.ifError((await offer(b, thing(theirs))).error)
  nothing(await anon.from('products').select('id').eq('id', mine)); assert.equal((await owner.rpc('admin_todo')).data.products >= 2, true)
  // the side doors are shut
  assert.ok((await save(a, thing(randomUUID()))).error); assert.ok((await save(a, thing(mine), { seen: await seen(mine) })).error); assert.ok((await a.from('products').insert({ ...thing(randomUUID()), slug: 'x' + run })).error)
  for (const id of [mine, theirs, shops]) { nothing(await a.from('products').update({ live: true }).eq('id', id).select()); nothing(await a.from('products').delete().eq('id', id).select()); nothing(await a.from('product_stock').update({ qty: 9 }).eq('product_id', id).select()); nothing(await a.from('product_private').select('*').eq('product_id', id)); nothing(await a.from('product_private').update({ asks: false }).eq('product_id', id).select()) }
  for (const id of [theirs, shops]) { nothing(await a.from('products').select('id').eq('id', id)); nothing(await a.from('product_stock').select('*').eq('product_id', id)); assert.ok((await offer(a, thing(id), { p_seen: await seen(id) })).error, 'changed somebody else’s product'); assert.ok((await a.rpc('drop_offer', { p_id: id })).error, 'deleted somebody else’s product') }
  assert.deepEqual((await a.rpc('my_offers')).data.map(x => x.product_id), [mine]); assert.equal((await a.from('products').select('id, product_stock(qty)').eq('id', mine).single()).data.product_stock[0].qty, 2)
  // nobody else has these doors
  for (const db of [anon, asha, maker2, half, owner]) { assert.ok((await offer(db, thing(randomUUID()))).error); assert.ok((await db.rpc('drop_offer', { p_id: mine })).error); nothing(await db.rpc('my_offers')) }
  // no files of others, no sample pictures, no product without a picture
  for (const o of [{ shot: `/files/p/${shops}/shot-1` }, { model: `/files/p/${shops}/model-1` }, { share: `/files/p/${shops}/share-1` }, { photos: [`/files/p/${shops}/photo-1`] }, { shot: '/shots/gaja' }, { shot: null }, { price: 0 }]) assert.ok((await offer(a, thing(randomUUID(), o))).error, 'accepted ' + JSON.stringify(o)); assert.ok((await offer(a, thing(randomUUID()), { p_original: `p/${shops}/original-1` })).error)
  // nothing of the business
  for (const t of ['orders', 'order_items', 'payments', 'refunds', 'invoices', 'emails', 'profiles', 'addresses', 'staff', 'audit_log', 'product_private', 'quote_requests', 'quote_files', 'returns', 'parcels', 'print_jobs', 'printers', 'coupons', 'order_costs']) nothing(await a.from(t).select('*'))
  for (const [f, x] of [['cost_rates', {}], ['accounts', { p_month: '2026-12-01' }], ['filament_now', {}], ['customers', { p_find: '' }]]) assert.ok((await a.rpc(f, x)).error, f + ' is open'); assert.ok(Object.values((await a.rpc('admin_todo')).data).every(v => v === null), 'numbers about the business in the menu')
  // the owner sets a cost; a later change by the helper keeps it, waits again, and an old screen cannot undo the owner
  const old = await seen(mine); assert.ifError((await save(owner, thing(mine, { live: false, hero: true }), { stock: null, seen: old })).error); assert.deepEqual([row(mine).asks, row(mine).cost, row(mine).added_by], [false, 123, a.id]); assert.match((await offer(a, thing(mine, { price: 1 }), { p_seen: old })).error.message, /changed_elsewhere/)
  assert.ifError((await offer(a, thing(mine, { price: 450, hero: false }), { p_seen: await seen(mine) })).error); assert.deepEqual(row(mine), { live: false, hero: true, tag: null, price: 450, cost: 123, asks: true, added_by: a.id })
  // in the shop it belongs to the owner
  assert.equal((await owner.from('products').update({ live: true }).eq('id', mine).select('id')).data.length, 1); assert.equal(row(mine).asks, false); assert.match((await offer(a, thing(mine, { price: 1 }), { p_seen: await seen(mine) })).error.message, /in_the_shop/); assert.match((await a.rpc('drop_offer', { p_id: mine })).error.message, /in_the_shop/); assert.equal(row(mine).price, 450)
  assert.equal(sql(`select actor_email from public.audit_log where action = 'product added' and actor = '${a.id}' limit 1`), mail('lena'), 'not in the log')
  // switched off means out, at once. Their products stay
  await owner.from('staff').update({ active: false }).eq('user_id', b.id); assert.ok((await offer(b, thing(theirs), { p_seen: await seen(theirs) })).error); nothing(await b.rpc('my_offers')); assert.equal(row(theirs).asks, true)
  await owner.from('products').update({ live: false }).eq('id', mine); assert.ifError((await a.rpc('drop_offer', { p_id: mine })).error); assert.equal(sql(`select count(*) from public.products where id = '${mine}'`), '0'); await owner.from('products').delete().in('id', [theirs, shops])
})
test('files of a product helper: only their own hidden products', async () => {
  const a = await signedIn('fila'), id = randomUUID(), other = randomUUID(), at = i => `p/${i}/photo-1.webp`, body = new Blob(['a picture']), opt = { contentType: 'image/webp' }, up = (db, i, box = 'shop') => db.storage.from(box).upload(box === 'shop' ? at(i) : `p/${i}/original-1`, body, opt); assert.ifError((await all.from('staff').insert({ user_id: a.id, email: mail('fila'), role: 'lister' })).error); assert.ok((await up(a, id)).error); await secondStep(a)
  assert.ifError((await save(owner, thing(other, { live: false }))).error); for (const box of ['shop', 'originals']) { assert.ifError((await up(owner, other, box)).error); assert.ok((await up(a, other, box)).error, 'could send a file into the owner’s product'); assert.ifError((await up(a, id, box)).error) }
  assert.ifError((await offer(a, thing(id))).error); nothing(await a.storage.from('originals').list('p/' + other)); assert.ok((await a.storage.from('originals').download(`p/${other}/original-1`)).error, 'read the owner’s 3D file'); await a.storage.from('originals').remove([`p/${other}/original-1`]); await a.storage.from('shop').remove([at(other)])
  assert.ok((await a.storage.from('shop').update(at(id), new Blob(['x']), opt)).error); assert.equal((await a.storage.from('originals').list('p/' + id)).data.length, 1); await owner.from('products').update({ live: true }).eq('id', id); await a.storage.from('shop').remove([at(id)]); assert.ok((await a.storage.from('shop').upload(`p/${id}/photo-2.webp`, body, opt)).error, 'could add files to a product in the shop')
  const left = sql(`select count(*) from storage.objects where name like 'p/${other}/%' or name like 'p/${id}/%'`); assert.equal(left, '4', 'a file is gone'); await owner.from('products').delete().in('id', [id, other]); for (const i of [id, other]) { await owner.storage.from('shop').remove([at(i)]); await owner.storage.from('originals').remove([`p/${i}/original-1`]) }
})
test('products: nonsense is refused by the database itself', async () => {
  for (const o of [{ price: 0 }, { price: -5 }, { was: 400 }, { sizes: [] }, { sizes: [{ name: 'a' }] }, { sizes: [{ name: 'a', mm: 100, add: -90 }] }, { materials: [] }, { materials: [{ id: 'gold', add: 0 }] }, { materials: [{ id: 'pla', add: 0 }, { id: 'pla', add: 5 }] }, { photos: ['https://evil.example/x'] }, { photos: ['/files/p/../../x'] }, { shot: 'javascript:alert(1)' }, { theme: { bg: 'url(//evil.example)', ink: '#000000', word: '#000000', onInk: '#000000' } }, { shot: null }, { name: 'x'.repeat(15) }]) assert.ok((await save(owner, thing(randomUUID(), o))).error, 'accepted ' + JSON.stringify(o))
})
test('files: strangers, customers and helpers cannot add, list, read or delete them', async () => {
  const at = `p/${randomUUID()}/original-1`, body = new Blob(['solid secret']), opt = { contentType: 'application/octet-stream' }; assert.ifError((await owner.storage.from('originals').upload(at, body, opt)).error); assert.ifError((await owner.storage.from('shop').upload(at + '.bin', body, opt)).error)
  for (const db of [anon, asha, maker2, half]) {
    for (const box of ['shop', 'originals']) { assert.ok((await db.storage.from(box).upload(`p/${randomUUID()}/evil-1.bin`, body, opt)).error, 'uploaded to ' + box); nothing(await db.storage.from(box).list('p')); await db.storage.from(box).remove([at, at + '.bin']); assert.ok((await db.storage.from(box).update(box === 'shop' ? at + '.bin' : at, new Blob(['changed']), opt)).error) }
    assert.ok((await db.storage.from('originals').download(at)).error, 'read an original'); assert.ok((await db.storage.from('originals').createSignedUrl(at, 60)).error)
  }
  assert.equal((await fetch(`${url}/storage/v1/object/public/originals/${at}`)).ok, false); assert.equal(await (await owner.storage.from('originals').download(at)).data.text(), 'solid secret')
  assert.ok((await owner.storage.from('shop').upload('evil.html', body, opt)).error, 'any file name is accepted'); assert.ok((await owner.storage.from('shop').upload(`p/${randomUUID()}/../../x.bin`, body, opt)).error)
  assert.equal((await owner.storage.from('originals').remove([at])).data.length, 1); assert.equal((await owner.storage.from('shop').remove([at + '.bin'])).data.length, 1)
})
test('attempt limits count correctly, even when hit at the same moment', async () => {
  const r = await Promise.all(Array.from({ length: 20 }, () => all.rpc('take_attempt', { p_key: 'test' + run, p_max: 5, p_seconds: 60 }))); assert.equal(r.filter(x => x.data === true).length, 5)
})
test('every table is locked and no private function is open (also checks tables added in later steps)', () => {
  assert.equal(sql("select string_agg(relname, ', ') from pg_class where relnamespace = 'public'::regnamespace and relkind in ('r','p') and not relrowsecurity"), '')
  assert.equal(sql("select string_agg(c.relname, ', ') from pg_class c where c.relnamespace = 'public'::regnamespace and c.relkind in ('r','p') and not exists (select 1 from pg_policy p where p.polrelid = c.oid)"), '')
  assert.equal(sql("select coalesce(string_agg(p.proname, ', ' order by 1), '') from pg_proc p where p.pronamespace in ('public'::regnamespace, 'private'::regnamespace) and has_function_privilege('anon', p.oid, 'execute')"), '')
  assert.equal(sql("select string_agg(p.proname, ', ' order by p.proname) from pg_proc p where p.pronamespace in ('public'::regnamespace, 'private'::regnamespace) and has_function_privilege('authenticated', p.oid, 'execute')"), 'accounts, add_stock, admin_todo, close_flag, cost_rates, count_filament, customers, drop_offer, filament_now, fill_cost, judge_return, judge_review, may_file, mine, money_arrived, move_order, my_offers, my_role, offer_product, open_customer, open_parcel, print_files, product_ok, remove_photo, save_details, save_product, sell_offline, send_again, send_quote, shelf_print, spend, staff_role, start_refund, undo_shelf_print, void_entry, work_job, work_request')
  assert.equal(sql("select string_agg(p.proname, ', ') from pg_proc p where p.pronamespace in ('public'::regnamespace, 'private'::regnamespace) and p.prosecdef and not coalesce(p.proconfig::text like '%search_path%', false)"), '')
})
