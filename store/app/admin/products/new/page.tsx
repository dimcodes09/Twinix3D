import { randomUUID } from 'node:crypto'
import { Staff } from '@/components/Staff'
import type { Rates } from '@/lib/books'
import { need } from '@/lib/server/staff'
import { Editor } from '../Editor'
export default async function Page() {
  const s = await need('products'), { data, error } = await s.db.rpc('cost_rates'); if (error) throw error
  return <Staff value={s.staff}><Editor id={randomUUID()} rates={data as Rates} /></Staff>
}
