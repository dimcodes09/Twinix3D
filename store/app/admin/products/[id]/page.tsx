import { notFound } from 'next/navigation'
import { Staff } from '@/components/Staff'
import type { Product } from '@/lib/products'
import { FIELDS } from '@/lib/server/shelf'
import { need } from '@/lib/server/staff'
import { Editor, type Saved } from '../Editor'
export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params, s = await need('products'); if (!/^[0-9a-f-]{36}$/.test(id)) notFound()
  const { data, error } = await s.db.from('products').select(`${FIELDS},live,seen:updated_at,own:product_private(cost,original,original_name)`).eq('id', id).returns<(Product & Saved)[]>().maybeSingle(); if (error) throw error
  if (!data) notFound()
  return <Staff value={{ role: s.role, email: s.email }}><Editor id={id} old={data} /></Staff>
}
