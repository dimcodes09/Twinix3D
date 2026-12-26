import 'server-only'
/* Gives money back through Razorpay. The database writes a refund down first (start_refund, or cancelling an order); this sends it and tells the database what came of it. */
import { after } from 'next/server'
import { practice, refund, refundsOf, Refused, type Refund } from './razorpay'
import { office } from './supabase'

type Row = { id: string; payment_id: string; amount: number; status: 'asked' | 'pending'; rz_refund: string | null; checked_at: string | null; orders: { no: string } }
const means = { pending: 'pending', processed: 'done', failed: 'failed' } as const, uuid = /^[0-9a-f-]{36}$/
const oursIn = (r: Refund) => { const k = (r.notes && !Array.isArray(r.notes) && r.notes.refund) || r.receipt || ''; return uuid.test(k) ? k : null }
async function news(p: { p_id: string | null; p_rz: string | null; p_payment: string; p_amount: number; p_status: string; p_problem?: string }) {
  const { data, error } = await office().rpc('refund_news', { p_problem: '', ...p }); if (error) throw error
  after(async () => (await import('./mail')).mailSoon()); return data as string | null
}
/* what Razorpay told us about a refund: one of ours, or one made on Razorpay's own page */
export const heard = (r: Refund) => news({ p_id: oursIn(r), p_rz: r.id, p_payment: r.payment_id, p_amount: r.amount, p_status: means[r.status] ?? 'pending' })
const reason = (w: string) => /enough balance|insufficient/i.test(w) ? 'There is not enough money in your Razorpay balance. Add some there.' : /6 months|six months/i.test(w) ? 'The payment is more than 6 months old.' : practice && /does not exist/i.test(w) ? 'The practice bank was closed since, and has forgotten this payment.' : `Razorpay says: ${w}`

async function one(r: Row) {
  // tried before: it may have arrived although we never heard back. Look first
  const no = (why: string) => news({ p_id: r.id, p_rz: r.rz_refund, p_payment: r.payment_id, p_amount: r.amount, p_status: 'failed', p_problem: reason(why) })
  if (r.checked_at || r.status === 'pending') {
    let l: Refund[]; try { l = await refundsOf(r.payment_id) } catch (e) { if (e instanceof Refused && e.status === 400 && /does not exist/i.test(e.why)) return no(e.why); throw e } // they do not know the payment at all, so nothing can have gone back
    const f = l.find(x => x.id === r.rz_refund || oursIn(x) === r.id); if (f) return heard(f); if (r.status === 'pending') return
  }
  try { return await heard({ ...await refund(r.payment_id, r.amount, r.id, r.orders.no), payment_id: r.payment_id }) }
  catch (e) {
    if (!(e instanceof Refused) || e.status !== 400 || /duplicate|in progress|same idempotency/i.test(e.why)) throw e // not a clear no: the next try looks again
    return no(e.why)
  }
}
/* sends what is waiting, longest unchecked first. no: only this order */
export async function sweepRefunds(max: number, no?: string) {
  const all = office(), q = all.from('refunds').select('id, payment_id, amount, status, rz_refund, checked_at, orders!inner(no)').in('status', ['asked', 'pending']).order('checked_at', { ascending: true, nullsFirst: true }).limit(max), { data, error } = await (no ? q.eq('orders.no', no) : q).returns<Row[]>(); if (error) throw error
  if (!data.length) return 0
  const r = await all.rpc('refund_checked', { p_ids: data.map(x => x.id) }); if (r.error) throw r.error
  let done = 0; for (const x of data) try { if (await one(x)) done++ } catch (e) { console.error('refund', x.orders.no, String(e)) }
  return done
}
