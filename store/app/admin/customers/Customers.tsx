'use client'
import { useRef, useState } from 'react'
import { Admin, Status } from '@/components/Admin'
import { L, useGo } from '@/components/L'
import { called, type Status as S } from '@/lib/orders'
import { day } from '@/lib/sample'
import { inr } from '@/lib/settings'
import { openCustomer } from './actions'
/* spent: paise, after refunds */
export type Person = { email: string; name: string; city: string; orders: number; spent: number; last: string }
export type Card = { phones: string[]; places: string[]; orders: { no: string; at: string; status: S; total: number }[]; requests: string[] | null; account: boolean }
export function Customers({ list, q }: { list: Person[]; q: string }) {
  const [find, setFind] = useState(q), [open, setOpen] = useState(''), [card, setCard] = useState<Card>(), [err, setErr] = useState(''), go = useGo(), want = useRef('')
  const show = async (e: string) => { setErr(''); setCard(undefined); if (open === e) { want.current = ''; return setOpen('') } setOpen(e); want.current = e; const r = await openCustomer(e).catch(() => ({ error: 'We could not reach the shop. Check your internet and try again.', card: undefined })); if (want.current !== e) return /* another one was opened meanwhile */; if (r.card) setCard(r.card); else { setErr(r.error!); setOpen('') } }
  return (
    <Admin at="customers" title="Customers" note="Everyone who has ordered. Spent is what reached you, after refunds." action={<form role="search" onSubmit={e => { e.preventDefault(); go('/admin/customers' + (find.trim() ? '?q=' + encodeURIComponent(find.trim()) : '')) }}><input type="search" aria-label="Search customers" placeholder="Name, email, phone or city" value={find} onChange={e => setFind(e.target.value)} style={{ width: 260 }} /></form>}>
      {err && <p className="err" role="alert">{err}</p>}
      {!list.length ? <p>{q ? <>Nobody matches “{q}”. <L className="link" href="/admin/customers">Show everyone</L></> : 'No customers yet. They show up here with their first order.'}</p> : <table className="cards num"><thead><tr><th>Name</th><th>City</th><th>Last order</th><th className="r">Orders</th><th className="r">Spent</th><th /></tr></thead>
        <tbody>{list.map(c => { const on = open === c.email; return [<tr key={c.email}><td><b>{c.name}</b><small style={{ overflowWrap: 'anywhere' }}>{c.email}</small></td><td>{c.city}</td><td>{day(c.last)}</td><td className="r">{c.orders} order{c.orders === 1 ? '' : 's'}</td><td className="r"><b>{inr(c.spent / 100)}</b></td><td className="r"><button type="button" className="btn line press" aria-expanded={on} aria-label={`${on ? 'Close' : 'Open'} ${c.name}`} onClick={() => show(c.email)}>{on ? 'Close' : 'Open'}</button></td></tr>,
          on && <tr key={c.email + 'x'}><td colSpan={6}>{!card ? <p className="waiting" role="status">Opening</p> : <div className="card who">
            <div className="stack"><p><a className="link" href={`mailto:${c.email}`} style={{ overflowWrap: 'anywhere' }}>{c.email}</a>{card.phones.map(p => <span key={p}><br /><a className="link" href={`tel:+91${p}`}>{p}</a>, <a className="link" target="_blank" rel="noreferrer" href={`https://wa.me/91${p}`}>WhatsApp</a></span>)}</p>{card.places.map(p => <p key={p} style={{ whiteSpace: 'pre-line', overflowWrap: 'anywhere' }}>{p}</p>)}<p className="soft">{card.account ? 'Has an account.' : 'Buys as a guest.'}</p></div>
            <div className="stack"><ul className="log">{card.orders.slice(0, 30).map(o => <li key={o.no}><span><L className="link" href={'/admin/orders?q=' + o.no}>{o.no}</L>, {day(o.at)}</span><span>{inr(o.total)} <Status s={called[o.status]} /></span></li>)}</ul>{card.requests && <p>Requests: {card.requests.slice(0, 20).map((r, i) => <span key={r}>{i > 0 && ', '}<L className="link" href={'/admin/requests#' + r}>{r}</L></span>)}</p>}</div></div>}</td></tr>] })}</tbody></table>}
      {list.length === 200 && <p className="soft">These are the newest 200. Search to find the others.</p>}
      <p className="soft">Each time you open a customer, it is written to the log.</p>
    </Admin>
  )
}
