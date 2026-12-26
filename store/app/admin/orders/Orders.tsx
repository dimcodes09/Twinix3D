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
import { Book, given, got, Refunds, Return, Ship, waits, type Parcel, type RetRow, type Run } from './Extra'
import { timeOf } from '@/lib/when'

export type Real = {
  id: string; no: string; status: S; pay: 'online' | 'cod'; email: string; phone: string; name: string; line: string; city: string; state: string; pin: string; gstin: string; items: number; coupon: string | null; coupon_off: number; prepaid_off: number; shipping: number; total: number; days: number; paid_at: string | null; created_at: string
  courier: string | null; tracking: string | null; asked: string | null; order_steps: { id: number; status: S; at: string }[]; invoices: { no: string } | null; emails: { id: number; kind: Kind; status: 'waiting' | 'sent' | 'failed'; sent_at: string | null; problem: string }[]
  order_items: { n: number; slug: string; name: string; what: string; colour: string; size: number; size_name: string; mat: 'pla' | 'petg' | 'resin'; price: number; qty: number; held: number; print_jobs: { status: 'waiting' | 'printing' | 'done' | 'gone'; qty: number; made: number; return_id: string | null }[] }[]
  cash_at: string | null; payments: { id: string; amount: number; method: string | null; created_at: string }[]; refunds: { id: string; payment_id: string | null; amount: number; status: 'asked' | 'pending' | 'done' | 'failed'; proof: string; created_at: string }[]; credit_notes: { no: string }[]; returns: RetRow[]; parcels: Parcel[]; flags: { id: number; say: string }[]
}
type By = { courier: string; number: string }
const when = (t: string) => timeOf(t, true)
/* would this email still be true? An answer to a return is not, once they asked again or kept it */
const holds = (o: Real, k: Kind) => fits(k, o.status) && (k !== 'back' || !['asked', 'withdrawn'].includes([...o.returns].sort((a, b) => b.created_at.localeCompare(a.created_at))[0]?.status ?? ''))
/* a failed email that would still be true. Older ones do not matter any more */
const lost = (o: Real) => o.emails.some(e => e.status === 'failed' && holds(o, e.kind))
const moved: Partial<Record<S, string>> = { confirmed: 'is confirmed', printing: 'is printing', packed: 'is packed, and its invoice is ready', shipped: 'is on its way', delivered: 'is delivered', cancelled: 'is cancelled', returned: 'came back' }
const tabs: Record<string, [string, (o: Real) => boolean]> = {
  all: ['All', () => true], confirm: ['To confirm', o => o.status === 'new'], make: ['To make', o => o.status === 'confirmed' || o.status === 'printing'], send: ['To send', o => o.status === 'packed'], way: ['On the way', o => o.status === 'shipped'], done: ['Delivered', o => o.status === 'delivered'],
  returns: ['Returns', o => o.returns.some(waits)], look: ['Look at this', o => o.flags.length > 0 || lost(o)],
}
const NET = 'We could not reach the shop. Check your internet and try again.'

export function Orders({ list, start, more, mailOn, ship }: { list: Real[]; start: string; more: boolean; mailOn: boolean; ship: string }) {
  const [tab, setTab] = useState('all'), [q, setQ] = useState(start), [open, setOpen] = useState(''), [err, setErr] = useState({ no: '', say: '' }), [done, setDone] = useState(''), line = useRef<HTMLParagraphElement>(null), [busy, setBusy] = useState(''), [max, setMax] = useState(30), router = useRouter(), timer = useRef(0)
  useEffect(() => { const f = () => { const h = location.hash.slice(1); if (h in tabs) setTab(h) }; f(); addEventListener('hashchange', f); return () => { removeEventListener('hashchange', f); clearTimeout(timer.current) } }, [])
  const k = q.trim().toLowerCase(), found = list.filter(o => !k || `${o.no} ${o.asked ?? ''} ${o.name} ${o.city} ${o.phone} ${o.email} ${o.tracking ?? ''} ${o.parcels.map(c => c.awb).join(' ')}`.toLowerCase().includes(k)), show = found.filter(tabs[tab][1]), last = list.find(o => o.courier)?.courier ?? couriers[0].name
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
      <div className="chips" style={{ margin: 0, padding: '4px 0' }} role="group" aria-label="Show">{Object.entries(tabs).map(([id, [n, f]]) => { const c = found.filter(f).length; return (id === 'look' || id === 'returns') && !c && tab !== id ? null : <button key={id} type="button" className="chip press" aria-pressed={tab === id} onClick={() => { setTab(id); setMax(30); history.replaceState(history.state, '', id === 'all' ? location.pathname + location.search : '#' + id) }}>{n} <span className="num">{c}</span></button> })}</div>
      {(more || start) && k !== start.toLowerCase() && <p><L className="link" href={'/admin/orders' + (k ? '?q=' + encodeURIComponent(k) : '')}>{k ? 'Search older orders too' : 'Show all orders'}</L></p>}
      {err.say && err.no !== open && <p className="err" role="alert">{err.no}: {err.say}</p>}
      <p role="status" tabIndex={-1} ref={line} className="done">{done}</p>
      {ship === 'practice' && (tab === 'send' || tab === 'way') && <p className="note">Parcels go to the practice courier on this computer. Nothing is picked up or charged.</p>}
      {!show.length ? <p>{k ? 'No order matches your search.' : list.length ? 'Nothing here right now.' : 'No orders yet. New ones show up here, and you get an email.'}</p> : <table className="cards num"><thead><tr><th>Item</th><th>Order</th><th>Customer</th><th>Status</th><th className="r">Total</th><th /></tr></thead>
        <tbody>{show.slice(0, max).map(o => { const lines = [...o.order_items].sort((a, b) => a.n - b.n), l = lines[0], p = lookOf(l), more = lines.length - 1, on = open === o.no; return [
          <tr key={o.no}><td><span className="cellp" style={vars(themeOf(p, l.colour))}><Shot p={p} colour={l.colour} /><span style={{ color: 'var(--text)' }}><b>{l.qty > 1 ? `${l.qty} × ` : ''}{l.name}{more > 0 && ` and ${more} more`}</b><small>{colour(l.colour).name}, {l.size_name.toLowerCase()}</small></span></span></td><td>{o.no}<small>{when(o.created_at)}{o.asked && `, ${o.asked}`}</small></td><td>{o.name}<small>{o.city}</small></td><td><Status s={called[o.status]} />{o.flags.length > 0 && <> <Status s="Look at this" /></>}{lost(o) && <> <Status s="Email failed" /></>}{o.returns.some(waits) && <> <Status s="Return" /></>}</td><td className="r"><b>{inr(o.total)}</b><small>{o.paid_at ? 'Paid online' : o.pay === 'cod' ? 'Cash on delivery' : 'Not paid'}</small></td><td className="r"><button type="button" className="btn line press" aria-expanded={on} aria-label={`${on ? 'Close' : 'Open'} ${o.no}`} onClick={() => setOpen(on ? '' : o.no)}>{on ? 'Close' : 'Open'}</button></td></tr>,
          on && <tr key={o.no + 'x'}><td colSpan={6}><One key={o.status + o.tracking} ship={ship} o={o} lines={lines} last={last} busy={!!busy} err={err.no === o.no ? err.say : ''} run={run} /></td></tr>] })}</tbody></table>}
      {show.length > max && <div><button type="button" className="btn line press" onClick={() => setMax(max + 30)}>Show more</button></div>}
    </Admin>
  )
}
function One({ o, lines, last, busy, err, run, ship }: { o: Real; lines: Real['order_items']; last: string; busy: boolean; err: string; ship: string; run: Run }) {
  const owner = useStaff().role === 'owner', [sure, setSure] = useState(''), [fix, setFix] = useState(false), [shelf, setShelf] = useState(!o.asked), [came, setCame] = useState(false), find = tracking(o.courier, o.tracking), s = o.status, open = s === 'new' || s === 'confirmed' || s === 'printing' || s === 'packed', paid = got(o) - given(o) > 0 || !!o.paid_at, booked = o.parcels.find(c => !c.return_id && (c.status === 'booked' || c.status === 'moving')), rets = [...o.returns].sort((a, b) => b.created_at.localeCompare(a.created_at)), cash = o.pay === 'cod' && !o.paid_at
  const go = (to: S, by?: By) => run(o.no, () => moveOrder(o.no, s, to, by, shelf), s === to ? 'has a new tracking number' : moved[to]!).then(() => setSure(''))
  /* moves that send an email or cannot be taken back ask once more */
  const ask = (to: S, text: string, sureText: string, bad?: boolean) => <button type="button" className={'btn press ' + (bad ? sure === to ? 'danger' : 'line' : '')} disabled={busy} onClick={() => sure === to ? go(to) : setSure(to)}>{sure === to ? sureText : text}</button>
  const hello = `Hello ${o.name.split(' ')[0]}, this is ${settings.name}. You ordered ${lines.map(l => `${l.qty} × ${l.name} in ${colour(l.colour).name}`).join(', ')} for ${inr(o.total)}, cash on delivery (${o.no}). Shall we make it for you?`
  const steps = [...o.order_steps].sort((a, b) => a.id - b.id), mails = [...o.emails].sort((a, b) => a.id - b.id)
  return (
    <div className="card two">
      <div className="stack">{o.flags.map(f => <div key={f.id} className="note"><p>{f.say}</p>{owner && <button type="button" className="link" disabled={busy} onClick={() => run(o.no, () => closeFlag(f.id), 'has one thing less to look at')}>I have taken care of it</button>}</div>)}
        <ul className="stack">{lines.map(x => <li key={x.n}>{x.qty} × <b>{x.name}</b>, {colour(x.colour).name}, {x.size_name.toLowerCase()}, {material(x.mat).name}<small className="soft" style={{ display: 'block' }}>{s === 'cancelled' ? 'Cancelled' : s === 'returned' ? 'Came back' : x.held === x.qty ? 'From the shelf' : ['packed', 'shipped', 'delivered'].includes(s) ? (x.held ? `${x.held} from the shelf, ${x.qty - x.held} printed` : 'Printed for this order') : x.held ? `${x.held} from the shelf, ${x.qty - x.held} to print` : 'To print'}{open && s !== 'packed' && (j => j && `, ${j.status === 'done' ? 'printed' : j.made ? `${j.made} of ${j.qty} printed` : j.status === 'printing' ? 'on the printer' : 'in the queue'}`)(x.print_jobs.find(j => !j.return_id))}</small></li>)}</ul>
        <div className="pl">{([['Items', o.items], [`Coupon ${o.coupon}`, -o.coupon_off], ['Paying online', -o.prepaid_off], ['Delivery', o.shipping]] as const).filter(x => x[1]).map(([a, b]) => <div key={a}><span>{a}</span><span>{b < 0 ? '−' : ''}{inr(Math.abs(b))}</span></div>)}<div className="tot"><span>Total</span><span>{inr(o.total)}</span></div></div>
        {o.asked && <p>From request {owner ? <L className="link" href={'/admin/requests#' + o.asked}>{o.asked}</L> : o.asked}, at the price of the quote.</p>}
        {o.invoices && <p><L className="link" href={`/admin/orders/${o.no}/invoice`}>Invoice {o.invoices.no}{o.credit_notes.length > 0 && ` and credit note ${o.credit_notes.map(c => c.no).join(', ')}`}</L></p>}
        <Refunds o={o} busy={busy} run={run} owner={owner} />
        <details><summary>What happened when</summary><ul className="log">{steps.map(x => <li key={x.id}><span>{x.status === 'new' ? 'Received' : called[x.status]}</span><span className="soft">{when(x.at)}</span></li>)}</ul></details>
        {mails.length > 0 && <details open={mails.some(m => m.status === 'failed' && holds(o, m.kind))}><summary>Emails <span className="soft num">{mails.length}</span></summary><ul className="log">{mails.map(m => <li key={m.id}><span>{mailNames[m.kind]}{m.problem && <small className={m.status === 'failed' ? 'err' : 'soft'}>{m.problem}</small>}</span><span className="soft">{m.status === 'sent' ? when(m.sent_at!) : m.status === 'failed' ? 'Did not go out' : m.problem ? 'Trying again soon' : 'Going out'}{m.status !== 'waiting' && holds(o, m.kind) && <> <button type="button" className="link" disabled={busy} onClick={() => run(o.no, () => sendAgain(m.id), 'gets that email again')}>Send again</button></>}</span></li>)}</ul></details>}
      </div>
      <div className="stack"><p><b>{o.name}</b><br />{o.line}<br />{o.city}, {o.state} {o.pin}{o.gstin && <><br />GSTIN {o.gstin}</>}</p><p><a className="link" href={`tel:+91${o.phone}`}>{o.phone}</a>, <a className="link" target="_blank" rel="noreferrer" href={`https://wa.me/91${o.phone}` + (s === 'new' ? '?text=' + encodeURIComponent(hello) : '')}>WhatsApp</a><br /><a className="link" href={`mailto:${o.email}`} style={{ overflowWrap: 'anywhere' }}>{o.email}</a></p>
        {err && <p className="err" role="alert">{err}</p>}
        {s === 'new' && <button type="button" className="btn press" disabled={busy} onClick={() => go('confirmed')}>{o.paid_at ? 'Yes, we make it' : 'Customer confirmed it'}</button>}
        {s === 'confirmed' && <button type="button" className="btn press" disabled={busy} onClick={() => go('printing')}>Start printing</button>}
        {(s === 'confirmed' || s === 'printing') && ask('packed', s === 'confirmed' ? 'Ready already, mark as packed' : 'Mark as packed', 'Sure? Make the invoice')}
        {rets.map(r => <Return key={r.id + r.status + r.how} o={o} r={r} busy={busy} run={run} owner={owner} ship={ship} last={last} />)}
        {s === 'packed' && <>{ship && <Book o={o} busy={busy} run={run} />}{booked?.awb ? <button type="button" className="btn line press" disabled={busy} onClick={() => sure === 'shipped' ? go('shipped') : setSure('shipped')}>{sure === 'shipped' ? 'Sure? The customer gets an email' : 'The courier has it'}</button> : <details open={!ship || undefined}><summary>{ship ? 'Send it another way' : 'Send it'}</summary><Ship courier={o.courier} number={o.tracking} last={last} busy={busy} save={by => go('shipped', by)} label="Mark as shipped" /><p style={{ marginTop: 14 }}><L className="link" href={`/admin/orders/${o.no}/label`}>Print an address label</L></p></details>}</>}
        {s === 'shipped' && <><p>{o.courier === own ? 'You bring it yourselves.' : <><b>{o.courier}</b>{o.tracking && <><br />{o.tracking}</>}{find && <><br /><a className="link" target="_blank" rel="noreferrer" href={find.url}>Track it</a></>}</>}</p>{booked && <Book o={o} busy={busy} run={run} />}{ask('delivered', 'Mark as delivered', cash ? `Sure? ${inr(o.total)} is paid` : 'Sure? It has arrived')}{booked ? null : fix ? <Ship courier={o.courier} number={o.tracking} last={last} busy={busy} save={by => go('shipped', by)} label="Save the new number" /> : <button type="button" className="link" onClick={() => setFix(true)}>Correct the courier or number</button>}{came ? <div className="retbox"><p><b>The parcel came back to you?</b> If you want to send it again, go back to packed instead.</p>{!o.asked && <label className="tick"><input type="checkbox" checked={shelf} onChange={e => setShelf(e.target.checked)} /><span>The pieces are good, put them back in stock</span></label>}<div className="acts"><button type="button" className="btn danger press" disabled={busy} onClick={() => go('returned')}>Yes, it is back here</button><button type="button" className="link" onClick={() => setCame(false)}>No</button></div></div> : <button type="button" className="link" onClick={() => setCame(true)}>It came back to us</button>}</>}
        {s === 'delivered' && o.courier && <p className="soft">Sent with {o.courier}{o.tracking && `, ${o.tracking}`}.</p>}
        {booked && s !== 'packed' && s !== 'shipped' && <><p className="note">A parcel is still booked for this order.</p><Book o={o} busy={busy} run={run} /></>}
        {open && !booked && (cash || owner) && ask('cancelled', 'Cancel order', paid ? 'Sure? Cancel and send the money back' : 'Sure? Cancel it', true)}
        {!o.returns.length && !o.refunds.length && !(booked?.status === 'moving' && s === 'shipped') && ({ printing: ['confirmed', 'Not printing yet? Go back'], shipped: ['packed', 'Not sent yet? Go back to packed'], delivered: ['shipped', 'Not there yet? Go back to shipped'] } as Partial<Record<S, [S, string]>>)[s]?.map((x, i, a) => i ? <button key={x} type="button" className="link" disabled={busy} onClick={() => go(a[0] as S)}>{x}</button> : null)}
        <p className="soft">{s === 'new' ? o.paid_at ? 'This was paid for a price that had ended. Say yes only if it is still right. If not, cancel it, and the money goes back by itself.' : 'Call or message the customer before you print.' : s === 'confirmed' || s === 'printing' ? `Packing makes the invoice, and an invoice cannot be changed later. ${cash ? 'Cancelling puts ready pieces back in stock.' : owner ? 'Cancelling sends the money back and puts ready pieces in stock.' : 'This order is paid, so only an owner can cancel it.'}` : s === 'packed' ? booked ? 'It turns to shipped by itself when the courier scans it.' : 'The customer gets an email with the courier and number.' : s === 'delivered' && cash ? 'Paid in cash on delivery.' : s === 'returned' && got(o) > given(o) ? 'The customer has paid. Give the money back.' : ''}</p></div>
    </div>
  )
}
