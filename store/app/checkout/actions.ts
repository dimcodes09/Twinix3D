'use server'
import { updateTag } from 'next/cache'
import { after } from 'next/server'
import { colours } from '@/lib/colours'
import { filled, okEmail, okGstin, okName, okPhone, okPin, pinIn, plain, states, tidyName, tidyPhone } from '@/lib/contact'
import { okKey, okNo, type Coupon, type OrderView } from '@/lib/orders'
import { DOWN, tidy } from '@/lib/server/codes'
import { allow, visitor } from '@/lib/server/limit'
import { mailSoon } from '@/lib/server/mail'
import { byLink, hash, orderBy, reviewsFor, settle, theirs, view, type Row } from '@/lib/server/orders'
import { keyId, newOrder, payOn, paySigned, script } from '@/lib/server/razorpay'
import { person, ROBOT } from '@/lib/server/robot'
import { shopRules } from '@/lib/server/rules'
import { office, writer } from '@/lib/server/supabase'
import { isPreview, onlyIn } from '@/lib/settings'
import type { Line } from '@/lib/store'

/* robot: the answer of the robot check, '' when it is off */
export type Ask = { key: string; prev?: string; robot?: string; lines: Line[]; coupon: string; pay: 'online' | 'cod'; total: number; to: Record<'email' | 'phone' | 'name' | 'line' | 'city' | 'state' | 'pin' | 'gstin', string> }
export type Pay = { key: string; order_id: string; amount: number; currency: 'INR'; name: string; description: string; timeout: number; script: string; prefill: { name: string; email: string; contact: string } }
/* already: an earlier press did go through, under this number. again: this try is used up, start a new one. coupon: what the code is worth now, or null when it is gone */
export type Placed = { error?: string; coupon?: Coupon | null; again?: true; already?: string; no?: string; pay?: Pay }

const NAME = 'Write your name without @, < or long numbers.'
const SLOW = 'That is a lot of tries. Please wait a while and try again.'
async function couponNow(code: string): Promise<Coupon | null> {
  if (!/^[A-Z0-9]{3,16}$/.test(code)) return null
  const { data, error } = await office().from('coupons').select('code, off, min:min_order, ends_on, active').eq('code', code).maybeSingle(); if (error) throw error
  const today = new Date(Date.now() + 5.5 * 36e5).toISOString().slice(0, 10)
  return data?.active && (!data.ends_on || data.ends_on >= today) ? { code: data.code, off: data.off, min: data.min } : null
}
export async function checkCoupon(raw: string): Promise<{ error?: string; coupon?: Coupon }> {
  try {
    if (!await allow('coupon', await visitor(), 40, 10)) return { error: SLOW }
    const coupon = await couponNow(String(raw).trim().toUpperCase()); return coupon ? { coupon } : { error: 'That code does not work.' }
  } catch (e) { console.error('checkCoupon', e); return { error: DOWN } }
}
export async function placeOrder(a: Ask): Promise<Placed> {
  /* before a try is replaced: was it paid after all? */
  const paidAfterAll = async (): Promise<Placed> => {
    const { data: o } = await office().from('orders').select('no, rz_order').eq('key_hash', hash(a.key)).maybeSingle()
    return o?.rz_order && await settle(o.rz_order).catch(e => { console.error('settle', String(e)); return 0 }) ? { already: o.no } : { again: true }
  }
  try {
    const t = (v: unknown, n: number) => plain(String(v ?? '')).replace(/\s+/g, ' ').trim().slice(0, n), to = { email: tidy(a.to?.email), phone: tidyPhone(t(a.to?.phone, 20)), name: t(tidyName(String(a.to?.name ?? '')), 80), line: t(a.to?.line, 200), city: t(a.to?.city, 60), state: t(a.to?.state, 60), pin: t(a.to?.pin, 6), gstin: t(a.to?.gstin, 15).toUpperCase() }
    if (!okEmail(to.email)) return { error: 'Check your email address.' }
    if (!okPhone(to.phone)) return { error: 'Add a 10-digit mobile number.' }
    if (!okName(to.name)) return { error: filled(to.name) ? NAME : 'Add your full name.' }
    if (!okPin(to.pin)) return { error: 'A pincode has 6 digits, like 411001.' }
    if (to.line.length < 5) return { error: 'Add your house number and street.' }
    if (!filled(to.city)) return { error: 'Add your city.' }
    if (!states.includes(to.state)) return { error: 'Choose your state.' }
    const rules = await shopRules(), home = onlyIn(rules); if (!isPreview && !rules.state) return { error: 'The shop is not open for orders yet.' } // the owner has not filled in the business
    if (home && to.state !== home) { updateTag('rules'); return { error: `For now we deliver inside ${home} only.` } }
    if (home && !pinIn(to.pin, home)) return { error: `This pincode is not in ${home}. For now we deliver inside ${home} only.` }
    if (to.gstin && !okGstin(to.gstin)) return { error: 'Check your GSTIN. It has 15 letters and numbers. Leave it empty if you do not need it.' }
    if (!okKey(a.key) || (a.prev && !okKey(a.prev)) || !['online', 'cod'].includes(a.pay) || !Number.isInteger(a.total) || !Array.isArray(a.lines) || !a.lines.length || a.lines.length > 30) return { error: DOWN }
    const lines = a.lines.map(l => ({ slug: String(l.slug), colour: String(l.colour), size: Number(l.size), mat: String(l.mat), qty: Number(l.qty) }))
    if (lines.some(l => !colours.some(c => c.id === l.colour) || !Number.isInteger(l.size) || !Number.isInteger(l.qty))) return { error: DOWN }
    if (a.pay === 'online' && !payOn) return { error: 'Paying online is not switched on yet. Choose cash on delivery.' }
    const here = await visitor(); if (!await allow('order-ip', here, 30, 60)) return { error: SLOW }
    if (!await person(a.robot, 'checkout')) return { error: ROBOT }
    if (!await allow('order', to.phone, 15, 60)) return { error: SLOW }

    const { data: { user } } = await (await writer('shop')).auth.getUser(), coupon = t(a.coupon, 16).toUpperCase(), all = office()
    const { data: o, error } = await all.rpc('place_order', { p: { key_hash: hash(a.key), prev: a.prev ? hash(a.prev) : '', request: hash(JSON.stringify([lines, coupon, a.pay, a.total, to])), user_id: user?.id ?? null, visitor: here === 'unknown' ? '' : hash(process.env.SUPABASE_SECRET_KEY + here), pay: a.pay, coupon, total: a.total, lines, ...to } })
    if (error) {
      const is = (w: string) => error.message === w
      if (is('start_over')) return paidAfterAll()
      if (is('sold_out') || is('gone')) { updateTag('products'); return { error: 'Something in your bag just sold out. Open your bag to see what is left.' } }
      if (is('price_changed')) { updateTag('products'); updateTag('rules'); return { error: 'A price changed while you were shopping. The total is up to date now. Check it, then try again.', ...(coupon && { coupon: await couponNow(coupon) }) } }
      if (is('coupon')) return { error: 'That coupon cannot be used for this order, so we took it off. Check the total, then try again.', coupon: null }
      if (is('cod_limit')) { updateTag('rules'); return { error: 'This order is too big for cash on delivery. Please pay online.' } }
      if (is('never_paid')) return { error: 'Several payments were started and not finished today, so we cannot hold more pieces right now. Choose cash on delivery, or message us and we help.' }
      if (is('too_many')) return { error: a.pay === 'cod' ? 'There are 4 cash orders with this mobile or email that we still have to confirm. Pay online, or wait until we have confirmed them.' : 'There are 4 unpaid orders with this mobile or email. Pay for one of them, or try again in 20 minutes.' }
      throw error
    }
    if (o.already) return { already: o.no }
    updateTag('products') // ready pieces went down
    if (o.status !== 'unpaid') { after(mailSoon); return { no: o.no } }
    if (o.seconds < 180) return paidAfterAll()
    let rz: string = o.rz_order
    if (!rz) try {
      rz = (await newOrder(o.no, o.total)).id
      const { data: mine, error: e2 } = await all.from('orders').update({ rz_order: rz }).eq('id', o.id).is('rz_order', null).select('no'); if (e2) throw e2
      if (!mine.length) rz = (await orderBy(o.no))!.rz_order! // a second click got there first
    } catch (e) { console.error('newOrder', e); await all.rpc('drop_order', { p_id: o.id }); return { error: 'Online payment is not answering. Nothing was charged. Try again in a minute, or choose cash on delivery.' } }
    return { no: o.no, pay: { key: keyId, order_id: rz, amount: o.total * 100, currency: 'INR', name: (await shopRules()).name, description: 'Order ' + o.no, timeout: o.seconds - 120, script, prefill: { name: to.name, email: to.email, contact: '+91' + to.phone } } }
  } catch (e) { console.error('placeOrder', e); return { error: DOWN } }
}
/* The payment window says it is done. We check its signature, then ask Razorpay itself. */
export async function confirmPayment(no: string, key: string, payment: string, sig: string): Promise<boolean> {
  try {
    if (!okNo(no) || !okKey(key)) return false
    const o = await byLink(no, key); if (!o?.rz_order) return false
    if (!paySigned(o.rz_order, String(payment), String(sig))) { console.error('confirmPayment: wrong signature for', no); return false }
    return !!o.paid_at || await settle(o.rz_order) > 0
  } catch (e) { console.error('confirmPayment', e); return false } // the webhook still comes
}
/* key: from the order link. Without one, the signed-in customer's own order. */
export async function seeOrder(no: string, key?: string): Promise<OrderView | null> {
  try {
    let o: Row | null = await theirs(no, key)
    if (key && o?.rz_order && !o.paid_at && await allow('settle', no, 30, 30) && await settle(o.rz_order).catch(e => { console.error('settle', String(e)); return 0 })) o = await theirs(no, key)
    return o && { ...view(o), reviews: (await reviewsFor([o])).get(o.id) }
  } catch (e) { console.error('seeOrder', e); throw Error('down') }
}
/* order numbers can be guessed, so the email or phone must match too, and guesses are counted */
export async function findOrder(no: string, contact: string): Promise<{ error?: string; order?: OrderView }> {
  try {
    const k = String(no).trim().toUpperCase(), c = tidy(contact); if (!okNo(k)) return { error: 'The order number starts with TX, like TX2001.' }
    if (!okEmail(c) && !okPhone(c)) return { error: 'Add the email or mobile number you ordered with.' }
    if (!await allow('find-ip', await visitor(), 30, 10) || !await allow('find', k + ' ' + await visitor(), 12, 60) || !await allow('find-who', okEmail(c) ? c : tidyPhone(c), 12, 60)) return { error: SLOW } // per person too, or somebody who knows a mobile number could try every order
    const o = await orderBy(k); if (!o || (o.email !== c && o.phone !== tidyPhone(c))) return { error: 'We cannot find an order with that number and that email or mobile.' }
    return { order: { ...view(o), ret: null, mayCancel: false, mayReturn: false } } // a return holds what they wrote and what we answered: only for the order link
  } catch (e) { console.error('findOrder', e); return { error: DOWN } }
}
