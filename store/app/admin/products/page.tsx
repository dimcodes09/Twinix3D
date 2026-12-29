import { Staff } from '@/components/Staff'
import type { Rates } from '@/lib/books'
import type { Product } from '@/lib/products'
import { FIELDS } from '@/lib/server/shelf'
import { need } from '@/lib/server/staff'
import { Mine } from './Mine'
import { Products } from './Products'
type Base = Product & { live: boolean; seen: string }
export type Row = Base & { own: { cost: number | null; gst: number | null; asks: boolean; by: string | null } | null }
export type MyRow = Base & { asks: boolean }
export default async function Page() {
  const s = await need('products'), all = <T,>(more = '') => s.db.from('products').select(`${FIELDS},live,seen:updated_at${more}`).order('place', { ascending: false }).order('created_at', { ascending: false }).returns<T[]>()
  if (s.role === 'lister') { // only what they added themselves. The database gives them no more than that and what is on sale
    const [{ data, error }, mine] = await Promise.all([all<Base>(), s.db.rpc('my_offers').returns<{ product_id: string; asks: boolean }[]>()]), own = mine.data as { product_id: string; asks: boolean }[] | null; if (error || mine.error || !own) throw error ?? mine.error
    return <Staff value={s.staff}><Mine list={data.flatMap(p => { const o = own.find(m => m.product_id === p.id); return o ? [{ ...p, asks: o.asks }] : [] })} /></Staff>
  }
  const [{ data, error }, rates, people] = await Promise.all([all<Row>(',own:product_private(cost,gst:gst_rate,asks,by:added_by)'), s.db.rpc('cost_rates'), s.db.from('staff').select('user_id, email')]); if (error || rates.error || people.error) throw error ?? rates.error ?? people.error
  const who = new Map(people.data.map(p => [p.user_id, p.email])), wait = (p: Row) => p.own?.asks ? 0 : 1
  return <Staff value={s.staff}><Products list={data.map(p => p.own?.by ? { ...p, own: { ...p.own, by: who.get(p.own.by) ?? null } } : p).sort((a, b) => wait(a) - wait(b))} rates={rates.data as Rates} /></Staff>
}
