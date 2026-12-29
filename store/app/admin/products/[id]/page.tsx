import { notFound, redirect } from 'next/navigation'
import { Staff } from '@/components/Staff'
import type { Rates } from '@/lib/books'
import type { Product } from '@/lib/products'
import { FIELDS } from '@/lib/server/shelf'
import { need } from '@/lib/server/staff'
import { Editor, type Saved } from '../Editor'
export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params, s = await need('products'); if (!/^[0-9a-f-]{36}$/.test(id)) notFound()
  if (s.role === 'lister') {
    const [{ data, error }, mine] = await Promise.all([s.db.from('products').select(`${FIELDS},live,seen:updated_at`).eq('id', id).returns<(Product & Omit<Saved, 'own'>)[]>().maybeSingle(), s.db.rpc('my_offers')]), own = (mine.data as { product_id: string; original: string | null; original_name: string | null }[] | null)?.find(m => m.product_id === id); if (error || mine.error) throw error ?? mine.error
    if (!data || !own) notFound(); if (data.live) redirect('/admin/products')
    return <Staff value={s.staff}><Editor id={id} old={{ ...data, own: { cost: null, hsn: null, gst: null, asks: false, original: own.original, original_name: own.original_name } }} rates={null} /></Staff>
  }
  const [{ data, error }, rates] = await Promise.all([s.db.from('products').select(`${FIELDS},live,seen:updated_at,own:product_private(cost,original,original_name,hsn,gst:gst_rate,asks)`).eq('id', id).returns<(Product & Saved)[]>().maybeSingle(), s.db.rpc('cost_rates')]); if (error || rates.error) throw error ?? rates.error
  if (!data) notFound()
  return <Staff value={s.staff}><Editor id={id} old={data} rates={rates.data as Rates} /></Staff>
}
