import { Staff } from '@/components/Staff'
import { need } from '@/lib/server/staff'
import { Customers, type Person } from './Customers'
export default async function Page({ searchParams }: { searchParams: Promise<{ q?: string | string[] }> }) {
  const q = String((await searchParams).q ?? '').trim().slice(0, 60), s = await need('customers'), { data, error } = await s.db.rpc('customers', { p_find: q }); if (error) throw error
  return <Staff value={s.staff}><Customers key={q} list={data as Person[]} q={q} /></Staff>
}
