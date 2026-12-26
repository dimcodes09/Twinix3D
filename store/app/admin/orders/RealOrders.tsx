'use client'
import { useState } from 'react'
import { L } from '@/components/L'
import { Shot } from '@/components/Shot'
import { Status } from '@/components/Admin'
import { colour } from '@/lib/colours'
import { material } from '@/lib/materials'
import { called, lookOf, type Status as S } from '@/lib/orders'
import { themeOf, vars } from '@/lib/products'
import { inr } from '@/lib/settings'
import { moveOrder } from './actions'
export type Real = { id: string; no: string; status: S; pay: 'online' | 'cod'; email: string; phone: string; name: string; line: string; city: string; state: string; pin: string; gstin: string; items: number; coupon: string | null; coupon_off: number; prepaid_off: number; shipping: number; total: number; days: number; paid_at: string | null; created_at: string; order_items: { n: number; slug: string; name: string; what: string; colour: string; size: number; size_name: string; mat: 'pla' | 'petg' | 'resin'; price: number; qty: number; held: number }[]; flags: string[] }
const when = (t: string) => new Date(t).toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit', timeZone: 'Asia/Kolkata' })
export function RealOrders({ list, q, start, more }: { list: Real[]; q: string; start: string; more: boolean }) {
  const [open, setOpen] = useState(''), [err, setErr] = useState(''), [busy, setBusy] = useState(''), [sure, setSure] = useState(''), show = list.filter(o => !q || `${o.no} ${o.name} ${o.city} ${o.phone} ${o.email}`.toLowerCase().includes(q))
  async function move(no: string, to: 'confirmed' | 'cancelled') { if (busy) return; setBusy(no); setErr(''); const bad = await moveOrder(no, to).catch(() => 'We could not reach the shop. Check your internet and try again.'); setBusy(''); setSure(''); if (bad) setErr(bad) }
  return (
    <section><h2 style={{ marginBottom: 8 }}>From the shop</h2>
      {(more || start) && q !== start.toLowerCase() && <p><L className="link" href={'/admin/orders' + (q ? '?q=' + encodeURIComponent(q) : '')}>{q ? 'Search older orders too' : 'Show all orders'}</L></p>}
      {err && <p className="err" role="alert">{err}</p>}
      {!show.length ? <p>{list.length ? 'No order matches your search.' : 'No orders yet. New ones show up here.'}</p> : <table className="cards num"><thead><tr><th>Item</th><th>Order</th><th>Customer</th><th>Status</th><th className="r">Total</th><th /></tr></thead>
        <tbody>{show.map(o => { const lines = [...o.order_items].sort((a, b) => a.n - b.n), l = lines[0], p = lookOf(l), more = lines.length - 1, cash = o.pay === 'cod' && (o.status === 'new' || o.status === 'confirmed'); return [
          <tr key={o.no}><td><span className="cellp" style={vars(themeOf(p, l.colour))}><Shot p={p} colour={l.colour} /><span style={{ color: 'var(--text)' }}><b>{l.qty > 1 ? `${l.qty} × ` : ''}{l.name}{more > 0 && ` and ${more} more`}</b><small>{colour(l.colour).name}, {l.size_name.toLowerCase()}</small></span></span></td><td>{o.no}<small>{when(o.created_at)}</small></td><td>{o.name}<small>{o.city}</small></td><td><Status s={called[o.status]} />{o.flags.length > 0 && <> <Status s="Look at this" /></>}</td><td className="r"><b>{inr(o.total)}</b><small>{o.paid_at ? 'Paid online' : o.pay === 'cod' ? 'Cash on delivery' : 'Not paid'}</small></td><td className="r"><button type="button" className="btn line press" aria-expanded={open === o.no} aria-label={`${open === o.no ? 'Close' : 'Open'} ${o.no}`} onClick={() => { setOpen(open === o.no ? '' : o.no); setSure('') }}>{open === o.no ? 'Close' : 'Open'}</button></td></tr>,
          open === o.no && <tr key={o.no + 'x'}><td colSpan={6}><div className="card two">
            <div className="stack">{o.flags.map(f => <p key={f} className="note">{f}</p>)}
              <ul className="stack">{lines.map(x => <li key={x.n}>{x.qty} × <b>{x.name}</b>, {colour(x.colour).name}, {x.size_name.toLowerCase()}, {material(x.mat).name}<small className="soft" style={{ display: 'block' }}>{o.status === 'cancelled' ? 'Back in stock' : x.held === x.qty ? 'From the shelf' : x.held ? `${x.held} from the shelf, ${x.qty - x.held} to print` : 'To print'}</small></li>)}</ul>
              <div className="pl">{([['Items', o.items], [`Coupon ${o.coupon}`, -o.coupon_off], ['Paying online', -o.prepaid_off], ['Delivery', o.shipping]] as const).filter(x => x[1]).map(([a, b]) => <div key={a}><span>{a}</span><span>{b < 0 ? '−' : ''}{inr(Math.abs(b))}</span></div>)}<div className="tot"><span>Total</span><span>{inr(o.total)}</span></div></div></div>
            <div className="stack"><p><b>{o.name}</b><br />{o.line}<br />{o.city}, {o.state} {o.pin}{o.gstin && <><br />GSTIN {o.gstin}</>}</p><p><a className="link" href={`tel:+91${o.phone}`}>{o.phone}</a><br /><a className="link" href={`mailto:${o.email}`} style={{ overflowWrap: 'anywhere' }}>{o.email}</a></p>
              {o.status === 'new' && <button type="button" className="btn press" disabled={!!busy} onClick={() => move(o.no, 'confirmed')}>Customer confirmed it</button>}
              {cash && <button type="button" className={'btn press ' + (sure === o.no ? 'danger' : 'line')} disabled={!!busy} onClick={() => sure === o.no ? move(o.no, 'cancelled') : setSure(o.no)}>{sure === o.no ? 'Sure? Cancel it' : 'Cancel order'}</button>}
              <p className="soft">{o.status === 'new' ? 'Call or message the customer before you print.' : o.paid_at ? 'Cancelling a paid order needs a refund. That comes in step 7.' : cash ? 'Cancelling puts ready pieces back in stock.' : ''}</p></div></div></td></tr>] })}</tbody></table>}
    </section>
  )
}
