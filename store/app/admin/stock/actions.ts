'use server'
import { revalidatePath, updateTag } from 'next/cache'
import type { Ready } from '@/lib/products'
import { okId } from '@/lib/requests'
import { DOWN } from '@/lib/server/codes'
import { needToAct } from '@/lib/server/staff'
/* returns the new count, or null when it could not be saved */
export async function addStock(id: string, r: Omit<Ready, 'qty'>, by: number) {
  try {
    const { db } = await needToAct('stock'); if (by !== 1 && by !== -1) return null
    const { data, error } = await db.rpc('add_stock', { p_id: id, p_colour: r.colour, p_size: r.size, p_mat: r.mat, p_by: by }); if (error || data === null) throw error ?? Error('no such stock line')
    updateTag('products'); return data as number
  } catch (e) { console.error('addStock', e); return null }
}
const word = (v: unknown) => typeof v === 'string' && /^[a-z]{2,20}$/.test(v), whole = (v: unknown, a: number, b: number) => Number.isInteger(v) && (v as number) >= a && (v as number) <= b
/* seen: the grams on their screen. If a print finished meanwhile, nothing is saved */
export async function countFilament(p: { mat: string; colour: string; grams: number; seen: number; low: number }): Promise<string | undefined> {
  try {
    const { db } = await needToAct('stock'); if (!word(p?.mat) || !word(p.colour) || !whole(p.seen, -1e8, 1e8)) return DOWN; if (!whole(p.grams, 0, 1e6)) return 'How many grams are there? Use a whole number.'; if (!whole(p.low, 0, 1e5)) return 'Say below how many grams we should warn you.'
    const { error } = await db.rpc('count_filament', { p_mat: p.mat, p_colour: p.colour, p_grams: p.grams, p_seen: p.seen, p_low: p.low }); revalidatePath('/admin', 'layout')
    if (error?.message === 'changed_elsewhere') return 'A print used some of it while this was open. Weigh it again.'; if (error) throw error
  } catch (e) { console.error('countFilament', e); return DOWN }
}
export async function printedForShelf(p: { key: string; slug: string; colour: string; size: number; mat: string; qty: number; grams: number }): Promise<string | undefined> {
  try {
    const { db } = await needToAct('stock'); if (!okId(p?.key) || !/^[a-z0-9-]{1,80}$/.test(p.slug) || !word(p.colour) || !word(p.mat) || !whole(p.size, 0, 9)) return DOWN; if (!whole(p.qty, 1, 999)) return 'How many did you print?'; if (!whole(p.grams, 0, 1e6)) return 'How much filament did it take? Use whole grams.'
    const { error } = await db.rpc('shelf_print', { p: { key: p.key, slug: p.slug, colour: p.colour, size: p.size, mat: p.mat, qty: p.qty, grams: p.grams } }); revalidatePath('/admin', 'layout')
    if (error?.message === 'gone') return 'This product has changed. Choose it again.'; if (error?.message === 'other_values') return 'This was written down a moment ago, with other numbers. Close this and look under “Printed for the shelf”: take it back there if it is wrong.'; if (error) throw error; updateTag('products')
  } catch (e) { console.error('printedForShelf', e); return DOWN }
}
/* a wrong number: the pieces leave the shelf again, and the filament comes back */
export async function takeBack(id: number): Promise<string | undefined> {
  try {
    const { db } = await needToAct('stock'); if (!whole(id, 1, 2 ** 53)) return DOWN
    const { error } = await db.rpc('undo_shelf_print', { p_id: id }); revalidatePath('/admin', 'layout')
    if (error?.message === 'sold_out') return 'Some of these pieces have left the shelf since. Put them back with + first, take this back, and then take them off again.'; if (error?.message === 'not_possible') return 'This is taken back already.'; if (error) throw error; updateTag('products')
  } catch (e) { console.error('takeBack', e); return DOWN }
}
