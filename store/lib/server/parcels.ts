import 'server-only'
/* The only file that talks to Shiprocket: prices, booking, labels, tracking. Shiprocket has no test mode and every booking costs money, so until launch only the practice courier (npm run bank) is allowed. */
import { after } from 'next/server'
import { timingSafeEqual } from 'node:crypto'
import { isPreview } from '@/lib/settings'
import type { Price } from '@/lib/courier'
import { hash } from './orders'
import { office } from './supabase'

const { SHIPROCKET_URL: other, SHIPROCKET_EMAIL: email, SHIPROCKET_PASSWORD: password, SHIPROCKET_HOOK_TOKEN: hook, SHIPROCKET_PICKUP: nick, SUPABASE_URL: db } = process.env
const here = /^http:\/\/(localhost|127\.0\.0\.1):\d+$/
export const practiceAt = other && here.test(other) && here.test(db ?? '') ? other : ''
export const shipOn = !!(email && password) && (!!practiceAt || (!other && !isPreview))
/* a sentence the person at the desk can read */
export class Say extends Error {}
class No extends Error { constructor(public status: number, public why: string, at: string) { super(`Shiprocket ${at}: ${status} ${why}`) } }

let token = '', until = 0
const base = (practiceAt || 'https://apiv2.shiprocket.in') + '/v1/external'
async function call(path: string, body?: object, auth = true) {
  return fetch(base + path, { method: body ? 'POST' : 'GET', headers: { 'Content-Type': 'application/json', ...(auth && { Authorization: 'Bearer ' + token }) }, body: body && JSON.stringify(body), cache: 'no-store', signal: AbortSignal.timeout(20000) })
}
async function login() {
  const r = await call('/auth/login', { email, password }, false), j = await r.json().catch(() => ({})); if (!r.ok || !j.token) throw new Say(r.status === 429 ? 'Shiprocket is busy. Try again in a minute.' : 'Shiprocket does not accept the email and password. The owner has to check them.')
  token = j.token; until = Date.now() + 8 * 864e5 // it lasts 10 days
}
async function ask<T>(path: string, body?: object): Promise<T> {
  if (!shipOn) throw new Say('Shiprocket is not connected yet.')
  if (Date.now() > until) await login()
  let r = await call(path, body); if (r.status === 401) { await login(); r = await call(path, body) }
  const t = await r.text(); let j: any = {}; try { j = t ? JSON.parse(t) : {} } catch { /* not JSON */ }
  if (!r.ok) throw new No(r.status, [j.message ?? t.slice(0, 200), ...Object.values(j.errors ?? {}).flat()].join(' ').slice(0, 300), path.replace(/[\w-]{8,}/g, '…'))
  return j
}
type Place = { pickup_location: string; pin_code: string | number; is_primary_location?: number }
let place: Place | null = null, asked = 0
async function pickup() {
  if (place && Date.now() - asked < 6e5) return place
  const l = (await ask<{ data?: { shipping_address?: Place[] } }>('/settings/company/pickup')).data?.shipping_address ?? []
  const p = nick ? l.find(x => x.pickup_location === nick) : l.find(x => x.is_primary_location) ?? l[0]; if (!p) throw new Say('Add your pickup address at Shiprocket first.')
  asked = Date.now(); return place = p
}

export type Box = { grams: number; long: number; wide: number; high: number }
type Item = { n: number; slug: string; name: string; colour: string; size_name: string; price: number; qty: number }
type Order = { id: string; no: string; status: string; pay: 'online' | 'cod'; paid_at: string | null; total: number; email: string; phone: string; name: string; line: string; city: string; state: string; pin: string; gstin: string; order_items: Item[]; invoices: { no: string; issued_at: string; lines: { hsn: string }[] } | null }
type Parcel = Box & { id: string; ref: string; order_id: string; return_id: string | null; courier_id: number; courier: string; sr_order: number | null; sr_shipment: number | null; awb: string | null; label: string | null; status: string; created_at: string }
const WHAT = 'id, no, status, pay, paid_at, total, email, phone, name, line, city, state, pin, gstin, order_items(n, slug, name, colour, size_name, price, qty), invoices(no, issued_at, lines)'
const P = 'id, ref, order_id, return_id, grams, long, wide, high, courier_id, courier, sr_order, sr_shipment, awb, label, status, created_at'
async function load(no: string, ret?: string | null) {
  const all = office(), { data: o, error } = await all.from('orders').select(WHAT).eq('no', no).returns<Order[]>().maybeSingle(); if (error) throw error; if (!o) throw new Say('This order is not here any more.')
  let items = o.order_items; const cash = o.pay === 'cod' && !o.paid_at && !ret
  if (ret) { const { data: t, error: e } = await all.from('returns').select('items').eq('id', ret).eq('order_id', o.id).maybeSingle<{ items: { n: number; qty: number }[] }>(); if (e) throw e; items = o.order_items.flatMap(i => { const w = t?.items.find(x => x.n === i.n); return w ? [{ ...i, qty: w.qty }] : [] }) }
  return { o, items, cash, value: ret ? items.reduce((s, i) => s + i.price * i.qty, 0) : o.total }
}
const kg = (b: Box) => b.grams / 1000

/* what each courier would take for this parcel, cheapest first */
export async function prices(no: string, ret: string | null, b: Box): Promise<Price[]> {
  const { o, cash, value } = await load(no, ret), from = await pickup()
  const q = new URLSearchParams({ pickup_postcode: String(from.pin_code), delivery_postcode: o.pin, weight: String(kg(b)), cod: cash ? '1' : '0', declared_value: String(value), length: String(b.long), breadth: String(b.wide), height: String(b.high) })
  type C = { courier_company_id: number; courier_name: string; rate: number | string; estimated_delivery_days?: string; etd?: string; cod?: number; blocked?: number; rating?: number }
  let l: C[]; try { l = (await ask<{ data?: { available_courier_companies?: C[] } }>('/courier/serviceability/?' + q)).data?.available_courier_companies ?? [] } catch (e) { if (e instanceof No && (e.status === 404 || e.status === 422)) l = []; else throw e }
  return l.filter(c => Number(c.rate) > 0 && !c.blocked && (!cash || c.cod)).map(c => ({ id: c.courier_company_id, name: String(c.courier_name).slice(0, 60), rate: Number(c.rate), days: String(c.estimated_delivery_days ?? '').replace(/\D/g, ''), rating: Number(c.rating) || 0 })).sort((a, b) => a.rate - b.rate).slice(0, 12)
}
const set = async (id: string, p: object) => { const { error } = await office().rpc('parcel_set', { p_id: id, p }); if (error) throw error }
type Ship = { data?: { awb?: string | null; courier?: string | null; label_url?: string | null } }
const shown = async (c: Parcel) => (await ask<Ship>('/shipments/' + c.sr_shipment)).data

/* Books a parcel. Every answer is written down at once, so pressing the button again goes on where it stopped and never books twice */
export async function book(id: string, no: string): Promise<string> {
  const all = office(), { data: c, error } = await all.from('parcels').select(P).eq('id', id).returns<Parcel[]>().single(); if (error) throw error; if (c.awb) return c.awb
  const { o, items, cash, value } = await load(no, c.return_id); let awb = '', courier = c.courier, label = ''
  try {
    if (!c.sr_shipment) {
      const day = (d: Date) => new Date(+d + 5.5 * 36e5).toISOString().slice(0, 16).replace('T', ' ')
      const r = await ask<{ order_id?: number; shipment_id?: number; message?: string }>('/orders/create/adhoc', { // the same order_id twice gives the same order back
        order_id: c.ref, order_date: day(new Date(c.created_at)), pickup_location: (await pickup()).pickup_location, billing_customer_name: o.name, billing_last_name: '', billing_address: o.line, billing_city: o.city.slice(0, 30), billing_pincode: o.pin, billing_state: o.state, billing_country: 'India', billing_email: o.email, billing_phone: o.phone, ...(o.gstin && { customer_gstin: o.gstin }), shipping_is_billing: true,
        order_items: items.map(i => ({ name: `${i.name}, ${i.colour}, ${i.size_name}`.replace(/[<>]/g, '').slice(0, 200), sku: `${i.n}-${i.slug}`.slice(0, 50), units: i.qty, selling_price: i.price, ...(o.invoices?.lines[0]?.hsn && { hsn: o.invoices.lines[0].hsn }) })),
        payment_method: cash ? 'COD' : 'Prepaid', sub_total: value, ...(o.invoices && !c.return_id && { invoice_number: o.invoices.no }), length: c.long, breadth: c.wide, height: c.high, weight: kg(c),
      })
      if (!r.order_id || !r.shipment_id) throw new No(200, r.message ?? 'no number came back', 'create')
      c.sr_order = r.order_id; c.sr_shipment = r.shipment_id; await set(id, { sr_order: r.order_id, sr_shipment: r.shipment_id })
    } else { const s = await shown(c); if (s?.awb) { awb = s.awb; courier = s.courier || courier } } // the last try may have worked although the answer got lost
    if (!awb) {
      type A = { awb_assign_status?: number; status_code?: number; message?: string; response?: { data?: { awb_code?: string; courier_name?: string; awb_assign_error?: string } } }
      let a: A; try { a = await ask<A>('/courier/assign/awb', { shipment_id: c.sr_shipment, courier_id: c.courier_id, is_return: 0 }) } catch (e) { if (!(e instanceof No) || e.status >= 500) throw e; a = { message: e.why } }
      const d = a.response?.data, had = /already assigned with awb\s*-\s*([\w-]+)/i.exec(a.message ?? d?.awb_assign_error ?? '')
      if (a.awb_assign_status === 1 && d?.awb_code) { awb = d.awb_code; courier = d.courier_name || courier } else if (had) awb = had[1]
      else throw new Say(a.status_code === 350 || /recharge|wallet/i.test(a.message ?? '') ? 'There is not enough money in your Shiprocket wallet. Add some there, then press the button again.' : `Shiprocket could not book this courier. ${(d?.awb_assign_error || a.message || 'Choose another one.').slice(0, 200)}`)
    }
    if (!/^[\w-]{4,40}$/.test(awb)) throw Error('strange tracking number')
    await set(id, { awb, courier: String(courier).slice(0, 60), problem: '' })
  } catch (e) { const say = e instanceof Say ? e.message : e instanceof No ? `Shiprocket says: ${e.why}` : 'Shiprocket did not answer. Press the button again, it will not be booked twice.'; console.error('book', c.ref, String(e)); await set(id, { problem: say }); throw new Say(say) }
  // booked. What follows can be done again later
  let when = '', problem = ''
  try { const r = await ask<{ pickup_status?: number; response?: { pickup_scheduled_date?: string } }>('/courier/generate/pickup', { shipment_id: [c.sr_shipment] }); when = r.response?.pickup_scheduled_date ?? '' } catch (e) { if (!(e instanceof No && /already in pickup/i.test(e.why))) { problem = 'The pickup was not booked. Ask for it at Shiprocket.'; console.error('pickup', c.ref, String(e)) } }
  try { label = await labelOf(c.sr_shipment!) } catch (e) { console.error('label', c.ref, String(e)) }
  await set(id, { pickup: String(when).slice(0, 80), problem, ...(label && { label }) }); return awb
}
async function labelOf(shipment: number) { const r = await ask<{ label_created?: number; label_url?: string }>('/courier/generate/label', { shipment_id: [shipment] }), u = r.label_url ?? ''; if (!(u.startsWith('https://') || (practiceAt && u.startsWith(practiceAt)))) throw Error('no label'); return u }
export async function label(id: string) {
  const { data: c, error } = await office().from('parcels').select(P).eq('id', id).returns<Parcel[]>().single(); if (error) throw error
  const u = await labelOf(c.sr_shipment!).catch(e => { console.error('label', c.ref, String(e)); throw new Say('Shiprocket has no label yet. Try again in a minute.') }); await set(id, { label: u })
}
/* before it is picked up. Shiprocket gives the money back in a few days */
export async function cancelParcel(id: string) {
  const { data: c, error } = await office().from('parcels').select(P).eq('id', id).returns<Parcel[]>().single(); if (error) throw error; if (!['open', 'booked'].includes(c.status)) throw new Say('The courier has this parcel already.')
  if (c.sr_order) try { await ask('/orders/cancel', { ids: [c.sr_order] }) } catch (e) { console.error('cancelParcel', c.ref, String(e)); throw new Say(e instanceof No ? `Shiprocket says: ${e.why}` : 'Shiprocket did not answer. Try again in a minute.') }
  await set(id, { off: true })
}
/* a box was changed after a try that never got an answer: is the old one booked after all? If not, it is closed there */
export async function closeOld(no: string, ret: string | null, b: Box) {
  const all = office(), { data: o } = await all.from('orders').select('id').eq('no', no).maybeSingle(); if (!o) return
  const q = all.from('parcels').select(P).eq('order_id', o.id).eq('status', 'open'), { data: c, error } = await (ret ? q.eq('return_id', ret) : q.is('return_id', null)).returns<Parcel[]>().maybeSingle(); if (error) throw error
  if (!c?.sr_shipment || (c.grams === b.grams && c.long === b.long && c.wide === b.wide && c.high === b.high)) return
  const s = await shown(c); if (s?.awb) { await take(c, s); throw new Say('The last try did book it after all, with the old box. Look at it below. You can cancel it there.') }
  await ask('/orders/cancel', { ids: [c.sr_order] }).catch(e => console.error('closeOld', String(e)))
}

const take = (c: Parcel, s: { awb?: string | null; courier?: string | null }) => set(c.id, { awb: s.awb, courier: String(s.courier || c.courier).slice(0, 60), problem: 'This was booked although the answer got lost. Check at Shiprocket that a pickup is booked.' })
/* before an order is cancelled or sent another way: was the last try booked after all? Then this says so. If not, it is closed there too. When Shiprocket does not answer, checkParcels looks again later */
export async function loose(no: string, ret: string | null) {
  if (!shipOn) return
  try {
    const q = office().from('parcels').select(P + ', orders!inner(no)').eq('orders.no', no).eq('status', 'open').not('sr_shipment', 'is', null), { data: c, error } = await (ret ? q.eq('return_id', ret) : q.is('return_id', null)).returns<Parcel[]>().maybeSingle(); if (error) throw error; if (!c) return
    const s = await shown(c); if (s?.awb) { await take(c, s); return 'The last try did book a parcel after all. Look at it below, and cancel it first if you do not need it.' }
    await ask('/orders/cancel', { ids: [c.sr_order] }); await set(c.id, { off: true })
  } catch (e) { console.error('loose', no, String(e)) }
}

/* asks Shiprocket where a parcel is, and tells the database. The webhook only says that there is something to ask */
async function track(awb: string) {
  type T = { tracking_data?: { track_status?: number; shipment_status?: number | string; error?: string; shipment_track?: { current_status?: string }[]; shipment_track_activities?: { date?: string; activity?: string; location?: string; 'sr-status-label'?: string }[] | null } }
  const t = (await ask<T>('/courier/track/awb/' + encodeURIComponent(awb))).tracking_data, off = /cancel/i.test(t?.error ?? ''), code = off ? 8 : Number(t?.shipment_status); if (!t || (!off && (!t.track_status || !Number.isInteger(code)))) return null
  const a = [...(t.shipment_track_activities ?? [])].sort((x, y) => String(y.date).localeCompare(String(x.date)))[0], at = a?.date ? new Date(a.date.replace(' ', 'T') + '+05:30') : new Date()
  const { data, error } = await office().rpc('parcel_news', { p_awb: awb, p_code: code, p_say: a?.activity || t.shipment_track?.[0]?.current_status || '', p_place: a?.location ?? '', p_at: (isNaN(+at) ? new Date() : at).toISOString() }); if (error) throw error
  after(async () => (await import('./mail')).mailSoon()); return data as string | null
}
export async function checkParcels(max: number, awb?: string) {
  if (!shipOn) return 0
  const all = office(), q = all.from('parcels').select('id, awb').in('status', ['booked', 'moving']).order('checked_at', { ascending: true, nullsFirst: true }).limit(max), { data, error } = await (awb ? q.eq('awb', awb) : q); if (error) throw error
  // tries that never got an answer: a booking costs money, so it must not be forgotten
  const old = awb ? null : await all.from('parcels').select(P).in('status', ['open', 'off']).is('awb', null).not('sr_shipment', 'is', null).gt('created_at', new Date(Date.now() - 7 * 864e5).toISOString()).order('checked_at', { ascending: true, nullsFirst: true }).limit(max).returns<Parcel[]>(); if (old?.error) throw old.error
  const lost = old?.data ?? []; if (!data.length && !lost.length) return 0
  const r = await all.rpc('parcels_checked', { p_ids: [...data, ...lost].map(x => x.id) }); if (r.error) throw r.error
  for (const c of lost) try { const s = await shown(c); if (s?.awb) await take(c, s) } catch (e) { console.error('lost parcel', c.ref, String(e)) }
  let n = 0; for (const x of data) try { if (await track(x.awb)) n++ } catch (e) { console.error('track', String(e)) }
  return n
}
export const hookKnown = (given: string) => !!hook && timingSafeEqual(Buffer.from(hash(given)), Buffer.from(hash(hook)))
