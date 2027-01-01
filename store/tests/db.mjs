/* What the tests of the local database share: people with a role, products, orders, and cleaning up after. */
import { unbook } from './books.mjs'
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { createHash, randomBytes, randomUUID } from 'node:crypto'
import { createClient } from '@supabase/supabase-js'
const { SUPABASE_URL: url, SUPABASE_PUBLISHABLE_KEY: pub, SUPABASE_SECRET_KEY: secret } = process.env
if (!/127\.0\.0\.1|localhost/.test(url)) throw Error('Only run this on the local database.')
export const run = randomUUID().slice(0, 6), mail = n => `${n}-${run}@test.example`, make = (key = pub) => createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } }), all = make(secret)
export const sql = q => execFileSync('docker', ['exec', '-i', 'supabase_db_twinix', 'psql', '-U', 'postgres', '-qAt', '-v', 'ON_ERROR_STOP=1', '-c', q], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim(), json = q => JSON.parse(sql(`select coalesce(json_agg(x), '[]') from (${q}) x`))
export async function signedIn(name, role) {
  const { data, error } = await all.auth.admin.generateLink({ type: 'magiclink', email: mail(name) }); assert.ifError(error)
  const db = make(), r = await db.auth.verifyOtp({ email: mail(name), token: data.properties.email_otp, type: 'email' }); assert.ifError(r.error); db.id = r.data.user.id
  if (role) { assert.ifError((await all.from('staff').insert({ user_id: db.id, email: mail(name), role })).error); assert.ifError((await all.rpc('open_admin', { p_session: JSON.parse(Buffer.from(r.data.session.access_token.split('.')[1], 'base64url')).session_id })).error) }
  return db
}
export const nothing = r => assert.ok(r.error || !r.data?.length, 'got data: ' + JSON.stringify(r.data)), key = () => createHash('sha256').update(randomBytes(9)).digest('hex'), rzId = p => p + '_' + randomBytes(7).toString('hex'), good = r => { assert.ifError(r.error); return r.data }, says = (r, w) => assert.equal(r.error?.message, w)
let who = 0; export const someone = () => { const n = String(++who).padStart(4, '0'); return { email: mail('c' + n), phone: '6' + String(parseInt(run, 16) % 1e5).padStart(5, '0') + n } }
export const REG = { legal_name: 'Test Prints', address: '1 Test Lane, Pune 411001', state: 'Maharashtra', gstin: '27AAPFU0939F1ZV', hsn: '3926', gst_rate: 18, email: '' }, UNREG = { ...REG, gstin: '' }
export const shop = o => sql(`set session_replication_role = replica; update public.shop_settings set ${Object.entries(o).map(([k, v]) => `${k} = ${typeof v === 'number' ? v : `'${v}'`}`).join(', ')}`), wasShop = () => json('select legal_name, address, state, gstin, hsn, gst_rate, email from public.shop_settings')[0]
export const thing = async (owner, name, price, stock = 0, o = {}) => { const id = randomUUID(), r = await owner.rpc('save_product', { p: { id, live: true, name, what: 'Test ' + run, about: '', cat: 'Desk', price, was: null, tag: null, hero: false, to_order: true, days: 4, grams: 100, hours: 10, colour: 'neel', light: false, plant: false, sizes: [{ name: 'Regular', mm: 100, add: 0 }, { name: 'Large', mm: 200, add: 0 }], materials: [{ id: 'pla', add: 0 }], theme: null, shot: '/shots/gaja', model: null, photos: [], ...o }, private_part: { cost: null, original: null, original_name: null, hsn: null, gst_rate: null }, stock: [{ colour: 'neel', size: 0, mat: 'pla', qty: stock }], seen: null }); return { id, slug: good(r), price } }
export const stock = (p, n) => sql(`update public.product_stock set qty = ${n} where product_id = '${p.id}'`)
export const left = p => Number(sql(`select coalesce(sum(qty), 0) from public.product_stock where product_id = '${p.id}'`))
let rules; export async function order(lines, o = {}) { // lines: [thing, how many, size]
  rules ??= json('select * from public.shop_settings')[0]; const items = lines.reduce((n, [p, q]) => n + p.price * q, 0), pay = o.pay ?? 'cod', pre = pay === 'online' ? Math.round(items * rules.prepaid_off / 100) : 0, total = items - pre + (items >= rules.free_shipping_from ? 0 : rules.shipping)
  const r = good(await all.rpc('place_order', { p: { key_hash: key(), prev: '', request: 'r', user_id: null, pay, coupon: '', total, lines: lines.map(([p, qty, size = 0]) => ({ slug: p.slug, colour: 'neel', size, mat: 'pla', qty })), name: 'Asha Rao Kumar', line: '12 Sample Road', city: 'Pune', state: 'Maharashtra', pin: '411001', gstin: '', ...someone(), ...o } })); return { ...r, id: r.id ?? sql(`select id from public.orders where no = '${r.no}'`), total }
}
export const payFor = async (o, rupees = o.total) => { const id = rzId('pay'); if (!o.rz) { o.rz = rzId('order'); assert.ifError((await all.from('orders').update({ rz_order: o.rz }).eq('no', o.no)).error) } good(await all.rpc('record_payment', { p_rz_order: o.rz, p_payment: id, p_amount: rupees * 100, p_method: 'upi' })); return id }
export const now = o => sql(`select status from public.orders where no = '${o.no}'`), many = (t, o) => json(`select x.* from public.${t} x join public.orders o on o.id = x.order_id where o.no = '${o.no}' order by x.${t === 'credit_notes' ? 'no' : ['refunds', 'returns', 'parcels'].includes(t) ? 'created_at' : 'id'}`)
export const move = (db, o, to, x = {}) => db.rpc('move_order', { p_no: o.no, p_from: x.from ?? now(o), p_to: to, p_courier: x.courier ?? null, p_tracking: x.tracking ?? null, p_shelf: x.shelf ?? false })
export const path = async (db, o, ...to) => { for (const t of to) good(await move(db, o, t, t === 'shipped' ? { courier: 'Delhivery', tracking: 'AB12345' } : {})); return o }
export const clean = () => unbook(sql, run) + sql(`set session_replication_role = replica; create temp table gone as select id from public.orders where email like '%-${run}@test.example';
  delete from public.print_fails where job_id in (select id from public.print_jobs where order_id in (select id from gone)); delete from public.return_upi where return_id in (select id from public.returns where order_id in (select id from gone)); update public.quote_files set return_id = null where return_id in (select id from public.returns where order_id in (select id from gone));
  ${['credit_notes', 'refunds', 'print_jobs', 'parcels', 'returns', 'invoices', 'emails', 'order_steps', 'reviews', 'order_flags', 'payments', 'order_costs', 'order_items'].map(t => `delete from public.${t} where order_id in (select id from gone);`).join(' ')} delete from public.orders where id in (select id from gone);
  delete from public.quote_files where visitor = 'test-${run}'; delete from public.printers where name like '%${run}'; delete from public.staff where email like '%-${run}@test.example'; delete from private.invoice_numbers where not exists (select 1 from public.invoices); set session_replication_role = origin; delete from public.products where what like '%${run}'; delete from auth.users where email like '%-${run}@test.example'`)
