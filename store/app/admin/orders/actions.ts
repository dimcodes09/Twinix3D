'use server'
import { revalidatePath, updateTag } from 'next/cache'
import { okNo } from '@/lib/orders'
import { DOWN } from '@/lib/server/codes'
import { needToAct } from '@/lib/server/staff'
export async function moveOrder(no: string, to: 'confirmed' | 'cancelled') {
  try {
    const { db } = await needToAct('orders'); if (!okNo(no) || !['confirmed', 'cancelled'].includes(to)) return DOWN
    const { error } = await db.rpc('move_order', { p_no: no, p_to: to }); revalidatePath('/admin/orders')
    if (error?.message === 'not_possible') return 'This order has changed since you opened the page. It is up to date now.'
    if (error) throw error
    if (to === 'cancelled') updateTag('products')
  } catch (e) { console.error('moveOrder', e); return DOWN }
}
