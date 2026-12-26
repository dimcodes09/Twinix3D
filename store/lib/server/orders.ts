import 'server-only'
import { createHash } from 'node:crypto'
import type { OrderLine, OrderView, Status } from '@/lib/orders'
import { capture, paymentsOf } from './razorpay'
import { office } from './supabase'

export const hash = (s: string) => createHash('sha256').update(s).digest('hex')
export const ORDER = 'id, no, status, pay, email, phone, name, city, pin, items, coupon, coupon_off, prepaid_off, shipping, total, days, rz_order, hold_until, paid_at, created_at, order_items(n, slug, name, what, colour, size, size_name, mat, price, qty)'
/* rz_order is not readable by customers' own sessions, so their list goes without it */
export const MINE = ORDER.replace('rz_order, ', '')
export type Row = { id: string; no: string; status: Status; pay: 'online' | 'cod'; email: string; phone: string; name: string; city: string; pin: string; items: number; coupon: string | null; coupon_off: number; prepaid_off: number; shipping: number; total: number; days: number; rz_order: string | null; hold_until: string | null; paid_at: string | null; created_at: string; order_items: (Omit<OrderLine, 'sizeName'> & { n: number; size_name: string })[] }
export const view = (o: Row): OrderView => ({
  no: o.no, at: o.created_at, status: o.status, pay: o.pay, items: o.items, coupon: o.coupon, couponOff: o.coupon_off, prepaidOff: o.prepaid_off, shipping: o.shipping, total: o.total, days: o.days, name: o.name, place: `${o.city} ${o.pin}`, paid: !!o.paid_at, holdUntil: o.hold_until,
  lines: [...o.order_items].sort((a, b) => a.n - b.n).map(({ slug, name, what, colour, size, size_name, mat, price, qty }) => ({ slug, name, what, colour, size, sizeName: size_name, mat, price, qty })),
})
export async function orderBy(no: string, keyHash?: string) {
  const q = office().from('orders').select(ORDER).eq('no', no), { data, error } = await (keyHash ? q.eq('key_hash', keyHash) : q).returns<Row[]>().maybeSingle()
  if (error) throw error
  return data
}
/* writes a payment down. The database decides what it means, and the same payment twice changes nothing. */
export async function record(p: { id: string; order_id: string; amount: number; method: string }) {
  const { data, error } = await office().rpc('record_payment', { p_rz_order: p.order_id, p_payment: p.id, p_amount: p.amount, p_method: p.method }); if (error) throw error
  return data as Status | null
}
/* asks Razorpay itself whether an order was paid */
export async function settle(rzOrder: string) {
  const all = await paymentsOf(rzOrder); let done = all.filter(p => p.status === 'captured')
  if (!done.length) { const held = all.find(p => p.status === 'authorized'); if (held) done = [await capture(held)] }
  for (const p of done) if (p.currency === 'INR') await record({ ...p, order_id: rzOrder })
  return done.length
}
/* finds money nobody told us about, for example when our site was down as Razorpay called */
export async function sweep(max: number) {
  const { data, error } = await office().from('orders').select('no, rz_order').in('status', ['unpaid', 'expired']).not('rz_order', 'is', null).gt('created_at', new Date(Date.now() - 4 * 864e5).toISOString()).order('checked_at', { ascending: true, nullsFirst: true }).limit(max) // longest unchecked first, so none is skipped
  if (error) throw error
  if (data.length) { const r = await office().from('orders').update({ checked_at: new Date().toISOString() }).in('no', data.map(o => o.no)); if (r.error) throw r.error }
  let found = 0, failed = 0
  for (const o of data) try { if (await settle(o.rz_order)) found++ } catch (e) { failed++; console.error('sweep', o.no, String(e)) }
  return { looked: data.length, found, failed }
}
