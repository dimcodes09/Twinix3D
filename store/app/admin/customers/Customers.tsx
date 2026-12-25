import { Admin } from '@/components/Admin'
import { day, moneyOf, sales } from '@/lib/sample'
import { inr } from '@/lib/settings'
export function Customers() {
  const m = new Map<string, { who: string; city: string; n: number; spent: number; last: string }>()
  for (const s of sales) { const c = m.get(s.who) ?? { who: s.who, city: s.city, n: 0, spent: 0, last: s.day }, x = moneyOf(s); c.n++; c.spent += x.paid - x.refund; m.set(s.who, c) }
  const list = [...m.values()].sort((a, b) => b.spent - a.spent)
  return <Admin at="customers" title="Customers"><table className="cards num"><thead><tr><th>Name</th><th>City</th><th>Last order</th><th className="r">Orders</th><th className="r">Spent</th></tr></thead><tbody>{list.map(c => <tr key={c.who}><td><b>{c.who}</b></td><td>{c.city}</td><td>{day(c.last)}</td><td className="r">{c.n} orders</td><td className="r"><b>{inr(c.spent)}</b></td></tr>)}</tbody></table><p className="soft">Every time someone opens a customer’s address or phone number, it is written to the log.</p></Admin>
}
