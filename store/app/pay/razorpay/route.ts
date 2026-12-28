import { record, settle } from '@/lib/server/orders'
import { hookSigned } from '@/lib/server/razorpay'
import { heard } from '@/lib/server/refunds'
import { office } from '@/lib/server/supabase'
const say = (status: number, text: string) => new Response(text, { status, headers: { 'Cache-Control': 'no-store' } })
/* Razorpay calls this when money arrives, even if the customer has closed the browser. It may call twice, late or out of order. Anything but a 2xx answer makes it try again. */
export async function POST(req: Request) {
  if (Number(req.headers.get('content-length') ?? 0) > 200_000) return say(413, 'Too big')
  const raw = await req.text(); if (!hookSigned(raw, req.headers.get('x-razorpay-signature') ?? '')) return say(401, 'Wrong signature')
  let e; try { e = JSON.parse(raw) } catch { return say(400, 'Not JSON') }
  const p = e?.payload?.payment?.entity, f = e?.payload?.refund?.entity
  if (['refund.created', 'refund.processed', 'refund.failed'].includes(e?.event) && f) try {
    if (f.currency !== 'INR' || !Number.isInteger(f.amount) || p?.captured === false) return say(200, 'Nothing to do') // not captured: money that was only reserved goes back by itself
    return say(200, await heard(f) ?? 'Not our payment')
  } catch (x) { console.error('webhook', x); return say(500, 'Please send it again') }
  // reserved but not collected yet: collect it now, or it goes back to the customer
  if (e?.event === 'payment.authorized' && p?.order_id) try {
    const { data, error } = await office().from('orders').select('no').eq('rz_order', String(p.order_id)).maybeSingle(); if (error) throw error
    if (data) await settle(String(p.order_id)); return say(200, data ? 'Collected' : 'Not our order')
  } catch (x) { console.error('webhook', x); return say(500, 'Please send it again') }
  if (!['payment.captured', 'order.paid'].includes(e?.event) || p?.status !== 'captured' || p.currency !== 'INR' || !p.order_id || !Number.isInteger(p.amount)) return say(200, 'Nothing to do')
  try { return say(200, await record({ id: String(p.id), order_id: String(p.order_id), amount: p.amount, method: String(p.method ?? ''), fee: p.fee }) ?? 'Not our order') } catch (x) { console.error('webhook', x); return say(500, 'Please send it again') }
}
