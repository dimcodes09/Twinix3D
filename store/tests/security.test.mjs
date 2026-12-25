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
  const r = await db.auth.mfa.challengeAndVerify({ factorId: data.id, code: totp(data.totp.secret) }); assert.ifError(r.error); return data
}
const nothing = r => assert.ok(r.error || !r.data?.length, 'got data: ' + JSON.stringify(r.data))
const role = async db => (await db.rpc('my_role')).data
const address = { line: '12 Sample Road', city: 'Pune', state: 'Maharashtra', pin: '411001' }
let anon, asha, ravi, owner, maker, half
before(async () => {
  anon = make(); [asha, ravi, owner, maker, half] = await Promise.all(['asha', 'ravi', 'owner', 'maker', 'half'].map(signedIn))
  for (const [db, n, r] of [[owner, 'owner', 'owner'], [maker, 'maker', 'maker'], [half, 'half', 'owner']]) assert.ifError((await all.from('staff').insert({ user_id: db.id, email: mail(n), role: r })).error)
  await Promise.all([secondStep(owner), secondStep(maker)])
  for (const [db, n, p] of [[asha, 'Asha', '9876543210'], [ravi, 'Ravi', '9876500000']]) assert.ifError((await db.rpc('save_details', { p_name: n, p_phone: p, p_line: address.line, p_city: address.city, p_state: address.state, p_pin: address.pin })).error)
})
after(() => sql(`set session_replication_role = replica; delete from public.staff where email like '%-${run}@test.example'; set session_replication_role = origin; delete from auth.users where email like '%-${run}@test.example'`))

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
test('attempt limits count correctly, even when hit at the same moment', async () => {
  const r = await Promise.all(Array.from({ length: 20 }, () => all.rpc('take_attempt', { p_key: 'test' + run, p_max: 5, p_seconds: 60 }))); assert.equal(r.filter(x => x.data === true).length, 5)
})
test('every table is locked and no private function is open (also checks tables added in later steps)', () => {
  assert.equal(sql("select string_agg(relname, ', ') from pg_class where relnamespace = 'public'::regnamespace and relkind in ('r','p') and not relrowsecurity"), '')
  assert.equal(sql("select string_agg(c.relname, ', ') from pg_class c where c.relnamespace = 'public'::regnamespace and c.relkind in ('r','p') and not exists (select 1 from pg_policy p where p.polrelid = c.oid)"), '')
  assert.equal(sql("select coalesce(string_agg(p.proname, ', ' order by 1), '') from pg_proc p where p.pronamespace in ('public'::regnamespace, 'private'::regnamespace) and has_function_privilege('anon', p.oid, 'execute')"), '')
  assert.equal(sql("select string_agg(p.proname, ', ' order by p.proname) from pg_proc p where p.pronamespace in ('public'::regnamespace, 'private'::regnamespace) and has_function_privilege('authenticated', p.oid, 'execute')"), 'my_role, save_details, staff_role')
  assert.equal(sql("select string_agg(p.proname, ', ') from pg_proc p where p.pronamespace in ('public'::regnamespace, 'private'::regnamespace) and p.prosecdef and not coalesce(p.proconfig::text like '%search_path%', false)"), '')
})
