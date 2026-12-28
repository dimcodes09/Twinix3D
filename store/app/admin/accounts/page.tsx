import type { Metadata } from 'next'
import { Staff } from '@/components/Staff'
import { okMonth, type Books } from '@/lib/books'
import { dayNow } from '@/lib/contact'
import type { Product } from '@/lib/products'
import { FIELDS } from '@/lib/server/shelf'
import { need } from '@/lib/server/staff'
import { Accounts } from './Accounts'
export const metadata: Metadata = { title: 'Accounts' }
export default async function Page({ searchParams }: { searchParams: Promise<{ m?: string | string[] }> }) {
  const { m } = await searchParams, now = dayNow().slice(0, 7), month = okMonth(m, now) ? m : now, s = await need('accounts')
  const [books, list] = await Promise.all([s.db.rpc('accounts', { p_month: month + '-01' }), s.db.from('products').select(FIELDS).order('name').returns<Product[]>()]); if (books.error || list.error) throw books.error ?? list.error
  return <Staff value={s.staff}><Accounts b={books.data as Books} list={list.data} /></Staff>
}
