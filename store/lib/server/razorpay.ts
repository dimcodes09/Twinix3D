import 'server-only'
/* The only file that talks to Razorpay. Card and UPI details never pass through here: customers type them into Razorpay's own window. */
import { createHmac, timingSafeEqual } from 'node:crypto'
import { isPreview } from '@/lib/settings'

const { RAZORPAY_URL: other, RAZORPAY_KEY_ID: id, RAZORPAY_KEY_SECRET: secret, RAZORPAY_WEBHOOK_SECRET: hook, SUPABASE_URL: db } = process.env
const here = /^http:\/\/(localhost|127\.0\.0\.1):\d+$/
/* practice: the pretend bank on this computer. It can never be used by a shop that is online. */
export const practice = !!other
/* Test keys belong to a closed shop: with them, anybody could "pay" a real order with Razorpay's public test card */
const testKey = !isPreview && !other && !!id && !id.startsWith('rzp_live_')
export const payOn = !!(id && secret) && !testKey
function check() {
  if (other && !(here.test(other) && here.test(db ?? ''))) throw Error('RAZORPAY_URL is only for practice on one computer. Remove it.')
  if (isPreview && id?.startsWith('rzp_live_')) throw Error('Live Razorpay keys are blocked until launch. Use the test keys.')
  if (testKey) throw Error('The shop is open, so it needs the live Razorpay keys. Test keys would let people order for nothing.')
  if (!payOn) throw Error('Razorpay keys are missing.')
}
export const keyId = id ?? '', script = other ? other + '/v1/checkout.js' : 'https://checkout.razorpay.com/v1/checkout.js'

/* Razorpay said no, and why. Any other error means we do not know what happened */
export class Refused extends Error { constructor(public status: number, public why: string, at: string) { super(`Razorpay ${at}: ${status} ${why}`) } }
async function ask<T>(path: string, body?: object, headers?: Record<string, string>): Promise<T> {
  check()
  const r = await fetch((other ?? 'https://api.razorpay.com') + '/v1' + path, { method: body ? 'POST' : 'GET', headers: { Authorization: 'Basic ' + Buffer.from(`${id}:${secret}`).toString('base64'), 'Content-Type': 'application/json', ...headers }, body: body && JSON.stringify(body), cache: 'no-store', signal: AbortSignal.timeout(12000) })
  if (!r.ok) { const t = (await r.text()).slice(0, 600); let why = t.slice(0, 300); try { why = String(JSON.parse(t).error.description) } catch { /* not JSON */ } throw new Refused(r.status, why, path.replace(/\w{10,}/g, '…')) }
  return r.json()
}
export type Payment = { id: string; order_id: string; amount: number; currency: string; status: 'created' | 'authorized' | 'captured' | 'refunded' | 'failed'; method: string; fee?: number | null }
/* Razorpay refuses a reference it has seen, so every try gets its own */
export const newOrder = (no: string, rupees: number) => ask<{ id: string }>('/orders', { amount: rupees * 100, currency: 'INR', receipt: `${no}-${Date.now().toString(36)}` })
export const paymentsOf = async (order: string) => (await ask<{ items: Payment[] }>(`/orders/${order}/payments`)).items
export const capture = (p: Payment) => ask<Payment>(`/payments/${p.id}/capture`, { amount: p.amount, currency: p.currency })
export type Refund = { id: string; payment_id: string; amount: number; currency: string; status: 'pending' | 'processed' | 'failed'; receipt?: string | null; notes?: { refund?: string } | [] }
/* id: our own number for this refund. Razorpay makes one refund for it, however often we ask */
export const refund = (payment: string, amount: number, id: string, order: string) => ask<Refund>(`/payments/${payment}/refund`, { amount, speed: 'normal', receipt: id, notes: { refund: id, order } }, { 'X-Refund-Idempotency': id })
export const refundsOf = async (payment: string) => (await ask<{ items: Refund[] }>(`/payments/${payment}/refunds?count=100`)).items

function signed(text: string, given: string, key: string) {
  const a = Buffer.from(createHmac('sha256', key).update(text).digest('hex')), b = Buffer.from(given); return a.length === b.length && timingSafeEqual(a, b)
}
export const paySigned = (order: string, payment: string, sig: string) => !!secret && signed(order + '|' + payment, sig, secret)
export const hookSigned = (raw: string, sig: string) => !!hook && signed(raw, sig, hook)
