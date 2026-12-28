import { Staff } from '@/components/Staff'
import type { Books } from '@/lib/books'
import { dayNow } from '@/lib/contact'
import { need } from '@/lib/server/staff'
import { Today, type Late } from './Today'
export default async function Page() {
  const s = await need(''), now = dayNow(), [books, last] = await Promise.all([s.db.rpc('accounts', { p_month: now.slice(0, 7) + '-01' }), s.db.from('orders').select('no, status, name, city, pay, total, created_at, order_items(n, slug, name, what, colour, size_name, qty)').not('status', 'in', '(unpaid,expired)').order('created_at', { ascending: false }).limit(6).returns<Late[]>()])
  if (books.error || last.error) throw books.error ?? last.error
  return <Staff value={s.staff}><Today b={books.data as Books} last={last.data} now={now} /></Staff>
}
