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
  assert.equal(sql("select string_agg(p.proname, ', ' order by p.proname) from pg_proc p where p.pronamespace in ('public'::regnamespace, 'private'::regnamespace) and has_function_privilege('authenticated', p.oid, 'execute')"), 'accounts, add_stock, admin_todo, close_flag, cost_rates, count_filament, customers, filament_now, fill_cost, judge_return, judge_review, money_arrived, move_order, my_role, open_customer, open_parcel, print_files, product_ok, remove_photo, save_details, save_product, sell_offline, send_again, send_quote, shelf_print, spend, staff_role, start_refund, undo_shelf_print, void_entry, work_job, work_request')
  assert.equal(sql("select string_agg(p.proname, ', ') from pg_proc p where p.pronamespace in ('public'::regnamespace, 'private'::regnamespace) and p.prosecdef and not coalesce(p.proconfig::text like '%search_path%', false)"), '')
})
