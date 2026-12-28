import type { Metadata } from 'next'
import { okMonth, type Books } from '@/lib/books'
import { dayNow } from '@/lib/contact'
import { need } from '@/lib/server/staff'
import { monthName } from '@/lib/when'
import { Report } from './Report'
type Props = { searchParams: Promise<{ m?: string | string[] }> }
const pick = async ({ searchParams }: Props) => { const { m } = await searchParams, now = dayNow().slice(0, 7); return okMonth(m, now) ? m : now }
/* also the name of the file when it is saved as a PDF */
export async function generateMetadata(p: Props): Promise<Metadata> { return { title: 'Report, ' + monthName(await pick(p)) } }
export default async function Page(p: Props) {
  const m = await pick(p), s = await need('accounts'), { data, error } = await s.db.rpc('accounts', { p_month: m + '-01' }); if (error) throw error
  return <main className="page"><Report b={data as Books} now={dayNow()} /></main>
}
