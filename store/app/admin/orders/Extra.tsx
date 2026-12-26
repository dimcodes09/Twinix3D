'use client'
import { useEffect, useRef, useState } from 'react'
import { Status } from '@/components/Admin'
import { couriers, own, tracking, type Price } from '@/lib/courier'
import { retKinds } from '@/lib/orders'
import { inr2, rupees } from '@/lib/settings'
import { askPrices, bookParcel, dropParcel, giveBack, judgeReturn, newLabel, whereIsIt } from './actions'
import type { Real } from './Orders'
import { dayOf, timeOf } from '@/lib/when'
/* The parts of an order that are not there from the start: parcels, money back, returns. */
export type Run = (no: string, f: () => Promise<string | undefined>, say: string) => Promise<boolean>
type P = { o: Real; busy: boolean; run: Run }
export type Parcel = { id: string; return_id: string | null; ref: string; grams: number; long: number; wide: number; high: number; courier: string; rate: number; awb: string | null; label: string | null; pickup: string; status: 'open' | 'booked' | 'moving' | 'done' | 'back' | 'lost' | 'off'; say: string; place: string; at: string | null; problem: string; created_at: string }
export type RetRow = { id: string; kind: 'broken' | 'wrong' | 'mind'; items: { n: number; qty: number }[]; say: string; status: 'asked' | 'yes' | 'here' | 'done' | 'no' | 'withdrawn'; how: 'refund' | 'new' | null; back: boolean | null; reply: string; courier: string | null; tracking: string | null; came_at: string | null; created_at: string; updated_at: string; return_upi: { upi: string } | null; quote_files: { id: string; name: string; kind: string; size: number; gone_at: string | null }[] }
const when = (t: string) => timeOf(t, true)
const money = (paise: number) => rupees(paise / 100), digits = (v: string, n: number) => v.replace(/\D/g, '').slice(0, n)
export const waits = (r: RetRow) => ['asked', 'yes', 'here'].includes(r.status)
export const given = (o: Real) => o.refunds.filter(r => r.status !== 'failed').reduce((s, r) => s + r.amount, 0)
/* what reached us, in paise. Only an owner can read the payments */
export const got = (o: Real) => o.payments.reduce((s, p) => s + p.amount, 0) + (o.cash_at ? o.total * 100 : 0)

/* ---------- courier by hand ---------- */
export function Ship({ courier: c0, number: n0, last, busy, save, label }: { courier: string | null; number: string | null; last: string; busy: boolean; save: (by: { courier: string; number: string }) => void; label: string }) {
  const known = couriers.some(c => c.name === c0), [courier, setCourier] = useState(known ? c0! : couriers.some(c => c.name === last) ? last : couriers[0].name), [number, setNumber] = useState(n0 ?? '')
  return (
    <form className="form" style={{ gap: 12 }} noValidate onSubmit={e => { e.preventDefault(); save({ courier, number }) }}>
      <label>Courier<select value={courier} onChange={e => setCourier(e.target.value)}>{couriers.map(c => <option key={c.name}>{c.name}</option>)}</select></label>
      {courier !== own && <label>Tracking number<input value={number} maxLength={50} autoCapitalize="characters" autoComplete="off" spellCheck={false} onChange={e => setNumber(e.target.value)} /></label>}
      <button className="btn press" disabled={busy}>{label}</button>
    </form>
  )
}
/* ---------- Shiprocket: weigh, choose, book, print the label ---------- */
export function Book({ o, busy, run, ret = null }: P & { ret?: string | null }) {
  const mine = o.parcels.filter(c => c.return_id === ret).sort((a, b) => b.created_at.localeCompare(a.created_at)), c = mine.find(x => x.status === 'open' || x.status === 'booked' || x.status === 'moving')
  const s = (v?: number) => v ? String(v) : '', [b, setB] = useState({ kg: c ? String(c.grams / 1000) : '', long: s(c?.long), wide: s(c?.wide), high: s(c?.high) }), [list, setList] = useState<Price[]>(), [pick, setPick] = useState(0), [err, setErr] = useState(''), [look, setLook] = useState(false), [sure, setSure] = useState('')
  const box = () => ({ grams: Math.round(Number(b.kg.replace(',', '.')) * 1000), long: Number(b.long), wide: Number(b.wide), high: Number(b.high) }), set = (k: keyof typeof b, v: string) => { setB({ ...b, [k]: v }); setList(undefined); setErr('') }, p = list?.find(x => x.id === pick)
  if (c?.awb) { const find = tracking(c.courier + ' via Shiprocket', c.awb); return (
    <div className="stack parcelbox"><p><b>{c.courier}</b>, {inr2(c.rate)}<br /><span className="num">{c.awb}</span>{c.pickup && c.status === 'booked' && <><br /><span className="soft">Pickup {isNaN(+new Date(c.pickup.slice(0, 10))) ? c.pickup.slice(0, 40) : dayOf(c.pickup.slice(0, 10))}</span></>}{c.at && <><br /><span className="soft">{c.say}{c.place && `, ${c.place}`}, {when(c.at)}</span></>}</p>
      {c.problem && <p className="note">{c.problem}</p>}
      <div className="acts">{c.label ? <a className="btn press" href={c.label} target="_blank" rel="noreferrer">Open the label</a> : <button type="button" className="btn press" disabled={busy} onClick={() => run(o.no, () => newLabel(c.id), 'has its label')}>Get the label</button>}
        {find && <a className="link" href={find.url} target="_blank" rel="noreferrer">Track it</a>}<button type="button" className="link" disabled={busy} onClick={() => run(o.no, () => whereIsIt(c.awb!), 'is up to date')}>Check now</button>
        {c.status === 'booked' && <button type="button" className="link" disabled={busy} onClick={() => sure === c.id ? run(o.no, () => dropParcel(c.id), 'has no parcel any more. Shiprocket gives the money back to your wallet') : setSure(c.id)}>{sure === c.id ? 'Sure? Cancel the parcel' : 'Cancel the parcel'}</button>}{sure === c.id && <button type="button" className="link" onClick={() => setSure('')}>Keep it</button>}</div></div>) }
  return (
    <form className="form" style={{ gap: 12 }} noValidate onSubmit={async e => {
      e.preventDefault(); if (busy || look) return
      if (p) { const ok = await run(o.no, () => bookParcel(o.no, ret, box(), p.id, p.rate), `is booked with ${p.name}`); if (!ok) setList(undefined); return }
      setLook(true); setErr(''); const r = await askPrices(o.no, ret, box()).catch(() => ({ error: 'We could not reach the shop. Check your internet and try again.', list: undefined })); setLook(false); if (r.error) return setErr(r.error); setList(r.list); setPick(r.list?.[0]?.id ?? 0)
    }}>
      {c?.problem && !err && <p className="note">{c.problem}</p>}
      <div className="boxrow"><label>Weight, kg<input inputMode="decimal" value={b.kg} placeholder="0.5" onChange={e => set('kg', e.target.value.replace(/[^\d.,]/g, '').slice(0, 6))} /></label>{([['long', 'Length, cm'], ['wide', 'Width, cm'], ['high', 'Height, cm']] as const).map(([k, n]) => <label key={k}>{n}<input inputMode="numeric" value={b[k]} onChange={e => set(k, digits(e.target.value, 3))} /></label>)}</div>
      {err && <p className="err" role="alert">{err}</p>}
      {list && (list.length ? <fieldset className="rates"><legend>Choose a courier</legend>{list.map(x => <label key={x.id}><input type="radio" name={'c' + o.no} checked={x.id === pick} onChange={() => setPick(x.id)} /><span>{x.name}{x.days && <small>{x.days === '1' ? '1 day' : `${x.days} days`}</small>}</span><b className="num">{inr2(x.rate)}</b></label>)}</fieldset> : <p className="note">No courier takes this parcel to {o.pin}. Send it another way below.</p>)}
      <button className="btn press" disabled={busy} aria-busy={look}>{look ? 'Asking the couriers' : p ? `Book for ${inr2(p.rate)}` : 'See courier prices'}</button>
    </form>
  )
}
/* ---------- money back ---------- */
/* start: what we suggest, in rupees */
export function GiveBack({ o, busy, run, ret, start }: P & { ret?: RetRow; start?: number }) {
  const seen = given(o), left = got(o) - seen, rooms = o.payments.map(p => ({ ...p, room: Math.min(left, p.amount - o.refunds.filter(r => r.payment_id === p.id && r.status !== 'failed').reduce((s, r) => s + r.amount, 0)) })).filter(p => p.room > 0)
  const [hand, setHand] = useState(!rooms.length), [pay, setPay] = useState(rooms.at(-1)?.id ?? ''), p = rooms.find(x => x.id === pay) ?? rooms[0], most = hand ? left : p?.room ?? 0, [sum, setSum] = useState(String(Math.min(start ?? Infinity, most / 100))), [proof, setProof] = useState(''), [sure, setSure] = useState(false), n = Number(sum)
  if (left <= 0) return <p className="soft">Everything has gone back already.</p>
  return (
    <form className="form" style={{ gap: 12 }} noValidate onSubmit={e => { e.preventDefault(); if (!sure) return setSure(true); run(o.no, () => giveBack(o.no, hand ? null : p.id, n, seen, ret?.id ?? null, proof), hand ? 'has its refund written down' : `gets ${rupees(n)} back`).then(() => setSure(false)) }}>
      {!hand && rooms.length > 1 && <label>From which payment<select value={p.id} onChange={e => { setPay(e.target.value); setSure(false) }}>{rooms.map(x => <option key={x.id} value={x.id}>{money(x.amount)}, {when(x.created_at)}</option>)}</select></label>}
      <label>Give back, in rupees<input inputMode="decimal" value={sum} onChange={e => { setSum(e.target.value.replace(/[^\d.]/g, '').slice(0, 9)); setSure(false) }} /><small>Up to {money(most)}</small></label>
      {hand && <>{ret?.return_upi && <p>Pay it to <b style={{ overflowWrap: 'anywhere', userSelect: 'all' }}>{ret.return_upi.upi}</b> with your UPI app first.</p>}<label>UPI or bank reference<input value={proof} maxLength={60} autoComplete="off" onChange={e => { setProof(e.target.value); setSure(false) }} /><small>{o.cash_at ? 'They paid in cash, so you send the money yourself. Then write the reference here.' : 'Send the money yourself, then write the reference here.'}</small></label></>}
      <button className={'btn press' + (sure ? ' danger' : '')} disabled={busy || !(n > 0)}>{sure ? hand ? `Sure? ${inr2(n)} is paid` : `Sure? Send ${inr2(n)} back` : hand ? 'Write it down' : 'Give money back'}</button>
      {rooms.length > 0 && <button type="button" className="link" onClick={() => { setHand(!hand); setSure(false) }}>{hand ? 'Send it back through Razorpay instead' : 'I pay it back myself'}</button>}
    </form>
  )
}
export function Refunds({ o, busy, run, owner }: P & { owner: boolean }) {
  const [open, setOpen] = useState(false), l = [...o.refunds].sort((a, b) => a.created_at.localeCompare(b.created_at)), left = got(o) - given(o)
  if (!l.length && !(owner && left > 0)) return null
  return (
    <details open={l.length > 0 || undefined}><summary>Money back {l.length > 0 && <span className="soft num">{money(given(o))}</span>}</summary>
      {l.length > 0 && <ul className="log">{l.map(r => <li key={r.id}><span>{money(r.amount)}<small className={r.status === 'failed' ? 'err' : 'soft'}>{r.payment_id ? 'Through Razorpay' : `By hand, ${r.proof}`}</small></span><span className="soft">{r.status === 'done' ? when(r.created_at) : r.status === 'failed' ? 'Did not work' : r.status === 'pending' ? 'With the bank' : 'Going out'}</span></li>)}</ul>}
      {owner && left > 0 && (open ? <GiveBack key={given(o)} o={o} busy={busy} run={run} /> : <button type="button" className="link" onClick={() => setOpen(true)}>{l.length ? 'Give more back' : 'Give money back'}</button>)}
    </details>
  )
}
/* ---------- returns ---------- */
const state = (r: RetRow) => ({ asked: 'Return to answer', yes: 'Coming back', here: r.how === 'new' ? 'New piece to send' : 'Money to give back', done: r.how === 'new' ? 'New piece sent' : 'Refunded', no: 'We said no', withdrawn: 'Closed, they keep it' })[r.status]
/* what these pieces cost after discounts. Everything broken or wrong: with the delivery */
function worth(o: Real, r: RetRow) {
  const sum = r.items.reduce((s, x) => s + (o.order_items.find(i => i.n === x.n)?.price ?? 0) * x.qty, 0), all = r.items.length === o.order_items.length && r.items.every(x => o.order_items.find(i => i.n === x.n)?.qty === x.qty)
  return all && r.kind !== 'mind' ? o.total : Math.floor(sum * (o.total - o.shipping) / o.items)
}
export function Return({ o, r, busy, run, owner, ship, last }: P & { r: RetRow; owner: boolean; ship: string; last: string }) {
  const [how, setHow] = useState<'refund' | 'new'>(r.kind === 'mind' ? 'refund' : 'new'), [back, setBack] = useState(r.kind === 'mind'), [reply, setReply] = useState(''), [no, setNo] = useState(false), [shelf, setShelf] = useState(r.kind === 'mind' && !o.asked), [err, setErr] = useState(''), [shut, setShut] = useState(false), box = useRef<HTMLDivElement>(null), at = r.updated_at
  useEffect(() => { if (location.hash === '#returns' && waits(r)) box.current?.scrollIntoView({ block: 'nearest' }) }, [r])
  const go = (what: 'yes' | 'no' | 'here' | 'sent' | 'money' | 'close', a: Parameters<typeof judgeReturn>[3], say: string) => run(o.no, () => judgeReturn(r.id, at, what, a), say), jobs = o.order_items.flatMap(i => i.print_jobs.filter(j => j.return_id === r.id && j.status !== 'gone')), todo = jobs.filter(j => j.status !== 'done').length, parcel = o.parcels.some(c => c.return_id === r.id && (c.status === 'booked' || c.status === 'moving'))
  return (
    <div className="retbox" ref={box}><p><Status s={state(r)} /> <span className="soft">{when(r.created_at)}</span></p>
      <p><b>{retKinds[r.kind]}</b>: {r.items.map(x => `${x.qty} × ${o.order_items.find(i => i.n === x.n)?.name ?? 'an item'}`).join(', ')}</p>{r.say && <p className="said">{r.say}</p>}
      {owner && r.quote_files.length > 0 && <div className="files">{r.quote_files.map(f => f.gone_at ? <span key={f.id} className="soft">Photo deleted after its time</span> : <a key={f.id} href={`/admin/requests/files?id=${f.id}`} target="_blank" rel="noreferrer" aria-label={`Open ${f.name}`}><img src={`/admin/requests/files?id=${f.id}`} alt={f.name} /></a>)}</div>}
      {r.reply && <p className="soft">You wrote: {r.reply}</p>}
      {r.status === 'asked' && (!owner ? <p className="soft">An owner answers this.</p> : <form className="form" style={{ gap: 12 }} noValidate onSubmit={e => { e.preventDefault(); if (no) { if (reply.trim().length < 5) return setErr('Tell the customer why.'); go('no', { reply }, 'has your answer') } else go('yes', { how, back, reply }, 'has your answer') }}>
        {!no && <><fieldset className="rates"><legend>What do they get?</legend><label><input type="radio" name={'h' + r.id} checked={how === 'new'} onChange={() => setHow('new')} /><span>A new piece<small>Goes to the print queue, or comes from the shelf</small></span></label><label><input type="radio" name={'h' + r.id} checked={how === 'refund'} onChange={() => setHow('refund')} /><span>Money back<small>You choose how much in the next step</small></span></label></fieldset>
          <label className="tick"><input type="checkbox" checked={back} onChange={e => setBack(e.target.checked)} /><span>They have to send the old one back first</span></label></>}
        <label>{no ? 'Why not?' : 'A word to the customer, if you like'}<textarea value={reply} maxLength={600} onChange={e => { setReply(e.target.value); setErr('') }} /></label>{err && <p className="err" role="alert">{err}</p>}
        <div className="acts"><button className={'btn press' + (no ? ' danger' : '')} disabled={busy}>{no ? 'Say no' : 'Say yes'}</button><button type="button" className="link" onClick={() => { setNo(!no); setErr('') }}>{no ? 'Back' : 'We do not take it back'}</button></div></form>)}
      {r.status === 'yes' && <><p>{r.how === 'new' ? 'We wait for the old one, then send a new one.' : 'We wait for it, then give the money back.'}</p><label className="tick"><input type="checkbox" checked={shelf} disabled={!!o.asked} onChange={e => setShelf(e.target.checked)} /><span>{o.asked ? 'Made only for them, so it does not go into stock' : 'It is good, put it back in stock'}</span></label><div><button type="button" className="btn press" disabled={busy} onClick={() => go('here', { shelf }, 'has its return here')}>It is here</button></div></>}
      {r.status === 'here' && r.how === 'refund' && (owner ? <GiveBack key={given(o)} o={o} busy={busy} run={run} ret={r} start={worth(o, r)} /> : <p className="soft">An owner gives the money back.</p>)}
      {r.status === 'here' && r.how === 'new' && (todo ? <p className="note">The new piece is in the print queue. You can send it when it is printed.</p> : <>{ship && <Book o={o} busy={busy} run={run} ret={r.id} />}{!parcel && <details open={!ship || undefined}><summary>{ship ? 'Send it another way' : 'Send the new one'}</summary><Ship courier={null} number={null} last={last} busy={busy} label="The new one is sent" save={by => go('sent', { courier: by.courier, tracking: by.number }, 'has its new piece on the way')} /></details>}{parcel && <button type="button" className="btn line press" disabled={busy} onClick={() => go('sent', {}, 'has its new piece on the way')}>The courier has it</button>}</>)}
      {owner && r.how === 'new' && (r.status === 'yes' || r.status === 'here') && !parcel && <button type="button" className="link" disabled={busy} onClick={() => go('money', {}, 'gets money instead of a new piece')}>Give the money back instead</button>}
      {owner && (r.status === 'yes' || (r.status === 'here' && r.how === 'refund' && given(o) > 0)) && <div className="acts"><button type="button" className="link" disabled={busy} onClick={() => shut ? go('close', {}, 'has one return less') : setShut(true)}>{shut ? 'Sure? Close this return' : r.status === 'yes' ? 'It never came, close this' : 'The money went back already, close this'}</button>{shut && <button type="button" className="link" onClick={() => setShut(false)}>Keep it open</button>}</div>}
      {r.status === 'done' && r.how === 'new' && <><p className="soft">Sent with {r.courier}{r.tracking && `, ${r.tracking}`}.</p>{o.parcels.some(c => c.return_id === r.id && c.status === 'booked') && <Book o={o} busy={busy} run={run} ret={r.id} />}</>}
    </div>
  )
}
