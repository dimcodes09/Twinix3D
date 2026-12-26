import { after } from 'next/server'
import { Staff } from '@/components/Staff'
import { payOn } from '@/lib/server/razorpay'
import { sweep } from '@/lib/server/orders'
import { need } from '@/lib/server/staff'
import { Orders } from './Orders'
import type { Real } from './RealOrders'
const WHAT = 'id, no, status, pay, email, phone, name, line, city, state, pin, gstin, items, coupon, coupon_off, prepaid_off, shipping, total, days, paid_at, created_at, order_items(n, slug, name, what, colour, size, size_name, mat, price, qty, held)'
export default async function Page({ searchParams }: { searchParams: Promise<{ q?: string | string[] }> }) {
  const q = String((await searchParams).q ?? '').replace(/[^\p{L}\p{M}\d@.+ -]/gu, '').trim().slice(0, 60), find = q && ['no', 'name', 'city', 'phone', 'email'].map(c => `${c}.ilike."%${q}%"`).join(',')
  const s = await need('orders'), of = (q: string) => s.db.from('orders').select(q)
  let past = of(WHAT).not('status', 'in', '(unpaid,expired,new)'), wait = of(WHAT).eq('status', 'new'); if (find) { past = past.or(find); wait = wait.or(find) }
  const newest = (x: typeof past, n: number) => x.order('created_at', { ascending: false }).limit(n).returns<Omit<Real, 'flags'>[]>()
  // orders to confirm are never left out, however old
  const [good, open, flags] = await Promise.all([newest(past, 200), newest(wait, 500), s.db.from('order_flags').select('order_id, say').order('id').limit(500)])
  if (good.error || open.error || flags.error) throw good.error ?? open.error ?? flags.error
  const got = [...open.data, ...good.data]
  const missing = [...new Set(flags.data.map(f => f.order_id))].filter(id => !got.some(o => o.id === id)), odd = missing.length && !q ? await of(WHAT).in('id', missing.slice(0, 50)).returns<Omit<Real, 'flags'>[]>() : { data: [], error: null }; if (odd.error) throw odd.error
  if (payOn) after(() => sweep(10).catch(e => console.error('sweep', e))) // money that arrived without a word shows on the next visit
  const real = [...got, ...odd.data].sort((a, b) => b.created_at.localeCompare(a.created_at)).map(o => ({ ...o, flags: flags.data.filter(f => f.order_id === o.id).map(f => f.say) }))
  return <Staff value={{ role: s.role, email: s.email }}><Orders key={q} real={real} start={q} more={good.data.length === 200} /></Staff>
}
