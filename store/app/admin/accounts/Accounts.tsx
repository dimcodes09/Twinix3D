'use client'
import { useState } from 'react'
import { Admin } from '@/components/Admin'
import { anyProduct } from '@/lib/products'
import { day, expenses, moneyOf, report, sales, TODAY, type Entry } from '@/lib/sample'
import { inr } from '@/lib/settings'
const groups = ['Filament', 'Electricity', 'Packaging', 'Shipping', 'Maintenance', 'Ads', 'Software', 'Other'], money = (n: number) => (n < 0 ? '−' : '') + inr(Math.abs(n))
export function Accounts() {
  const [month, setMonth] = useState('2026-12'), [mine, setMine] = useState<Entry[]>([]), [kind, setKind] = useState<Entry['kind']>('Expense'), [err, setErr] = useState('')
  const r = report(month, mine), out = ([['Making', r.making], ['GST to pay', r.gst], ['Refunds', r.refund], ['Other expenses', r.other], ['Discounts', r.off], ['Courier', r.ship], ['Payment fees', r.fee], ['Packaging', r.pack]] as [string, number][]).sort((a, b) => b[1] - a[1]), most = Math.max(...out.map(o => o[1]), 1)
  const book = [...mine, ...expenses, ...sales.filter(s => s.status !== 'Cancelled').map(s => ({ day: s.day, what: `${s.id}, ${anyProduct(s.slug)!.name}`, kind: 'Sale' as const, group: s.pay, amount: moneyOf(s).paid }))].filter(e => e.day.startsWith(month)).sort((a, b) => b.day.localeCompare(a.day))
  function add(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault(); const f = e.currentTarget, d = new FormData(f), amount = Math.round(+String(d.get('amount')).replace(/[^\d.]/g, '')), what = String(d.get('what')).trim()
    if (!what || !(amount > 0)) return setErr('Add what it was and the amount.')
    setErr(''); setMine([{ day: String(d.get('day')) || TODAY, what, kind, group: kind === 'Sale' ? 'Offline' : String(d.get('group')), amount }, ...mine]); f.reset()
  }
  return (
    <Admin at="accounts" title="Accounts" action={<select aria-label="Month" value={month} onChange={e => setMonth(e.target.value)} style={{ width: 'auto' }}><option value="2026-12">December 2026</option><option value="2026-11">November 2026</option></select>}>
      <div className="kpis num"><div><span>Sales</span><b>{inr(r.sales)}</b><small>{r.orders} online orders and offline sales</small></div><div><span>Costs</span><b>{inr(r.sales - r.profit)}</b><small>GST, making, courier and more</small></div><div><span>{r.profit < 0 ? 'Loss' : 'Profit'}</span><b>{inr(Math.abs(r.profit))}</b><small>{Math.round(r.profit / Math.max(r.sales, 1) * 100)}% of sales</small></div><div><span>COD on the way</span><b>{inr(sales.filter(s => s.pay === 'COD' && s.day.startsWith(month) && s.status === 'Shipped').reduce((a, s) => a + moneyOf(s).paid, 0))}</b><small>Earned, not in your bank yet</small></div></div>
      <div className="two">
        <section><h2 style={{ marginBottom: 16 }}>Where the money went</h2><div className="hbars num">{out.map(([n, v]) => <div key={n} title={`${n}: ${inr(v)}`}><span>{n}</span><i style={{ '--w': v / most * 100 + '%' } as React.CSSProperties} /><span>{inr(v)}</span></div>)}</div></section>
        <form className="card form" style={{ gap: 14 }} onSubmit={add} noValidate><h2>Add by hand</h2><div className="opts">{(['Expense', 'Sale'] as const).map(k => <button key={k} type="button" className="opt press" aria-pressed={k === kind} onClick={() => setKind(k)}>{k === 'Sale' ? 'Offline sale' : k}</button>)}</div><label>What was it?<input name="what" placeholder={kind === 'Sale' ? '3 planters at the market' : 'Mango filament, 1 kg'} /></label><div className="row"><label>Amount, ₹<input name="amount" inputMode="decimal" /></label><label>Date<input name="day" type="date" defaultValue={TODAY} max={TODAY} /></label></div>{kind === 'Expense' && <label>Type<select name="group">{groups.map(g => <option key={g}>{g}</option>)}</select></label>}{err && <p className="err" role="alert">{err}</p>}<button className="btn press">Add</button></form>
      </div>
      <section><h2 style={{ marginBottom: 8 }}>Every entry</h2><table className="cards num"><thead><tr><th>What</th><th>Date</th><th>Type</th><th className="r">Amount</th></tr></thead><tbody>{book.slice(0, 25).map((e, i) => <tr key={i}><td>{e.what}</td><td>{day(e.day)}</td><td>{e.kind}, {e.group.toLowerCase().replace('cod', 'COD')}</td><td className="r"><b>{money(e.kind === 'Expense' ? -e.amount : e.amount)}</b></td></tr>)}</tbody></table>{book.length > 25 && <p className="soft">Showing 25 of {book.length}.</p>}</section>
    </Admin>
  )
}
