'use client'
import { useRouter } from 'next/navigation'
import { useEffect, useRef, useState } from 'react'
import { Admin, Status } from '@/components/Admin'
import { Ask } from '@/components/Ask'
import { L } from '@/components/L'
import { Months } from '@/components/Months'
import { Piece } from '@/components/Piece'
import { kindName, minus, money, plus, supplies, sumOf, wayName, year, type Books, type Gap, type Line, type Way } from '@/lib/books'
import { dayNow } from '@/lib/contact'
import type { Product } from '@/lib/products'
import { inr, rupees } from '@/lib/settings'
import { newKey, toMoney, useRun } from '@/lib/use-run'
import { day, monthName } from '@/lib/when'
import { arrived, crossOut, fillCost, saveCosts, spend } from './actions'
import { Add } from './Add'

const tabs = { month: 'This month', add: 'Add by hand', way: 'On its way', all: 'Every entry', costs: 'My costs' } as const
type Tab = keyof typeof tabs
export function Accounts({ b, list }: { b: Books; list: Product[] }) {
  const [tab, setTab] = useState<Tab>('month'), chips = useRef<HTMLDivElement>(null), router = useRouter(), now = dayNow().slice(0, 7), at = b.month.slice(0, 7)
  useEffect(() => { const f = () => { const h = location.hash.slice(1); setTab(h in tabs ? h as Tab : 'month'); if (h === 'gaps') requestAnimationFrame(() => document.getElementById('gaps')?.scrollIntoView()) }; f(); addEventListener('hashchange', f); return () => removeEventListener('hashchange', f) }, [])
  // on a phone the row of buttons is wider than the screen: keep the chosen one in sight
  useEffect(() => { const c = chips.current!, a = c.querySelector<HTMLElement>('[aria-pressed=true]'); if (a) c.scrollLeft += a.getBoundingClientRect().left - c.getBoundingClientRect().left - (c.clientWidth - a.offsetWidth) / 2 }, [tab])
  // two years back, and the chosen month if it is older
  const months = Array.from({ length: 24 }, (_, i) => new Date(Date.UTC(+now.slice(0, 4), +now.slice(5) - 1 - i, 1)).toISOString().slice(0, 7)); if (!months.includes(at)) months.push(at)
  const show = (t: Tab) => { setTab(t); history.replaceState(history.state, '', t === 'month' ? location.pathname + location.search : '#' + t) }, count: Partial<Record<Tab, number>> = { way: b.way.length, all: b.lines.length }
  return (
    <Admin at="accounts" title="Accounts" note="Orders, parcels and prints write themselves down here. You add the rest." action={<div className="pair"><select aria-label="Month" value={at} onChange={e => router.push(`/admin/accounts?m=${e.target.value}${location.hash}`, { scroll: false })} style={{ width: 'auto' }}>{months.map(m => <option key={m} value={m}>{monthName(m)}</option>)}</select><L className="btn line press" href={`/admin/accounts/report?m=${at}`}>Monthly report</L></div>}>
      <div className="chips" ref={chips} style={{ margin: 0, padding: '4px 0' }} role="group" aria-label="Show">{(Object.keys(tabs) as Tab[]).map(t => <button key={t} type="button" className="chip press" aria-pressed={tab === t} onClick={() => show(t)}>{t === 'month' && at !== now ? monthName(at) : tabs[t]}{!!count[t] && <> <span className="num">{count[t]}</span></>}</button>)}</div>
      {tab === 'month' && <Month b={b} go={show} />}{tab === 'add' && <Add key={at} b={b} list={list} />}{tab === 'way' && <OnItsWay b={b} />}{tab === 'all' && <Entries key={at} b={b} go={show} />}{tab === 'costs' && <MyCosts b={b} />}
    </Admin>
  )
}

function Month({ b, go }: { b: Books; go: (t: Tab) => void }) {
  const cost = sumOf([b.sales, -b.profit]), way = sumOf(b.way.map(w => w.amount)), out = minus.map(([k, n]) => [n, -(b.sums[k] ?? 0)] as const).filter(x => x[1] > 0).sort((x, y) => y[1] - x[1]), most = Math.max(...out.map(o => o[1]), 1), bought = supplies.filter(([k]) => b.sums[k]), ways = (['online', 'cod', 'shop'] as Way[]).filter(w => b.ways[w])
  const name = monthName(b.month), nothing = !b.lines.some(l => !l.void), last = year(b)
  return (<>
    <div className="kpis num"><div><span>Sales</span><b>{money(Math.round(b.sales))}</b><small>{b.orders ? `${b.orders} ${b.orders === 1 ? 'sale' : 'sales'}, after discounts and refunds` : 'No sales'}</small></div><div><span>Costs</span><b>{money(Math.round(cost))}</b><small>Everything that comes off</small></div><div><span>{b.profit < 0 ? 'Loss' : 'Profit'}</span><b>{inr(Math.abs(b.profit))}</b><small>{b.sales > 0 ? `${Math.round(Math.abs(b.profit) / b.sales * 100)}% of sales` : 'Sales less costs'}</small></div><div><span>On its way</span><b>{inr(way)}</b><small>{b.way.length ? <button type="button" className="link" onClick={() => go('way')}>Earned, not in your bank yet</button> : 'Everything has arrived'}</small></div></div>
    {!b.costs.sure && <p className="note">Making, packing and payment fees still use starting guesses. <button type="button" className="link" onClick={() => go('costs')}>Put in your own costs</button></p>}
    <Gaps list={b.gaps} />
    {last.some(m => m.sales || m.profit) && <section><h2 style={{ marginBottom: 14 }}>The last 12 months</h2><Months data={last} /></section>}
    {nothing ? <div className="empty"><h2>Nothing in {name}</h2><p>An order counts as a sale when you mark it as packed. That is when its invoice is made.</p><button type="button" className="btn press" onClick={() => go('add')}>Add something by hand</button></div> : <>
      <div className="two">
        <section><h2 style={{ marginBottom: 6 }}>How the {b.profit < 0 ? 'loss' : 'profit'} adds up</h2><ProfitLines b={b} /></section>
        <div className="stack" style={{ gap: 34 }}>
          <section><h2 style={{ marginBottom: 16 }}>Where the money went</h2>{out.length ? <div className="hbars num">{out.map(([n, v]) => <div key={n}><span>{n}</span><i style={{ '--w': v / most * 100 + '%' } as React.CSSProperties} /><span>{inr(v)}</span></div>)}</div> : <p className="soft">No costs yet.</p>}</section>
          {bought.length > 0 && <section><h2 style={{ marginBottom: 4 }}>Bought for printing</h2><p className="soft">Already part of making and packing above, so it is not taken off twice.</p><dl className="pl num">{bought.map(([k, n]) => <div key={k}><dt>{n}</dt><dd>{rupees(-b.sums[k]!)}</dd></div>)}</dl></section>}
        </div>
      </div>
      {ways.length > 0 && <section><h2 style={{ marginBottom: 8 }}>Online, cash and offline</h2><table className="cards num"><thead><tr><th>Sold</th><th className="r">Orders</th><th className="r">Sales</th><th className="r">Left over</th></tr></thead><tbody>{ways.map(w => <tr key={w}><td><b>{wayName[w]}</b></td><td className="r" data-l="Orders">{b.ways[w]!.orders}</td><td className="r" data-l="Sales">{money(b.ways[w]!.sales)}</td><td className={'r' + (b.ways[w]!.profit < 0 ? ' err' : '')} data-l="Left over"><b>{money(b.ways[w]!.profit)}</b></td></tr>)}</tbody></table><p className="soft" style={{ marginTop: 8 }}>Left over is before costs that belong to no order, such as ads, repairs and wasted filament.</p></section>}
      {b.best.length > 0 && <section><h2 style={{ marginBottom: 8 }}>Best sellers</h2><table className="cards num"><thead><tr><th>Product</th><th className="r">Sold</th><th className="r">Sales</th><th className="r">After making</th></tr></thead><tbody>{b.best.map(x => <tr key={x.slug + x.name}><td><Piece {...x} /></td><td className="r" data-l="Sold"><b>{x.qty}</b></td><td className="r" data-l="Sales">{money(x.net)}</td><td className={'r' + (x.left < 0 ? ' err' : '')} data-l="After making">{money(x.left)}</td></tr>)}</tbody></table></section>}
    </>}
  </>)
}
export function ProfitLines({ b }: { b: Books }) {
  const row = ([k, n]: readonly [keyof Books['sums'], string]) => b.sums[k] ? <div key={k}><dt>{n}</dt><dd>{money(b.sums[k]!)}</dd></div> : null
  return <dl className="pl num">{plus.map(row)}<div className="sub"><dt>Sales</dt><dd>{money(b.sales)}</dd></div>{minus.map(row)}<div className="tot"><dt>{b.profit < 0 ? 'Loss' : 'Profit'}</dt><dd>{rupees(Math.abs(b.profit))}</dd></div></dl>
}

/* what the shop cannot know by itself. A line goes away once it is filled in */
function Gaps({ list }: { list: Gap[] }) {
  const [all, setAll] = useState(false); if (!list.length) return <span id="gaps" />
  return <section id="gaps" className="card"><div><h2>Fill these in</h2><p className="soft">Without them the profit looks higher than it is.</p></div><ul className="gaps">{(all ? list : list.slice(0, 5)).map(g => <Gap1 key={g.kind + g.no + g.n} g={g} />)}</ul>{list.length > 5 && !all && <button type="button" className="link" style={{ justifySelf: 'start' }} onClick={() => setAll(true)}>Show all {list.length}</button>}</section>
}
function Gap1({ g }: { g: Gap }) {
  const [v, setV] = useState(''), [key] = useState(newKey), { busy, err, run, setErr } = useRun(), today = dayNow(), making = g.kind === 'making'
  const ask = { sent: `What did ${g.say || 'the courier'} charge?`, back: 'What did the way back cost?', again: 'What did sending the new piece cost?', making: `${g.say}. What did one piece cost you to make?` }[g.kind]
  const save = (e: React.FormEvent) => { e.preventDefault(); const n = toMoney(v); if (isNaN(n)) return setErr('Type an amount. 0 is fine.'); run(() => making ? fillCost(g.no, g.n, n) : spend({ key, day: today, grp: 'courier', amount: n, say: g.kind === 'sent' ? '' : g.kind === 'back' ? 'Way back' : 'New piece', no: g.no, part: g.kind as 'sent', n: g.n })) }
  return <li><form onSubmit={save} noValidate><label htmlFor={key}><span>{ask}</span><small className="soft"><L className="link" href={'/admin/orders?q=' + g.no}>{g.no}</L>, {day(g.since)}</small></label><span className="amount"><span aria-hidden="true">₹</span><input id={key} inputMode="decimal" value={v} aria-invalid={!!err || undefined} onChange={e => { setV(e.target.value); setErr('') }} /></span><button className="btn press" disabled={busy}>Save</button></form>{err && <p className="err" role="alert">{err}</p>}</li>
}

const whole = (n: number) => money(Math.round(n))
function OnItsWay({ b }: { b: Books }) {
  const [on, setOn] = useState<string[]>([]), [when, setWhen] = useState(dayNow), { busy, err, done, run } = useRun(), mine = b.way.filter(w => on.includes(w.no)), sum = sumOf(mine.map(w => w.amount)), every = b.way.length > 0 && mine.length === b.way.length
  const part = (w: Way) => sumOf(b.way.filter(x => x.way === w).map(x => x.amount))
  return (<>
    <section className="stack"><p>You have earned this money, but it has not reached your bank yet. Online money comes from Razorpay less its fee. Cash comes from the courier.{b.way.some(w => w.amount < 0) && ' An amount with a minus is taken off your next payout, because you gave money back.'}</p>
      {done && <p className="done" role="status">{done}</p>}
      {b.way.length ? <form className="stack" onSubmit={async e => { e.preventDefault(); if (await run(() => arrived(mine.map(w => w.no), when), sum < 0 ? `${money(sum)} is settled.` : `${rupees(sum)} is in your bank.`)) setOn([]) }}>
        <div className="kpis num three"><div><span>All together</span><b>{whole(sumOf(b.way.map(w => w.amount)))}</b><small>{b.way.length} {b.way.length === 1 ? 'order' : 'orders'}</small></div><div><span>From Razorpay</span><b>{whole(part('online'))}</b></div><div><span>From the courier</span><b>{whole(part('cod'))}</b></div></div>
        <table className="cards ledger num ticktable"><thead><tr><th><label className="tick"><input type="checkbox" checked={every} onChange={() => setOn(every ? [] : b.way.map(w => w.no))} />All orders</label></th><th>From</th><th>Since</th><th className="r">Amount</th></tr></thead><tbody>{b.way.map(w => <tr key={w.no}><td><label className="tick"><input type="checkbox" checked={on.includes(w.no)} onChange={() => setOn(on.includes(w.no) ? on.filter(x => x !== w.no) : [...on, w.no])} /><b>{w.no}</b></label></td><td>{w.way === 'cod' ? 'Courier' : 'Razorpay'}</td><td>{day(w.since)}</td><td className="r"><b>{money(w.amount)}</b></td></tr>)}</tbody></table>
        <div className="arrive form"><label>It arrived on<input type="date" value={when} max={dayNow()} onChange={e => setWhen(e.target.value)} /></label><button className="btn press" disabled={busy || !mine.length}>{mine.length ? sum < 0 ? `${money(sum)} settled` : `${rupees(sum)} arrived` : 'Tick what arrived'}</button></div>{err && <p className="err" role="alert">{err}</p>}
      </form> : <div className="empty"><h2>Nothing on its way</h2><p>Paid orders and collected cash show up here until you tick them off.</p></div>}</section>
    {b.arrived.length > 0 && <section><h2 style={{ marginBottom: 8 }}>Arrived in {monthName(b.month)}</h2><table className="cards ledger num"><thead><tr><th>Order</th><th>Arrived</th><th>From</th><th className="r">Amount</th><th /></tr></thead><tbody>{b.arrived.map(a => <tr key={a.id}><td><b>{a.no}</b></td><td>{day(a.day)}</td><td>{a.way === 'cod' ? 'Courier' : 'Razorpay'}</td><td className="r"><b>{money(a.amount)}</b></td><td className="r"><button type="button" className="link" disabled={busy} aria-label={`${a.no} did not arrive`} onClick={() => run(() => crossOut('bank', a.id), `${a.no} is on its way again.`)}>Undo</button></td></tr>)}</tbody></table></section>}
  </>)
}

/* an offline sale comes as "2 × Name", and its note on the next line */
const what = (l: Line) => l.kind === 'sale' ? l.ref ? 'Order' : l.say.split('\n')[0] : l.kind === 'back' ? 'Money back' : kindName[l.kind], about = (l: Line) => l.kind === 'sale' && !l.ref ? l.say.split('\n')[1] ?? '' : l.say
function Entries({ b, go }: { b: Books; go: (t: Tab) => void }) {
  const [max, setMax] = useState(40), [gone, setGone] = useState<Line | null>(null), { busy, err, done, run } = useRun(), name = monthName(b.month)
  if (!b.lines.length) return <div className="empty"><h2>Nothing in {name}</h2><p>Orders write themselves down when you pack them.</p><button type="button" className="btn press" onClick={() => go('add')}>Add something by hand</button></div>
  return (<section>
    {done && <p className="done" role="status">{done}</p>}{err && <p className="err" role="alert">{err}</p>}
    <table className="cards ledger num"><thead><tr><th>What</th><th>Date</th><th>Sold</th><th className="r">Amount</th><th /></tr></thead><tbody>{b.lines.slice(0, max).map((l, i) => <tr key={i} className={l.void ? 'gone' : ''}>
      <td><b>{what(l)}</b>{l.ref && <> <L className="link" href={'/admin/orders?q=' + l.ref}>{l.ref}</L></>}{about(l) && <small>{about(l)}</small>}</td><td>{day(l.day)}</td><td>{l.way ? wayName[l.way] : ''}</td>
      <td className="r"><b>{money(l.amount)}</b>{l.void ? <small>crossed out</small> : !l.counts && <small>in the {l.kind === 'boxes' ? 'packing' : 'making'} cost</small>}</td><td className="r">{l.id !== null && !l.void && <button type="button" className="link" aria-label={`Cross out ${what(l)}, ${money(l.amount)}`} onClick={() => setGone(l)}>Cross out</button>}</td></tr>)}</tbody></table>
    {b.lines.length > max && <button type="button" className="btn line press" style={{ marginTop: 18 }} onClick={() => setMax(max + 80)}>Show more</button>}{b.lines.length >= 1500 && max >= 1500 && <p className="soft">These are the newest 1,500 lines of {name}. The totals count all of them.</p>}
    {gone && <Ask title={`Cross out ${money(gone.amount)}?`} onClose={() => setGone(null)}><p>{[what(gone), about(gone), day(gone.day)].filter(Boolean).join(', ')}. It stays in the list with a line through it, but it does not count any more.{gone.src === 'sale' && ' If it took pieces off the shelf, or filament, they go back.'}{gone.kind === 'filament' && ' The filament comes off your shelf again.'}</p><div className="pair"><button type="button" className="btn line press" onClick={() => setGone(null)}>Keep it</button><button type="button" className="btn danger press" disabled={busy} onClick={async () => { const l = gone; await run(() => crossOut(l.src as 'sale', l.id!), 'Crossed out.'); setGone(null) }}>Cross it out</button></div></Ask>}
  </section>)
}

function MyCosts({ b }: { b: Books }) {
  const c = b.costs, h = b.hint, [v, setV] = useState({ gram: String(c.gram), hour: String(c.hour), pack: String(c.pack), fee: String(c.fee) }), { busy, err, done, run, setErr } = useRun(), set = (x: Partial<typeof v>) => { setV({ ...v, ...x }); setErr('') }
  const hint = (n: number | null, k: 'hour' | 'pack', say: string) => n !== null && Math.abs(n - +v[k]) >= .5 && <small>{say} {rupees(n)}. <button type="button" className="link" onClick={() => set({ [k]: String(n) })}>Use it</button></small>
  return (
    <form className="form narrow" noValidate onSubmit={e => { e.preventDefault(); const n = { gram: toMoney(v.gram), hour: toMoney(v.hour), pack: toMoney(v.pack), fee: toMoney(v.fee) }; if (Object.values(n).some(isNaN)) return setErr('Fill in all four. Use numbers like 6 or 1.25.'); run(() => saveCosts(n), 'Saved. New orders use these costs. Old ones keep theirs.') }}>
      {!c.sure && <p className="note">These are starting guesses, not your real costs. Change what is wrong and press Save.</p>}
      <label>Filament, ₹ for a gram<input inputMode="decimal" value={v.gram} onChange={e => set({ gram: e.target.value })} /><small>Only until you add a spool with its price. PLA costs you {rupees(h.gram)} a gram now.</small></label>
      <label>Electricity and wear, ₹ for an hour of printing<input inputMode="decimal" value={v.hour} onChange={e => set({ hour: e.target.value })} />{hint(h.hour, 'hour', 'Your electricity bills and printing hours of the last 90 days say')}</label>
      <label>Box and tape, ₹ for an order<input inputMode="decimal" value={v.pack} onChange={e => set({ pack: e.target.value })} />{hint(h.pack, 'pack', 'What you bought and packed in the last 90 days says')}</label>
      <label>Razorpay fee, %<input inputMode="decimal" value={v.fee} onChange={e => set({ fee: e.target.value })} /><small>GST on the fee included. Used until Razorpay tells the shop the real fee of a payment.</small></label>
      {err && <p className="err" role="alert">{err}</p>}{done && <p className="done" role="status">{done}</p>}<div><button className="btn press" disabled={busy}>Save</button></div>
    </form>
  )
}
