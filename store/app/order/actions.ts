'use server'
import { updateTag } from 'next/cache'
import { after } from 'next/server'
import { plain } from '@/lib/contact'
import { okKey, okUpi, retKinds, type Bill, type Credit, type OrderView } from '@/lib/orders'
import { okId } from '@/lib/requests'
import { DOWN } from '@/lib/server/codes'
import { allow, visitor } from '@/lib/server/limit'
import { mailSoon } from '@/lib/server/mail'
import { BILL, bill, CREDIT, credit, hash, reviewsFor, theirs, view } from '@/lib/server/orders'
import { sweepRefunds } from '@/lib/server/refunds'
import { office } from '@/lib/server/supabase'

/* only for the customer: with the key from their link, or signed in. Looking an order up by number and email is not enough, because an invoice shows the full address */
export async function seeBill(no: string, key?: string): Promise<{ bill: Bill | null; credits: Credit[] } | null> {
  const o = await theirs(no, key); if (!o) return null
  const all = office(), [{ data, error }, c] = await Promise.all([all.from('invoices').select(BILL).eq('order_id', o.id).maybeSingle(), all.from('credit_notes').select(CREDIT).eq('order_id', o.id).order('no')]); if (error ?? c.error) throw error ?? c.error
  return { bill: data && bill(data as never), credits: c.data!.map(x => credit(x as never)) }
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

/* What the customer does with their order. Gives back the order as it is afterwards, or what went wrong */
type Now = { error?: string; order?: OrderView }
const AGAIN = 'Open this page again from your order link, then try once more.', SLOW = 'That is a lot of tries. Please wait a while and try again.'
const now = async (no: string, key?: string): Promise<Now> => { const o = await theirs(no, key); return o ? { order: { ...view(o), reviews: (await reviewsFor([o])).get(o.id) } } : { error: AGAIN } }
export async function cancelOrder(no: string, key?: string): Promise<Now> {
  try {
    if (!await allow('cancel-ip', await visitor(), 20, 60)) return { error: SLOW }
    const o = await theirs(no, key); if (!o) return { error: AGAIN }
    const { error } = await office().rpc('customer_cancel', { p_id: o.id })
    if (error?.message === 'too_late') return { ...await now(no, key), error: 'We have started to print it, so it cannot be cancelled here any more. Write to us and we see what we can do.' }
    if (error) throw error
    updateTag('products'); await sweepRefunds(5, no).catch(e => console.error('cancelOrder', String(e))); after(mailSoon)
    return await now(no, key)
  } catch (e) { console.error('cancelOrder', e); return { error: DOWN } }
}
export type AskBack = { kind: string; items: { n: number; qty: number }[]; say: string; upi: string; files: string[]; key: string }
export async function askReturn(no: string, key: string | undefined, a: AskBack): Promise<Now & { files?: true }> {
  try {
    const say = plain(String(a.say ?? '').replace(/\r\n?/g, '\n')).trim(), upi = String(a.upi ?? '').trim(), files = Array.isArray(a.files) ? a.files : [], items = Array.isArray(a.items) ? a.items : []
    if (!(a.kind in retKinds)) return { error: 'Tell us what happened.' }
    if (!items.length || items.length > 30 || items.some(i => !Number.isInteger(i?.n) || !Number.isInteger(i?.qty))) return { error: 'Choose what you want to return.' }
    if (say.length > 1000) return { error: 'That is a bit long. Keep it under 1,000 letters.' }
    if (upi && !okUpi(upi)) return { error: 'A UPI ID looks like name@bank.' }
    if (a.kind !== 'mind' && !files.length) return { error: 'Add a photo, so we can see what is wrong.' }
    if (files.length > 5 || !files.every(okId) || (files.length && !okKey(a.key))) return { error: DOWN }
    if (!await allow('return-ip', await visitor(), 20, 60)) return { error: SLOW }
    const o = await theirs(no, key); if (!o) return { error: AGAIN }
    const { error } = await office().rpc('ask_return', { p_order: o.id, p: { kind: a.kind, items: items.map(({ n, qty }) => ({ n, qty })), say, upi: o.pay === 'cod' ? upi : '', files, key_hash: a.key ? hash(a.key) : '' } }), is = (w: string) => error?.message === w
    if (is('files')) return { error: 'The photos did not arrive. Press the button again.', files: true }
    if (is('too_late')) return { error: 'It has been with you for more than 7 days, so we cannot take it back here. Write to us and we see what we can do.' }
    if (is('already')) return now(no, key)
    if (is('too_many')) return { error: 'There were 5 returns for this order already. Please write to us.' }
    if (is('made_for_you')) return { error: 'This piece was made only for you, so we take it back only if it is broken or wrong.' }
    if (is('bad_items') || is('not_delivered') || is('no_photo')) return { error: 'Something about this order has changed. Load the page again, then try once more.' }
    if (error) throw error
    after(mailSoon); return await now(no, key)
  } catch (e) { console.error('askReturn', e); return { error: DOWN } }
}
export async function leaveReturn(no: string, key?: string): Promise<Now> {
  try {
    if (!await allow('return-ip', await visitor(), 20, 60)) return { error: SLOW }
    const o = await theirs(no, key); if (!o) return { error: AGAIN }
    const { error } = await office().rpc('leave_return', { p_order: o.id }); if (error && error.message !== 'not_possible') throw error
    return await now(no, key)
  } catch (e) { console.error('leaveReturn', e); return { error: DOWN } }
}
