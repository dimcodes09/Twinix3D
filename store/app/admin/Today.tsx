'use client'
import { Admin, Status } from '@/components/Admin'
import { DayBars } from '@/components/DayBars'
import { L } from '@/components/L'
import { Piece } from '@/components/Piece'
import { useStaff } from '@/components/Staff'
import { money, year, type Books } from '@/lib/books'
import { colour } from '@/lib/colours'
import { called, type Status as State } from '@/lib/orders'
import { inr } from '@/lib/settings'
import { day, monthName } from '@/lib/when'
export type Late = { no: string; status: State; name: string; city: string; pay: 'online' | 'cod'; total: number; created_at: string; order_items: { n: number; slug: string; name: string; what: string; colour: string; size_name: string; qty: number }[] }
export function Today({ b, last, now }: { b: Books; last: Late[]; now: string }) {
  const { todo } = useStaff(), old = year(b)[10], month = monthName(now).split(' ')[0], before = monthName(old.m).split(' ')[0], n1 = (n: number | null, one: string, more: string) => n === 1 ? one : more
  const days = Array.from({ length: +now.slice(8) }, (_, i) => `${now.slice(0, 8)}${String(i + 1).padStart(2, '0')}`).map(d => ({ x: day(d), y: b.days[d] ?? 0 })), any = days.some(d => d.y)
  const jobs = [...(todo.products ? [['products', todo.products, n1(todo.products, 'new product to check', 'new products to check'), '#d3f08a', '#1d2b00'] as const] : []), ['requests#answer', todo.requests, n1(todo.requests, 'request to answer', 'requests to answer'), '#ffb38a', '#451500'], ['orders#confirm', todo.confirm, 'to confirm', '#ffd84d', '#2b2100'], ['orders#make', todo.make, 'to make', '#a9c6ff', '#070f4a'], ['orders#send', todo.send, 'to send', '#a7e6b0', '#042d16'], ['orders#returns', todo.returns, n1(todo.returns, 'return to handle', 'returns to handle'), '#d9c2ff', '#24064f'], ['reviews', todo.reviews, n1(todo.reviews, 'review to check', 'reviews to check'), '#ffb5cf', '#4a0024'], ['stock#buy', todo.low, 'running low', '#ffd9b0', '#3d2000'], ['accounts#gaps', todo.gaps, n1(todo.gaps, 'cost to fill in', 'costs to fill in'), '#b5e8ec', '#04313a']] as const
  return (
    <Admin at="" title="Today" note="What waits for you now" action={<L className="btn press" href="/admin/products/new">Add a product</L>}>
      <div className="todo">{jobs.map(([k, n, t, c, i]) => <L key={k} className="press" href={'/admin/' + k} style={{ '--c': c, '--i': i } as React.CSSProperties}><b className="num">{n ?? 0}</b>{t}</L>)}</div>
      <section><div className="headrow"><h2>{month} so far</h2><L className="link" href="/admin/accounts">Accounts</L></div><div className="kpis num" style={{ marginTop: 14 }}>
        <div><span>Sales</span><b>{money(Math.round(b.sales))}</b><small>{before}: {money(Math.round(old.sales))}</small></div><div><span>{b.profit < 0 ? 'Loss' : 'Profit'}</span><b>{inr(Math.abs(b.profit))}</b><small>{before}: {money(Math.round(old.profit))}</small></div>
        <div><span>Orders</span><b>{b.orders}</b><small>Packed, or sold offline</small></div><div><span>Average order</span><b>{b.orders ? inr(b.sales / b.orders) : '₹0'}</b><small>After discounts</small></div></div></section>
      <div className="two">
        <section><h2 style={{ marginBottom: 18 }}>Sales by day</h2>{any ? <DayBars data={days} label={`Sales by day in ${month}`} /> : <p className="soft">No sales in {month} yet. An order counts when you mark it as packed.</p>}</section>
        <section><h2 style={{ marginBottom: 6 }}>Best sellers this month</h2>{b.best.length ? <table className="num"><tbody>{b.best.slice(0, 5).map(x => <tr key={x.slug + x.name}><td><Piece {...x} /></td><td className="r"><b>{x.qty}</b> sold</td></tr>)}</tbody></table> : <p className="soft">They show up with your first sale.</p>}</section>
      </div>
      <section><div className="headrow"><h2>Latest orders</h2><L className="link" href="/admin/orders">All orders</L></div>{last.length ? <table className="cards latest num"><thead><tr><th>Item</th><th>Order</th><th>Customer</th><th>Status</th><th className="r">Total</th></tr></thead><tbody>{last.map(o => { const [i, ...more] = [...o.order_items].sort((a, c) => a.n - c.n); return <tr key={o.no}><td>{i && <Piece {...i} name={(i.qty > 1 ? i.qty + ' × ' : '') + i.name} sub={more.length ? `and ${more.length} more` : `${colour(i.colour).name}, ${i.size_name.toLowerCase()}`} />}</td><td><L className="link" href={'/admin/orders?q=' + o.no}>{o.no}</L><small>{day(o.created_at)}</small></td><td>{o.name}<small>{o.city}</small></td><td><Status s={called[o.status]} /></td><td className="r"><b>{inr(o.total)}</b><small>{o.pay === 'cod' ? 'Cash on delivery' : 'Paid online'}</small></td></tr> })}</tbody></table> : <p className="soft">No orders yet. New ones show up here by themselves.</p>}</section>
    </Admin>
  )
}
