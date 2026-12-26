'use server'
import { revalidatePath } from 'next/cache'
import { DOWN } from '@/lib/server/codes'
import { needToAct } from '@/lib/server/staff'
export type NewCoupon = { code: string; off: number; min: number; ends: string; max: number | null; once: boolean }
export async function addCoupon(c: NewCoupon) {
  try {
    const { db } = await needToAct('offers'), code = String(c.code).trim().toUpperCase(), whole = (n: unknown, a: number, b: number) => Number.isInteger(n) && (n as number) >= a && (n as number) <= b
    if (!/^[A-Z0-9]{3,16}$/.test(code)) return 'Use 3 to 16 letters or numbers for the code.'
    if (!whole(c.off, 1, 90)) return 'The discount must be 1 to 90%.'
    if (!whole(c.min, 0, 500000)) return 'The lowest order must be whole rupees.'
    if (c.max !== null && !whole(c.max, 1, 100000)) return 'Uses in all must be a whole number. Leave it empty for no limit.'
    if (c.ends && !(/^\d{4}-\d\d-\d\d$/.test(c.ends) && c.ends >= new Date(Date.now() + 5.5 * 36e5).toISOString().slice(0, 10))) return 'The last day has already passed.'
    const { error } = await db.from('coupons').insert({ code, off: c.off, min_order: c.min, ends_on: c.ends || null, max_uses: c.max, once_each: c.once === true })
    if (error?.code === '23505') return 'That code exists already.'
    if (error) throw error
    revalidatePath('/admin/offers')
  } catch (e) { console.error('addCoupon', e); return DOWN }
}
export async function switchCoupon(code: string, active: boolean) {
  try {
    const { db } = await needToAct('offers'), { error, count } = await db.from('coupons').update({ active: active === true }, { count: 'exact' }).eq('code', String(code)); if (error || count !== 1) throw error ?? Error('nothing changed')
    revalidatePath('/admin/offers')
  } catch (e) { console.error('switchCoupon', e); return DOWN }
}
