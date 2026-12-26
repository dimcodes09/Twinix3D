import { Staff } from '@/components/Staff'
import { need } from '@/lib/server/staff'
import { office } from '@/lib/server/supabase'
import { Offers, type Coupon } from './Offers'
export default async function Page() {
  const s = await need('offers')
  // counting orders needs a wider right than staff sessions have, so only the count comes from the office door, after the check above
  const [list, used] = await Promise.all([s.db.from('coupons').select('code, off, min:min_order, ends:ends_on, max:max_uses, once:once_each, active').order('created_at', { ascending: false }).returns<Omit<Coupon, 'uses'>[]>(), office().from('coupons').select('code, orders(count)').not('orders.status', 'in', '(expired,cancelled)').returns<{ code: string; orders: { count: number }[] }[]>()])
  if (list.error || used.error) throw list.error ?? used.error
  return <Staff value={{ role: s.role, email: s.email }}><Offers list={list.data.map(c => ({ ...c, uses: used.data.find(u => u.code === c.code)?.orders[0]?.count ?? 0 }))} /></Staff>
}
