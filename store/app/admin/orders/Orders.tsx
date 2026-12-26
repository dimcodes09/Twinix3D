'use client'
import { useRouter } from 'next/navigation'
import { useEffect, useRef, useState } from 'react'
import { Admin, Status } from '@/components/Admin'
import { L } from '@/components/L'
import { Shot } from '@/components/Shot'
import { useStaff } from '@/components/Staff'
import { colour } from '@/lib/colours'
import { couriers, own, tracking } from '@/lib/courier'
import { fits, mailNames, type Kind } from '@/lib/mail'
import { material } from '@/lib/materials'
import { called, lookOf, type Status as S } from '@/lib/orders'
import { themeOf, vars } from '@/lib/products'
import { inr, settings } from '@/lib/settings'
import { closeFlag, moveOrder, sendAgain } from './actions'

export type Real = {
  id: string; no: string; status: S; pay: 'online' | 'cod'; email: string; phone: string; name: string; line: string; city: string; state: string; pin: string; gstin: string; items: number; coupon: string | null; coupon_off: number; prepaid_off: number; shipping: number; total: number; days: number; paid_at: string | null; created_at: string
  courier: string | null; tracking: string | null; asked: string | null; order_steps: { id: number; status: S; at: string }[]; invoices: { no: string } | null; emails: { id: number; kind: Kind; status: 'waiting' | 'sent' | 'failed'; sent_at: string | null; problem: string }[]
  order_items: { n: number; slug: string; name: string; what: string; colour: string; size: number; size_name: string; mat: 'pla' | 'petg' | 'resin'; price: number; qty: number; held: number }[]; flags: { id: number; say: string }[]
}
type By = { courier: string; number: string }
const when = (t: string) => new Date(t).toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit', timeZone: 'Asia/Kolkata' })
/* a failed email that would still be true. Older ones do not matter any more */
const lost = (o: Real) => o.emails.some(e => e.status === 'failed' && fits(e.kind, o.status))
const moved: Partial<Record<S, string>> = { confirmed: 'is confirmed', printing: 'is printing', packed: 'is packed, and its invoice is ready', shipped: 'is on its way', delivered: 'is delivered', cancelled: 'is cancelled' }
const tabs: Record<string, [string, (o: Real) => boolean]> = {
  all: ['All', () => true], confirm: ['To confirm', o => o.status === 'new'], make: ['To make', o => o.status === 'confirmed' || o.status === 'printing'], send: ['To send', o => o.status === 'packed'], way: ['On the way', o => o.status === 'shipped'], done: ['Delivered', o => o.status === 'delivered'],
  look: ['Look at this', o => o.flags.length > 0 || lost(o)],
}
const NET = 'We could not reach the shop. Check your internet and try again.'

export function Orders({ list, start, more, mailOn }: { list: Real[]; start: string; more: boolean; mailOn: boolean }) {
  const [tab, setTab] = useState('all'), [q, setQ] = useState(start), [open, setOpen] = useState(''), [err, setErr] = useState({ no: '', say: '' }), [done, setDone] = useState(''), line = useRef<HTMLParagraphElement>(null), [busy, setBusy] = useState(''), [max, setMax] = useState(30), router = useRouter(), timer = useRef(0)
  useEffect(() => { const f = () => { const h = location.hash.slice(1); if (h in tabs) setTab(h) }; f(); addEventListener('hashchange', f); return () => { removeEventListener('hashchange', f); clearTimeout(timer.current) } }, [])
  const k = q.trim().toLowerCase(), found = list.filter(o => !k || `${o.no} ${o.asked ?? ''} ${o.name} ${o.city} ${o.phone} ${o.email} ${o.tracking ?? ''}`.toLowerCase().includes(k)), show = found.filter(tabs[tab][1]), last = list.find(o => o.courier)?.courier ?? couriers[0].name
  // the button that was pressed may be gone now: the keyboard goes on from the order, or from the line that says what happened
  useEffect(() => { if (done && (!document.activeElement || document.activeElement === document.body)) (document.querySelector<HTMLElement>(`[aria-label="Close ${done.split(' ')[0]}"]`) ?? line.current)?.focus({ preventScroll: true }) }, [done, list])
  async function run(no: string, f: () => Promise<string | undefined>, say: string) {
    if (busy) return false; setBusy(no); setErr({ no: '', say: '' }); setDone(''); const bad = await f().catch(() => NET); setBusy(''); if (bad) setErr({ no, say: bad }); else setDone(`${no} ${say}.`)
    clearTimeout(timer.current); timer.current = window.setTimeout(() => router.refresh(), 2500) // by then the email has gone out
    return !bad
  }
  return (
    <Admin at="orders" title="Orders" note="An order moves on when you press its button. The customer gets the email by itself." action={<input type="search" aria-label="Search orders" placeholder="Order, name, phone or city" value={q} onChange={e => { setQ(e.target.value); setMax(30) }} style={{ width: 260 }} />}>
      {!mailOn && <p className="note">Emails are not switched on yet, so they wait. The README says which keys are missing.</p>}
      <div className="chips" style={{ margin: 0, padding: '4px 0' }} role="group" aria-label="Show">{Object.entries(tabs).map(([id, [n, f]]) => { const c = found.filter(f).length; return id === 'look' && !c && tab !== id ? null : <button key={id} type="button" className="chip press" aria-pressed={tab === id} onClick={() => { setTab(id); setMax(30); history.replaceState(history.state, '', id === 'all' ? location.pathname + location.search : '#' + id) }}>{n} <span className="num">{c}</span></button> })}</div>
      {(more || start) && k !== start.toLowerCase() && <p><L className="link" href={'/admin/orders' + (k ? '?q=' + encodeURIComponent(k) : '')}>{k ? 'Search older orders too' : 'Show all orders'}</L></p>}
      {err.say && err.no !== open && <p className="err" role="alert">{err.no}: {err.say}</p>}
      <p role="status" tabIndex={-1} ref={line} className="done">{done}</p>
      {!show.length ? <p>{k ? 'No order matches your search.' : list.length ? 'Nothing here right now.' : 'No orders yet. New ones show up here, and you get an email.'}</p> : <table className="cards num"><thead><tr><th>Item</th><th>Order</th><th>Customer</th><th>Status</th><th className="r">Total</th><th /></tr></thead>
        <tbody>{show.slice(0, max).map(o => { const lines = [...o.order_items].sort((a, b) => a.n - b.n), l = lines[0], p = lookOf(l), more = lines.length - 1, on = open === o.no; return [
          <tr key={o.no}><td><span className="cellp" style={vars(themeOf(p, l.colour))}><Shot p={p} colour={l.colour} /><span style={{ color: 'var(--text)' }}><b>{l.qty > 1 ? `${l.qty} × ` : ''}{l.name}{more > 0 && ` and ${more} more`}</b><small>{colour(l.colour).name}, {l.size_name.toLowerCase()}</small></span></span></td><td>{o.no}<small>{when(o.created_at)}{o.asked && `, ${o.asked}`}</small></td><td>{o.name}<small>{o.city}</small></td><td><Status s={called[o.status]} />{o.flags.length > 0 && <> <Status s="Look at this" /></>}{lost(o) && <> <Status s="Email failed" /></>}</td><td className="r"><b>{inr(o.total)}</b><small>{o.paid_at ? 'Paid online' : o.pay === 'cod' ? 'Cash on delivery' : 'Not paid'}</small></td><td className="r"><button type="button" className="btn line press" aria-expanded={on} aria-label={`${on ? 'Close' : 'Open'} ${o.no}`} onClick={() => setOpen(on ? '' : o.no)}>{on ? 'Close' : 'Open'}</button></td></tr>,
          on && <tr key={o.no + 'x'}><td colSpan={6}><One key={o.status + o.tracking} o={o} lines={lines} last={last} busy={!!busy} err={err.no === o.no ? err.say : ''} run={run} /></td></tr>] })}</tbody></table>}
      {show.length > max && <div><button type="button" className="btn line press" onClick={() => setMax(max + 30)}>Show more</button></div>}
    </Admin>
  )
}
function One({ o, lines, last, busy, err, run }: { o: Real; lines: Real['order_items']; last: string; busy: boolean; err: string; run: (no: string, f: () => Promise<string | undefined>, say: string) => Promise<boolean> }) {
  const owner = useStaff().role === 'owner', [sure, setSure] = useState(''), [fix, setFix] = useState(false), find = tracking(o.courier, o.tracking), s = o.status, open = s === 'new' || s === 'confirmed' || s === 'printing', cash = o.pay === 'cod' && !o.paid_at
  const go = (to: S, by?: By) => run(o.no, () => moveOrder(o.no, s, to, by), s === to ? 'has a new tracking number' : moved[to]!)
  /* moves that send an email or cannot be taken back ask once more */
  const ask = (to: S, text: string, sureText: string, bad?: boolean) => <button type="button" className={'btn press ' + (bad ? sure === to ? 'danger' : 'line' : '')} disabled={busy} onClick={() => sure === to ? go(to) : setSure(to)}>{sure === to ? sureText : text}</button>
  const hello = `Hello ${o.name.split(' ')[0]}, this is ${settings.name}. You ordered ${lines.map(l => `${l.qty} × ${l.name} in ${colour(l.colour).name}`).join(', ')} for ${inr(o.total)}, cash on delivery (${o.no}). Shall we make it for you?`
  const steps = [...o.order_steps].sort((a, b) => a.id - b.id), mails = [...o.emails].sort((a, b) => a.id - b.id)
  return (
    <div className="card two">
      <div className="stack">{o.flags.map(f => <div key={f.id} className="note"><p>{f.say}</p>{owner && <button type="button" className="link" disabled={busy} onClick={() => run(o.no, () => closeFlag(f.id), 'has one thing less to look at')}>I have taken care of it</button>}</div>)}
        <ul className="stack">{lines.map(x => <li key={x.n}>{x.qty} × <b>{x.name}</b>, {colour(x.colour).name}, {x.size_name.toLowerCase()}, {material(x.mat).name}<small className="soft" style={{ display: 'block' }}>{s === 'cancelled' ? 'Back in stock' : x.held === x.qty ? 'From the shelf' : x.held ? `${x.held} from the shelf, ${x.qty - x.held} to print` : 'To print'}</small></li>)}</ul>
        <div className="pl">{([['Items', o.items], [`Coupon ${o.coupon}`, -o.coupon_off], ['Paying online', -o.prepaid_off], ['Delivery', o.shipping]] as const).filter(x => x[1]).map(([a, b]) => <div key={a}><span>{a}</span><span>{b < 0 ? '−' : ''}{inr(Math.abs(b))}</span></div>)}<div className="tot"><span>Total</span><span>{inr(o.total)}</span></div></div>
        {o.asked && <p>From request {owner ? <L className="link" href={'/admin/requests#' + o.asked}>{o.asked}</L> : o.asked}, at the price of the quote.</p>}
        {o.invoices && <p><L className="link" href={`/admin/orders/${o.no}/invoice`}>Invoice {o.invoices.no}</L></p>}
        <details><summary>What happened when</summary><ul className="log">{steps.map(x => <li key={x.id}><span>{x.status === 'new' ? 'Received' : called[x.status]}</span><span className="soft">{when(x.at)}</span></li>)}</ul></details>
        {mails.length > 0 && <details open={mails.some(m => m.status === 'failed' && fits(m.kind, s))}><summary>Emails <span className="soft num">{mails.length}</span></summary><ul className="log">{mails.map(m => <li key={m.id}><span>{mailNames[m.kind]}{m.problem && <small className={m.status === 'failed' ? 'err' : 'soft'}>{m.problem}</small>}</span><span className="soft">{m.status === 'sent' ? when(m.sent_at!) : m.status === 'failed' ? 'Did not go out' : m.problem ? 'Trying again soon' : 'Going out'}{m.status !== 'waiting' && fits(m.kind, s) && <> <button type="button" className="link" disabled={busy} onClick={() => run(o.no, () => sendAgain(m.id), 'gets that email again')}>Send again</button></>}</span></li>)}</ul></details>}
      </div>
      <div className="stack"><p><b>{o.name}</b><br />{o.line}<br />{o.city}, {o.state} {o.pin}{o.gstin && <><br />GSTIN {o.gstin}</>}</p><p><a className="link" href={`tel:+91${o.phone}`}>{o.phone}</a>, <a className="link" target="_blank" rel="noreferrer" href={`https://wa.me/91${o.phone}` + (s === 'new' ? '?text=' + encodeURIComponent(hello) : '')}>WhatsApp</a><br /><a className="link" href={`mailto:${o.email}`} style={{ overflowWrap: 'anywhere' }}>{o.email}</a></p>
        {err && <p className="err" role="alert">{err}</p>}
        {s === 'new' && <button type="button" className="btn press" disabled={busy} onClick={() => go('confirmed')}>{o.paid_at ? 'Yes, we make it' : 'Customer confirmed it'}</button>}
        {s === 'confirmed' && <button type="button" className="btn press" disabled={busy} onClick={() => go('printing')}>Start printing</button>}
        {(s === 'confirmed' || s === 'printing') && ask('packed', s === 'confirmed' ? 'Ready already, mark as packed' : 'Mark as packed', 'Sure? Make the invoice')}
        {s === 'packed' && <Ship o={o} last={last} busy={busy} save={by => go('shipped', by)} label="Mark as shipped" />}
        {s === 'shipped' && <><p>{o.courier === own ? 'You bring it yourselves.' : <><b>{o.courier}</b>{o.tracking && <><br />{o.tracking}</>}{find && <><br /><a className="link" target="_blank" rel="noreferrer" href={find.url}>Track it</a></>}</>}</p>{ask('delivered', 'Mark as delivered', cash ? `Sure? ${inr(o.total)} is paid` : 'Sure? It has arrived')}{fix ? <Ship o={o} last={last} busy={busy} save={by => go('shipped', by)} label="Save the new number" /> : <button type="button" className="link" onClick={() => setFix(true)}>Correct the courier or number</button>}</>}
        {s === 'delivered' && o.courier && <p className="soft">Sent with {o.courier}{o.tracking && `, ${o.tracking}`}.</p>}
        {open && cash && ask('cancelled', 'Cancel order', 'Sure? Cancel it', true)}
        {({ printing: ['confirmed', 'Not printing yet? Go back'], shipped: ['packed', 'Not sent yet? Go back to packed'], delivered: ['shipped', 'Not there yet? Go back to shipped'] } as Partial<Record<S, [S, string]>>)[s]?.map((x, i, a) => i ? <button key={x} type="button" className="link" disabled={busy} onClick={() => go(a[0] as S)}>{x}</button> : null)}
        <p className="soft">{s === 'new' ? o.paid_at ? 'This was paid for a price that had ended. Say yes only if it is still right. If not, refund it in Razorpay and tell the customer.' : 'Call or message the customer before you print.' : s === 'confirmed' || s === 'printing' ? `Packing makes the invoice, and an invoice cannot be changed later. ${cash ? 'Cancelling puts ready pieces back in stock.' : 'Cancelling a paid order needs a refund, and the shop cannot do that yet.'}` : s === 'packed' ? 'The customer gets an email with the courier and number.' : s === 'delivered' && cash ? 'Paid in cash on delivery.' : ''}</p></div>
    </div>
  )
}
function Ship({ o, last, busy, save, label }: { o: Real; last: string; busy: boolean; save: (by: By) => void; label: string }) {
  const [courier, setCourier] = useState(o.courier ?? last), [number, setNumber] = useState(o.tracking ?? '')
  return (
    <form className="form" style={{ gap: 12 }} noValidate onSubmit={e => { e.preventDefault(); save({ courier, number }) }}>
      <label>Courier<select value={courier} onChange={e => setCourier(e.target.value)}>{couriers.map(c => <option key={c.name}>{c.name}</option>)}</select></label>
      {courier !== own && <label>Tracking number<input value={number} maxLength={50} autoCapitalize="characters" autoComplete="off" spellCheck={false} onChange={e => setNumber(e.target.value)} /></label>}
      <button className="btn press" disabled={busy}>{label}</button>
    </form>
  )
}
