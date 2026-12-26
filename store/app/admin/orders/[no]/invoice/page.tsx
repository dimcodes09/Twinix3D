import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { Paper, PrintIt } from '@/components/Paper'
import { okNo } from '@/lib/orders'
import { BILL, bill } from '@/lib/server/orders'
import { need } from '@/lib/server/staff'
export const metadata: Metadata = { title: 'Invoice' }
export default async function Page({ params }: { params: Promise<{ no: string }> }) {
  const { no } = await params, s = await need('orders'); if (!okNo(no)) notFound()
  const { data, error } = await s.db.from('invoices').select(BILL.replace('orders(', 'orders!inner(')).eq('orders.no', no).maybeSingle(); if (error) throw error
  if (!data) notFound()
  return <main className="page"><Paper b={bill(data as never)} /><PrintIt back={'/admin/orders?q=' + no} /></main>
}
