import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { PrintIt } from '@/components/Paper'
import { okNo } from '@/lib/orders'
import { shopRules } from '@/lib/server/rules'
import { need } from '@/lib/server/staff'
import { inr } from '@/lib/settings'
export const metadata: Metadata = { title: 'Address label' }
/* for a parcel that is not booked with Shiprocket: cut it out and stick it on */
export default async function Page({ params }: { params: Promise<{ no: string }> }) {
  const { no } = await params, s = await need('orders'); if (!okNo(no)) notFound()
  const [{ data: o, error }, shop] = await Promise.all([s.db.from('orders').select('no, name, line, city, state, pin, phone, pay, paid_at, total').eq('no', no).maybeSingle(), shopRules()]); if (error) throw error; if (!o) notFound()
  const lines = shop.address.split('\n').filter(Boolean)
  return <main className="page"><h1 className="vh">Address label for {o.no}</h1><article className="label"><p className="to"><small>To</small><b>{o.name}</b><br />{o.line}<br />{o.city}, {o.state}<br /><strong>{o.pin}</strong><br />Phone {o.phone}</p><p className="cash">{o.pay === 'cod' && !o.paid_at ? <>Collect <b>{inr(o.total)}</b> in cash</> : 'Paid. Collect nothing.'}</p><p className="from"><small>From</small>{shop.legalName || shop.name}<br />{lines.map(l => <span key={l}>{l}<br /></span>)}{shop.state}</p><p className="from">Order {o.no}</p></article><PrintIt back={'/admin/orders?q=' + no} /></main>
}
