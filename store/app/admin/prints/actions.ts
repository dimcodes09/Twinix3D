'use server'
import { revalidatePath, updateTag } from 'next/cache'
import { plain } from '@/lib/contact'
import { okId } from '@/lib/requests'
import { DOWN } from '@/lib/server/codes'
import { needToAct } from '@/lib/server/staff'
export type Do = 'start' | 'made' | 'failed' | 'wait' | 'undo' | 'stop'
/* seen: the job as it was on their screen. If somebody else pressed something meanwhile, nothing happens */
export async function workJob(id: number, seen: string, what: Do, a: { n?: number; grams?: number; printer?: string; why?: string } = {}) {
  try {
    const { db } = await needToAct('prints'), num = (v?: number) => Number.isInteger(v) ? v! : null; if (a.printer && !okId(a.printer)) return DOWN
    const { error } = await db.rpc('work_job', { p_id: id, p_seen: seen, p_do: what, p_n: num(a.n), p_grams: num(a.grams), p_printer: a.printer || null, p_why: plain(String(a.why ?? '')).trim().slice(0, 200) }); revalidatePath('/admin', 'layout')
    if (error?.message === 'changed_elsewhere' || error?.message === 'not_found') return 'Somebody else changed this job. It is up to date now.'
    if (error?.message === 'not_possible') return 'That does not work for this job any more.'
    if (error) throw error
    if (what === 'made') updateTag('products') // a cancelled piece may have gone to the shelf
  } catch (e) { console.error('workJob', e); return DOWN }
}
export async function addPrinter(name: string) {
  try {
    const n = plain(String(name ?? '')).trim(); if (!n || n.length > 30) return 'Give the printer a name, up to 30 letters.'
    const { db } = await needToAct('settings'), { error } = await db.from('printers').insert({ name: n }); if (error?.code === '23505') return 'There is a printer with this name already.'; if (error) throw error; revalidatePath('/admin/prints')
  } catch (e) { console.error('addPrinter', e); return DOWN }
}
export async function usePrinter(id: string, active: boolean) {
  try { const { db } = await needToAct('settings'); if (!okId(id)) return DOWN; const { error } = await db.from('printers').update({ active: active === true }).eq('id', id); if (error) throw error; revalidatePath('/admin/prints') } catch (e) { console.error('usePrinter', e); return DOWN }
}
