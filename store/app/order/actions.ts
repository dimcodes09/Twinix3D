'use server'
import type { Bill } from '@/lib/orders'
import { DOWN } from '@/lib/server/codes'
import { allow, visitor } from '@/lib/server/limit'
import { BILL, bill, theirs } from '@/lib/server/orders'
import { office } from '@/lib/server/supabase'

/* only for the customer: with the key from their link, or signed in. Looking an order up by number and email is not enough, because an invoice shows the full address */
export async function seeBill(no: string, key?: string): Promise<{ bill: Bill | null } | null> {
  const o = await theirs(no, key); if (!o) return null
  const { data, error } = await office().from('invoices').select(BILL).eq('order_id', o.id).maybeSingle(); if (error) throw error
  return { bill: data && bill(data as never) }
}
export async function sendReview(no: string, key: string | undefined, slug: string, stars: number, text: string): Promise<string | undefined> {
  try {
    const say = String(text ?? '').replace(/\r\n?/g, '\n').replace(/[^\S\n]+/g, ' ').replace(/[\u0000-\u0009\u000b-\u001f\u007f\u200b-\u200f\u202a-\u202e\u2060-\u2069]/g, '').replace(/\n{3,}/g, '\n\n').trim()
    if (!Number.isInteger(stars) || stars < 1 || stars > 5) return 'Choose 1 to 5 stars.'
    if (say.length > 1000) return 'That is a bit long. Keep it under 1,000 letters.'
    if (!await allow('review-ip', await visitor(), 20, 60)) return 'That is a lot of tries. Please wait a while and try again.'
    const o = await theirs(no, key); if (!o) return 'Open this page again from your order link, then try once more.'
    const { error } = await office().rpc('save_review', { p_order: o.id, p_slug: String(slug), p_stars: stars, p_say: say })
    if (error?.message === 'not_delivered') return 'You can write a review once your order has arrived.'
    if (error?.message === 'not_bought') return 'This piece has left the shop, so it cannot get a review any more.'
    if (error) throw error
  } catch (e) { console.error('sendReview', e); return DOWN }
}
