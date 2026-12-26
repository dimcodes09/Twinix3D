import { Staff } from '@/components/Staff'
import type { Product } from '@/lib/products'
import { FIELDS } from '@/lib/server/shelf'
import { need } from '@/lib/server/staff'
import { Products } from './Products'
export type Row = Product & { live: boolean; own: { cost: number | null } | null }
export default async function Page() {
  const s = await need('products'), { data, error } = await s.db.from('products').select(`${FIELDS},live,own:product_private(cost)`).order('place', { ascending: false }).order('created_at', { ascending: false }).returns<Row[]>(); if (error) throw error
  return <Staff value={{ role: s.role, email: s.email }}><Products list={data} /></Staff>
}
