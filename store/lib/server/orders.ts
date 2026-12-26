import 'server-only'
import { after } from 'next/server'
import { createHash, createHmac, timingSafeEqual } from 'node:crypto'
import { okKey, okNo } from '@/lib/orders'
import type { Bill, OrderLine, OrderView, Said, Status } from '@/lib/orders'
import { capture, paymentsOf } from './razorpay'
import { office, writer } from './supabase'

export const hash = (s: string) => createHash('sha256').update(s).digest('hex')
export const ORDER = 'id, no, status, pay, email, phone, name, city, pin, items, coupon, coupon_off, prepaid_off, shipping, total, days, rz_order, hold_until, paid_at, created_at, courier, tracking, asked, order_steps(id, status, at), invoices(no), order_items(n, slug, name, what, colour, size, size_name, mat, price, qty, product_id)'
/* rz_order is not readable by customers' own sessions, so their list goes without it */
export const MINE = ORDER.replace('rz_order, ', '')
export type Row = { id: string; no: string; status: Status; pay: 'online' | 'cod'; email: string; phone: string; name: string; city: string; pin: string; items: number; coupon: string | null; coupon_off: number; prepaid_off: number; shipping: number; total: number; days: number; rz_order: string | null; hold_until: string | null; paid_at: string | null; created_at: string; courier: string | null; tracking: string | null; asked: string | null; order_steps: { id: number; status: Status; at: string }[]; invoices: { no: string } | null; order_items: (Omit<OrderLine, 'sizeName'> & { n: number; size_name: string; product_id: string | null })[] }
export const view = (o: Row): OrderView => ({
  no: o.no, at: o.created_at, status: o.status, pay: o.pay, items: o.items, coupon: o.coupon, couponOff: o.coupon_off, prepaidOff: o.prepaid_off, shipping: o.shipping, total: o.total, days: o.days, name: o.name, place: `${o.city} ${o.pin}`, paid: !!o.paid_at, holdUntil: o.hold_until, courier: o.courier, tracking: o.tracking, asked: o.asked, invoice: o.invoices?.no ?? null, steps: [...o.order_steps].sort((a, b) => a.id - b.id).map(({ status, at }) => ({ status, at })),
  lines: [...o.order_items].sort((a, b) => a.n - b.n).map(({ slug, name, what, colour, size, size_name, mat, price, qty, product_id }) => ({ slug, name, what, colour, size, sizeName: size_name, mat, price, qty, gone: !product_id })),
})
export async function orderBy(no: string, keyHash?: string) {
  const q = office().from('orders').select(ORDER).eq('no', no), { data, error } = await (keyHash ? q.eq('key_hash', keyHash) : q).returns<Row[]>().maybeSingle()
  if (error) throw error
  return data
}
/* Links in emails need a secret of their own: the database holds only a fingerprint of the first one. This one can be worked out again from the order number, but only here. */
export const mailKey = (no: string) => process.env.LINK_SECRET ? createHmac('sha256', process.env.LINK_SECRET).update('order:' + no).digest('hex').slice(0, 32) : ''
export function byLink(no: string, key: string) { const k = mailKey(no); return k && timingSafeEqual(Buffer.from(k), Buffer.from(key)) ? orderBy(no) : orderBy(no, hash(key)) }
/* the order a visitor may open: with the key from its link, or as the signed-in customer who made it */
export async function theirs(no: string, key?: string): Promise<Row | null> {
  if (!okNo(no) || (key && !okKey(key))) return null; if (key) return byLink(no, key)
  const db = await writer('shop'), { data: { user } } = await db.auth.getUser(); if (!user) return null
  const { data, error } = await db.from('orders').select(MINE).eq('no', no).eq('user_id', user.id).returns<Row[]>().maybeSingle(); if (error) throw error
  return data
}
export async function reviewsFor(orders: Row[]) {
  const ids = orders.filter(o => o.status === 'delivered').map(o => o.id); if (!ids.length) return new Map<string, Said[]>()
  const { data, error } = await office().from('reviews').select('order_id, stars, say, status, products(slug)').in('order_id', ids).returns<(Omit<Said, 'slug'> & { order_id: string; products: { slug: string } })[]>(); if (error) throw error
  return new Map(ids.map(id => [id, data.filter(r => r.order_id === id).map(({ stars, say, status, products }) => ({ slug: products.slug, stars, say, status }))]))
}
export const BILL = 'no, at:issued_at, interstate, taxable, cgst, sgst, igst, total, seller, buyer, lines, orders(no, pay)'
export const bill = ({ orders: { no, pay }, ...b }: Omit<Bill, 'order' | 'paid'> & { orders: { no: string; pay: 'online' | 'cod' } }): Bill => ({ ...b, order: no, paid: pay })
/* writes a payment down. The database decides what it means, and the same payment twice changes nothing. */
export async function record(p: { id: string; order_id: string; amount: number; method: string }) {
  const { data, error } = await office().rpc('record_payment', { p_rz_order: p.order_id, p_payment: p.id, p_amount: p.amount, p_method: p.method }); if (error) throw error
  after(async () => (await import('./mail')).mailSoon())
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
