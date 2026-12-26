'use server'
import { updateTag } from 'next/cache'
import type { Ready } from '@/lib/products'
import { needToAct } from '@/lib/server/staff'
/* returns the new count, or null when it could not be saved */
export async function addStock(id: string, r: Omit<Ready, 'qty'>, by: number) {
  try {
    const { db } = await needToAct('stock'); if (by !== 1 && by !== -1) return null
    const { data, error } = await db.rpc('add_stock', { p_id: id, p_colour: r.colour, p_size: r.size, p_mat: r.mat, p_by: by }); if (error || data === null) throw error ?? Error('no such stock line')
    updateTag('products'); return data as number
  } catch (e) { console.error('addStock', e); return null }
}
