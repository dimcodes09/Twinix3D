'use server'
import { revalidatePath, updateTag } from 'next/cache'
import { after } from 'next/server'
import { couriers, okTracking, own } from '@/lib/courier'
import { okNo, type Status } from '@/lib/orders'
import { DOWN } from '@/lib/server/codes'
import { mailSoon } from '@/lib/server/mail'
import { needToAct } from '@/lib/server/staff'
const steps: Status[] = ['confirmed', 'printing', 'packed', 'shipped', 'delivered', 'cancelled']
/* from: the stage the person saw. If somebody else moved the order meanwhile, nothing happens */
export async function moveOrder(no: string, from: Status, to: Status, by?: { courier: string; number: string }) {
  try {
    const { db } = await needToAct('orders'); if (!okNo(no) || !steps.includes(to)) return DOWN
    let courier: string | null = null, tracking: string | null = null
    if (to === 'shipped' && by) {
      const c = couriers.find(c => c.name === by.courier); if (!c) return 'Choose the courier.'
      courier = c.name; tracking = c.name === own ? null : String(by.number ?? '').replace(/\s/g, '').toUpperCase() || null
      if (tracking ? !okTracking(tracking) : c.link) return tracking ? 'A tracking number has 4 to 40 letters and digits.' : `Add the tracking number from ${c.name}.`
    }
    const { error } = await db.rpc('move_order', { p_no: no, p_from: from, p_to: to, p_courier: courier, p_tracking: tracking }); revalidatePath('/admin', 'layout')
    if (error?.message === 'not_possible') return 'This order has changed since you opened the page. It is up to date now.'
    if (error?.message === 'no_business') return 'Packing makes the invoice, and that needs your business name, address and state. The owner can add them in Settings.'
    if (error?.message === 'other_state') return 'This order goes to another state, and without a GSTIN you may only send inside your own. Add your GSTIN in Settings, or cancel the order.'
    if (error?.message === 'no_courier') return 'Choose the courier.'
    if (error) throw error
    if (to === 'cancelled') updateTag('products')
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
