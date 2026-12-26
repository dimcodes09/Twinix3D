'use server'
import { DOWN } from '@/lib/server/codes'
import { needToAct } from '@/lib/server/staff'
import type { Card } from './Customers'
/* phone and addresses of one customer. The database writes down who looked */
export async function openCustomer(email: string): Promise<{ error?: string; card?: Card }> {
  try { const { db } = await needToAct('customers'), { data, error } = await db.rpc('open_customer', { p_email: String(email) }); if (error?.message === 'not_found') return { error: 'This customer is not here any more.' }; if (error) throw error; return { card: data as Card } } catch (e) { console.error('openCustomer', e); return { error: DOWN } }
}
