import type { Metadata } from 'next'
import { MINE, reviewsFor, view, type Row } from '@/lib/server/orders'
import { RQ, rqView, type RqRow } from '@/lib/server/requests'
import { who } from '@/lib/server/supabase'
import { hidden } from '@/lib/server/seo'
import { Account } from './Account'
export const metadata: Metadata = { title: 'Your account', ...hidden }
export default async function Page() {
  const s = await who('shop', '/account'); if (!s) return <Account me="" />
  const [p, a, o, w, r] = await Promise.all([s.db.from('profiles').select('name, phone').maybeSingle(), s.db.from('addresses').select('line, city, state, pin').eq('is_default', true).maybeSingle(),
    s.db.from('orders').select(MINE).eq('user_id', s.user.id).not('status', 'in', '(unpaid,expired)').order('created_at', { ascending: false }).limit(100).returns<Row[]>(), s.db.from('wishlist_items').select('products(slug)').eq('user_id', s.user.id).order('created_at', { ascending: false }).returns<{ products: { slug: string } | null }[]>(),
    s.db.from('quote_requests').select(RQ).eq('user_id', s.user.id).order('created_at', { ascending: false }).limit(50).returns<RqRow[]>()])
  const bad = p.error ?? a.error ?? o.error ?? w.error ?? r.error; if (bad) throw bad
  const said = await reviewsFor(o.data!)
  return <Account me={s.user.email!} details={{ name: '', phone: '', line: '', city: '', state: '', pin: '', ...p.data, ...a.data }} orders={o.data!.map(x => ({ ...view(x), reviews: said.get(x.id) }))} saved={w.data!.flatMap(x => x.products?.slug ?? [])} requests={r.data!.map(rqView)} />
}
