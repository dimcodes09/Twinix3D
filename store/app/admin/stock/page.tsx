import { Staff } from '@/components/Staff'
import type { Product } from '@/lib/products'
import { FIELDS } from '@/lib/server/shelf'
import { need } from '@/lib/server/staff'
import { Stock } from './Stock'
export default async function Page() {
  const s = await need('stock'), { data, error } = await s.db.from('products').select(FIELDS).order('place', { ascending: false }).returns<Product[]>(); if (error) throw error
  return <Staff value={{ role: s.role, email: s.email }}><Stock list={data} /></Staff>
}
