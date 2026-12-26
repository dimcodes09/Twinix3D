import type { Pay } from '@/app/checkout/actions'
type Done = { razorpay_payment_id: string; razorpay_signature: string }
type Win = { open(): void }
declare global { interface Window { Razorpay?: new (o: object) => Win } }
let loading: Promise<void> | null = null
const load = (src: string) => window.Razorpay ? Promise.resolve() : loading ??= new Promise((ok, no) => { const s = document.createElement('script'); s.src = src; s.onload = () => ok(); s.onerror = () => { loading = null; s.remove(); no(Error('blocked')) }; document.head.append(s) })
/* opens Razorpay's own window. Gives back the signed result, or null when the customer closed it */
export async function payIn({ script, prefill, ...o }: Pay): Promise<Done | null> {
  await load(script)
  return new Promise(ok => new window.Razorpay!({ ...o, prefill, theme: { color: '#1c1420' }, handler: (r: Done) => ok(r), modal: { ondismiss: () => ok(null), confirm_close: true } }).open())
}
