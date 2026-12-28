import { Staff } from '@/components/Staff'
import type { Rates } from '@/lib/books'
import type { Product } from '@/lib/products'
import { FIELDS } from '@/lib/server/shelf'
import { need } from '@/lib/server/staff'
import { Products } from './Products'
export type Row = Product & { live: boolean; own: { cost: number | null; gst: number | null } | null }
export default async function Page() {
  const s = await need('products'), [{ data, error }, rates] = await Promise.all([s.db.from('products').select(`${FIELDS},live,own:product_private(cost,gst:gst_rate)`).order('place', { ascending: false }).order('created_at', { ascending: false }).returns<Row[]>(), s.db.rpc('cost_rates')]); if (error || rates.error) throw error ?? rates.error
  return <Staff value={s.staff}><Products list={data} rates={rates.data as Rates} /></Staff>
}
