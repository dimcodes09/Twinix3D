'use client'
import { useState } from 'react'
import { Admin, Item, Status } from '@/components/Admin'
import { day, moneyOf, sales, stages, type Sale } from '@/lib/sample'
import { inr } from '@/lib/settings'
import { RealOrders, type Real } from './RealOrders'
const tabs = ['All', ...stages, 'Returned', 'Cancelled']
export function Orders({ real, start, more }: { real: Real[]; start: string; more: boolean }) {
  const [list, setList] = useState(sales), [tab, setTab] = useState('All'), [open, setOpen] = useState(''), [q, setQ] = useState(start), [max, setMax] = useState(20)
  const k = q.trim().toLowerCase(), show = list.filter(s => (tab === 'All' || s.status === tab) && (!k || `${s.id} ${s.who} ${s.city} ${s.slug}`.toLowerCase().includes(k)))
  const move = (s: Sale, status: Sale['status']) => setList(list.map(x => x === s ? { ...x, status } : x))
  const next = (s: Sale) => { const i = stages.indexOf(s.status as never); return i >= 0 && i < 4 ? stages[i + 1] : null }
  return (
    <Admin at="orders" title="Orders" note="Real orders first, samples below" action={<input type="search" aria-label="Search orders" placeholder="Order, name or city" value={q} onChange={e => setQ(e.target.value)} style={{ width: 240 }} />}>
      <RealOrders list={real} q={k} start={start} more={more} />
      <h2 style={{ marginBottom: -8 }}>Sample orders</h2>
      <div className="chips" style={{ margin: 0, padding: '4px 0' }} role="group" aria-label="Status">{tabs.map(t => <button key={t} type="button" className="chip press" aria-pressed={t === tab} onClick={() => { setTab(t); setMax(20) }}>{t} <span className="num">{t === 'All' ? list.length : list.filter(s => s.status === t).length}</span></button>)}</div>
      <table className="cards num"><thead><tr><th>Item</th><th>Order</th><th>Customer</th><th>Status</th><th className="r">Paid</th><th /></tr></thead>
        <tbody>{show.slice(0, max).map(s => { const m = moneyOf(s), n = next(s); return [
          <tr key={s.id}><td><Item {...s} /></td><td>{s.id}<small>{day(s.day)}</small></td><td>{s.who}<small>{s.city}</small></td><td><Status s={s.status} /></td><td className="r"><b>{inr(m.paid)}</b><small>{s.pay}</small></td><td className="r"><button type="button" className="btn line press" aria-expanded={open === s.id} onClick={() => setOpen(open === s.id ? '' : s.id)}>{open === s.id ? 'Close' : 'Open'}</button></td></tr>,
          open === s.id && <tr key={s.id + 'x'}><td colSpan={6}><div className="card two"><div className="pl">
            {([['Price', m.price], ['Discount', -m.off], ['GST', -m.gst], ['Making', -m.making], ['Packaging', -m.pack], ['Courier', -m.ship], ['Payment fee', -m.fee], ['Refund', -m.refund]] as const).filter(x => x[1]).map(([a, b]) => <div key={a}><span>{a}</span><span>{b < 0 ? '−' : ''}{inr(Math.abs(b))}</span></div>)}<div className="tot"><span>Profit</span><span>{m.profit < 0 ? '−' : ''}{inr(Math.abs(m.profit))}</span></div></div>
            <div className="stack">{n && <button type="button" className="btn press" onClick={() => move(s, n)}>Mark as {n.toLowerCase()}</button>}{s.status === 'Packed' && <button type="button" className="btn line press" disabled>Make Shiprocket label</button>}{['Confirmed'].includes(s.status) && <button type="button" className="btn line press" onClick={() => move(s, 'Cancelled')}>Cancel and refund</button>}{s.status === 'Delivered' && <button type="button" className="btn line press" onClick={() => move(s, 'Returned')}>Take a return</button>}<p className="soft">{s.pay === 'COD' ? 'Cash on delivery. The money counts as received when the courier pays you.' : s.pay === 'Online' ? 'Paid through Razorpay.' : 'Sold offline.'} Shiprocket connects in step 7.</p></div></div></td></tr>] })}</tbody></table>
      {!show.length && <p>No orders here.</p>}
      {show.length > max && <div><button type="button" className="btn line press" onClick={() => setMax(max + 30)}>Show more</button></div>}
    </Admin>
  )
}
