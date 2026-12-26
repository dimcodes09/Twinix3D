'use client'
import { Admin, Item, Status } from '@/components/Admin'
import { DayBars } from '@/components/DayBars'
import { L } from '@/components/L'
import { useStaff } from '@/components/Staff'
import { best, day, moneyOf, report, sales, TODAY } from '@/lib/sample'
import { inr } from '@/lib/settings'
export function Today() {
  const now = report('2026-12'), old = report('2026-11'), top = best('2026-12').slice(0, 5), { todo } = useStaff()
  const days = Array.from({ length: 25 }, (_, i) => `2026-12-${String(i + 1).padStart(2, '0')}`).map(d => ({ x: day(d), y: sales.filter(s => s.day === d).reduce((a, s) => a + moneyOf(s).paid, 0) }))
  const jobs = [['requests#answer', todo.requests, `request${todo.requests === 1 ? '' : 's'} to answer`, '#ffb38a', '#451500'], ['orders#confirm', todo.confirm, 'to confirm', '#ffd84d', '#2b2100'], ['orders#make', todo.make, 'to make', '#a9c6ff', '#070f4a'], ['orders#send', todo.send, 'to send', '#a7e6b0', '#042d16'], ['orders#returns', todo.returns, `return${todo.returns === 1 ? '' : 's'} to handle`, '#d9c2ff', '#24064f'], ['reviews', todo.reviews, `review${todo.reviews === 1 ? '' : 's'} to check`, '#ffb5cf', '#4a0024']] as const
  return (
    <Admin at="" title="Today" note="What waits for you now" action={<L className="btn press" href="/admin/products/new">Add a product</L>}>
      <div className="todo">{jobs.map(([k, n, t, c, i]) => <L key={k} className="press" href={'/admin/' + k} style={{ '--c': c, '--i': i } as React.CSSProperties}><b className="num">{n ?? 0}</b>{t}</L>)}</div>
      <section><h2>December so far</h2><p className="sample">Sample figures from here down. Real ones come with Accounts.</p><div className="kpis num" style={{ marginTop: 14 }}>
        <div><span>Sales</span><b>{inr(now.sales - now.off)}</b><small>November: {inr(old.sales - old.off)}</small></div><div><span>Profit</span><b>{inr(now.profit)}</b><small>November: {inr(old.profit)}</small></div>
        <div><span>Orders</span><b>{now.orders}</b><small>November: {old.orders}</small></div><div><span>Average order</span><b>{inr((now.sales - now.off) / now.orders)}</b><small>After discounts</small></div></div></section>
      <div className="two">
        <section><h2 style={{ marginBottom: 18 }}>Sales by day</h2><DayBars data={days} label="Sales by day in December" /></section>
        <section><h2 style={{ marginBottom: 6 }}>Best sellers this month</h2><table className="num"><tbody>{top.map(({ p, n }) => <tr key={p.slug}><td><Item slug={p.slug} colour={p.colour} sub={p.what} /></td><td className="r"><b>{n}</b> sold</td></tr>)}</tbody></table></section>
      </div>
      <section><div className="headrow"><h2>Sample orders</h2><L className="link" href="/admin/orders">All orders</L></div><table className="cards num"><thead><tr><th>Item</th><th>Order</th><th>Customer</th><th>Status</th><th className="r">Paid</th></tr></thead><tbody>{sales.slice(0, 6).map(s => <tr key={s.id}><td><Item {...s} /></td><td>{s.id}<small>{s.day === TODAY ? 'Today' : day(s.day)}</small></td><td>{s.who}<small>{s.city}</small></td><td><Status s={s.status} /></td><td className="r"><b>{inr(moneyOf(s).paid)}</b><small>{s.pay}</small></td></tr>)}</tbody></table></section>
    </Admin>
  )
}
