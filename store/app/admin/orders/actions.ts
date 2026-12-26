'use server'
import { revalidatePath, updateTag } from 'next/cache'
import { after } from 'next/server'
import { couriers, okTracking, own } from '@/lib/courier'
import { okNo, type Status } from '@/lib/orders'
import { okId } from '@/lib/requests'
import type { Price } from '@/lib/courier'
import { DOWN } from '@/lib/server/codes'
import { mailSoon } from '@/lib/server/mail'
import { book, cancelParcel, checkParcels, closeOld, label, loose, prices, Say, type Box } from '@/lib/server/parcels'
import { sweepRefunds } from '@/lib/server/refunds'
import { needToAct } from '@/lib/server/staff'
const steps: Status[] = ['confirmed', 'printing', 'packed', 'shipped', 'delivered', 'cancelled', 'returned']
/* from: the stage the person saw. If somebody else moved the order meanwhile, nothing happens */
export async function moveOrder(no: string, from: Status, to: Status, by?: { courier: string; number: string }, shelf = false) {
  try {
    const { db } = await needToAct('orders'); if (!okNo(no) || !steps.includes(to)) return DOWN
    let courier: string | null = null, tracking: string | null = null
    if (to === 'shipped' && by) {
      const c = couriers.find(c => c.name === by.courier); if (!c) return 'Choose the courier.'
      courier = c.name; tracking = c.name === own ? null : String(by.number ?? '').replace(/\s/g, '').toUpperCase() || null
      if (tracking ? !okTracking(tracking) : c.link) return tracking ? 'A tracking number has 4 to 40 letters and digits.' : `Add the tracking number from ${c.name}.`
    }
    if (to === 'cancelled' || (to === 'shipped' && by)) { const late = await loose(no, null); if (late) { revalidatePath('/admin/orders'); return late } }
    const { error } = await db.rpc('move_order', { p_no: no, p_from: from, p_to: to, p_courier: courier, p_tracking: tracking, p_shelf: shelf === true })
    if (!error && to === 'cancelled') await sweepRefunds(5, no).catch(e => console.error('moveOrder', String(e))) // the money goes back at once
    revalidatePath('/admin', 'layout')
    if (error?.message === 'not_possible') return 'This order has changed since you opened the page. It is up to date now.'
    if (error?.message === 'no_business') return 'Packing makes the invoice, and that needs your business name, address and state. The owner can add them in Settings.'
    if (error?.message === 'other_state') return 'This order goes to another state, and without a GSTIN you may only send inside your own. Add your GSTIN in Settings, or cancel the order.'
    if (error?.message === 'no_courier') return 'Choose the courier.'
    if (error?.message === 'parcel_booked') return 'A parcel is booked for this order. Cancel the parcel first.'
    if (error?.message === 'owner_only') return 'Money has come in for this order, so only an owner can cancel it.'
    if (error) throw error
    if (to === 'cancelled' || to === 'returned') updateTag('products')
    after(mailSoon)
  } catch (e) { console.error('moveOrder', e); return DOWN }
}
export async function sendAgain(id: number) {
  try {
    const { db } = await needToAct('orders'), { error } = await db.rpc('send_again', { p_id: id }); if (error && error.message !== 'not_possible') throw error
    await mailSoon(); revalidatePath('/admin/orders')
  } catch (e) { console.error('sendAgain', e); return DOWN }
}
export async function closeFlag(id: number) {
  try {
    const { db } = await needToAct('orders'), { error } = await db.rpc('close_flag', { p_id: id }); revalidatePath('/admin/orders')
    if (error?.message === 'not_allowed') return 'Only an owner can do this.'
    if (error && error.message !== 'not_possible') throw error
  } catch (e) { console.error('closeFlag', e); return DOWN }
}
const CHANGED = 'This has changed since you opened the page. It is up to date now.'
/* Money back. rupees: may have paise. seen: how much had gone back on their screen, in paise, so a second press pays nothing twice. payment null: paid by hand, proof is the UPI or bank reference */
export async function giveBack(no: string, payment: string | null, rupees: number, seen: number, ret: string | null, proof: string) {
  try {
    const { db } = await needToAct('orders'), amount = Math.round(Number(rupees) * 100); if (!okNo(no) || (ret && !okId(ret))) return DOWN
    if (!Number.isFinite(amount) || amount < 100) return 'Give back at least ₹1.'
    if (!payment && String(proof).trim().length < 4) return 'Add the UPI or bank reference, so you can prove it later.'
    const { error } = await db.rpc('start_refund', { p_no: no, p_payment: payment, p_amount: amount, p_seen: seen, p_return: ret, p_proof: payment ? '' : String(proof).trim().slice(0, 60) }), is = (w: string) => error?.message === w
    if (!error && payment) await sweepRefunds(5, no).catch(e => console.error('giveBack', String(e)))
    revalidatePath('/admin', 'layout')
    if (is('too_much')) return 'That is more than what is left of this payment.'; if (is('not_allowed')) return 'Only an owner can give money back.'
    if (is('changed_elsewhere') || is('not_possible') || is('not_found')) return CHANGED
    if (error) throw error
    after(mailSoon)
  } catch (e) { console.error('giveBack', e); return DOWN }
}
type Answer = { how?: 'refund' | 'new'; back?: boolean; reply?: string; shelf?: boolean; courier?: string; tracking?: string }
export async function judgeReturn(id: string, seen: string, what: 'yes' | 'no' | 'here' | 'sent' | 'money' | 'close', a: Answer = {}) {
  try {
    const { db } = await needToAct('orders'); if (!okId(id) || !['yes', 'no', 'here', 'sent', 'money', 'close'].includes(what)) return DOWN
    const reply = String(a.reply ?? '').trim(), p: Record<string, unknown> = {}; if (reply.length > 600) return 'That is a bit long. Keep it under 600 letters.'
    if (what === 'yes') { if (a.how !== 'refund' && a.how !== 'new') return 'Choose money back or a new piece.'; Object.assign(p, { how: a.how, back: a.back === true, reply }) }
    if (what === 'no') { if (reply.length < 5) return 'Tell the customer why.'; p.reply = reply }
    if (what === 'here') p.shelf = a.shelf === true
    if (what === 'sent' && a.courier) {
      const c = couriers.find(c => c.name === a.courier); if (!c) return 'Choose the courier.'
      const t = c.name === own ? null : String(a.tracking ?? '').replace(/\s/g, '').toUpperCase() || null; if (t ? !okTracking(t) : c.link) return t ? 'A tracking number has 4 to 40 letters and digits.' : `Add the tracking number from ${c.name}.`
      p.courier = c.name; p.tracking = t
    }
    if ((what === 'sent' && a.courier) || what === 'money') { const { data: t } = await db.from('returns').select('orders(no)').eq('id', id).maybeSingle<{ orders: { no: string } }>(), late = t && await loose(t.orders.no, id); if (late) { revalidatePath('/admin/orders'); return late } }
    const { error } = await db.rpc('judge_return', { p_id: id, p_seen: seen, p_do: what, p }), is = (w: string) => error?.message === w; revalidatePath('/admin', 'layout')
    if (is('changed_elsewhere') || is('not_possible') || is('not_found')) return CHANGED; if (is('not_allowed')) return 'Only an owner can do this.'
    if (is('not_printed')) return 'The new piece is not printed yet. It is in the print queue.'; if (is('parcel_booked')) return 'A parcel is booked for the new piece. Cancel the parcel first.'; if (is('no_courier')) return 'Choose the courier.'
    if (error) throw error
    updateTag('products'); after(mailSoon)
  } catch (e) { console.error('judgeReturn', e); return DOWN }
}

/* ---------- parcels with Shiprocket ---------- */
const whole = (v: unknown, max: number) => Number.isInteger(v) && (v as number) >= 1 && (v as number) <= max
const okBox = (b: Box) => !!b && whole(b.grams, 50000) && whole(b.long, 200) && whole(b.wide, 200) && whole(b.high, 200)
const BOX = 'Fill in the weight and all three sides of the packed box.'
const told = (at: string, e: unknown) => { if (e instanceof Say) return e.message; console.error(at, String(e)); return String(e).includes('Shiprocket') ? 'Shiprocket did not accept this. ' + String(e).replace(/^.*?: \d+ /, '').slice(0, 200) : DOWN }
export async function askPrices(no: string, ret: string | null, b: Box): Promise<{ error?: string; list?: Price[] }> {
  try { await needToAct('orders'); if (!okNo(no) || (ret && !okId(ret))) return { error: DOWN }; if (!okBox(b)) return { error: BOX }; return { list: await prices(no, ret, b) } } catch (e) { return { error: told('askPrices', e) } }
}
export async function bookParcel(no: string, ret: string | null, b: Box, courier: number, seen: number) {
  try {
    const { db } = await needToAct('orders'); if (!okNo(no) || (ret && !okId(ret))) return DOWN; if (!okBox(b)) return BOX
    const c = (await prices(no, ret, b)).find(x => x.id === courier); if (!c) return 'This courier does not take the parcel any more. Look at the prices again.'
    if (c.rate > seen) return `The price of ${c.name} went up to ₹${c.rate}. Look at the prices again.`
    await closeOld(no, ret, b)
    const { data, error } = await db.rpc('open_parcel', { p_no: no, p_return: ret, p: { grams: b.grams, long: b.long, wide: b.wide, high: b.high, courier_id: c.id, courier: c.name, rate: c.rate } })
    if (error?.message === 'not_possible' || error?.message === 'parcel_booked') return CHANGED; if (error) throw error
    await book(data as string, no)
  } catch (e) { return told('bookParcel', e) } finally { revalidatePath('/admin/orders') }
}
export async function dropParcel(id: string) { try { await needToAct('orders'); if (!okId(id)) return DOWN; await cancelParcel(id) } catch (e) { return told('dropParcel', e) } finally { revalidatePath('/admin/orders') } }
export async function newLabel(id: string) { try { await needToAct('orders'); if (!okId(id)) return DOWN; await label(id) } catch (e) { return told('newLabel', e) } finally { revalidatePath('/admin/orders') } }
export async function whereIsIt(awb: string) { try { await needToAct('orders'); await checkParcels(1, String(awb)); after(mailSoon) } catch (e) { return told('whereIsIt', e) } finally { revalidatePath('/admin', 'layout') } }
