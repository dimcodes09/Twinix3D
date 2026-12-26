import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { CreditPaper, Paper, PrintIt } from '@/components/Paper'
import { okNo } from '@/lib/orders'
import { BILL, bill, CREDIT, credit } from '@/lib/server/orders'
import { need } from '@/lib/server/staff'
export const metadata: Metadata = { title: 'Invoice' }
export default async function Page({ params }: { params: Promise<{ no: string }> }) {
  const { no } = await params, s = await need('orders'); if (!okNo(no)) notFound()
  const { data, error } = await s.db.from('invoices').select(BILL.replace('orders(', 'orders!inner(')).eq('orders.no', no).maybeSingle(); if (error) throw error
  if (!data) notFound()
  const b = bill(data as never), c = await s.db.from('credit_notes').select(CREDIT).eq('invoice_no', b.no).order('no'); if (c.error) throw c.error
  return <main className="page"><Paper b={b} />{c.data.map(x => { const n = credit(x as never); return <CreditPaper key={n.no} c={n} b={b} /> })}<PrintIt back={'/admin/orders?q=' + no} /></main>
}
