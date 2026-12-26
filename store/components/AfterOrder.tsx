'use client'
import { useEffect, useRef, useState } from 'react'
import { askReturn, cancelOrder, leaveReturn } from '@/app/order/actions'
import { colour } from '@/lib/colours'
import { courierName, own, tracking } from '@/lib/courier'
import { retKinds, type OrderView, type RetKind } from '@/lib/orders'
import { isPhoto } from '@/lib/send-files'
import { inr, rupees } from '@/lib/settings'
import { L } from './L'
import { Picked } from './Picked'
import { AddFile, useFiles } from './Thread'
import { dayOf } from '@/lib/when'
/* What a customer can do with an order after placing it: cancel it, or send something back. Shown only with the order link or in their account. */
type Props = { o: OrderView; secret?: string; onNow: (o: OrderView, why?: string) => void }
const NET = { error: 'We could not reach the shop. Check your internet and try again.', order: undefined }, date = (t: string) => dayOf(t)

export function CancelOrder({ o, secret, onNow }: Props) {
  const [sure, setSure] = useState(false), [busy, setBusy] = useState(false), [err, setErr] = useState(''), back = useRef(false)
  if (!sure) return <button type="button" className="btn line press" autoFocus={back.current} onClick={() => { back.current = true; setErr(''); setSure(true) }}>Cancel order</button>
  return (
    <div className="card surely" role="group" aria-label="Cancel this order">
      <p><b>Cancel {o.no}?</b> {o.paid ? `Your ${inr(o.total)} goes back the way you paid. Banks need 5 to 7 working days for that.` : 'You have paid nothing, so there is nothing to pay back.'}</p>
      {err && <p className="err" role="alert">{err}</p>}
      <div className="acts"><button type="button" className="btn press" aria-busy={busy} onClick={async () => { if (busy) return; setBusy(true); setErr(''); const r = await cancelOrder(o.no, secret).catch(() => NET); setBusy(false); if (r.order) onNow(r.order, r.error); else setErr(r.error ?? '') }}>{busy ? 'Cancelling' : 'Yes, cancel it'}</button><button type="button" className="link" autoFocus onClick={() => setSure(false)}>Keep my order</button></div>
    </div>
  )
}
/* money that went back */
export const MoneyBack = ({ o }: { o: OrderView }) => o.back?.length ? <ul className="backlist num">{o.back.map((b, i) => <li key={i}><b>{rupees(b.amount)}</b> {b.hand ? `paid back to your UPI or bank on ${date(b.at)}.` : b.done ? `sent back on ${date(b.at)}. Banks need 5 to 7 working days.` : 'on the way back to you.'}</li>)}</ul> : null

export function Returns({ o, secret, onNow }: Props) {
  const [open, setOpen] = useState(false), [busy, setBusy] = useState(false), [err, setErr] = useState(''), r = o.ret, box = useRef<HTMLDivElement>(null), shut = useRef(false), was = useRef(r?.status), find = tracking(r?.courier, r?.tracking)
  useEffect(() => { if (was.current !== r?.status) box.current?.focus({ preventScroll: true }); was.current = r?.status }, [r?.status]) // the form they sent is gone, so the keyboard goes on from the answer
  if (!r && !o.mayReturn) return null
  const items = r?.items.map(x => { const l = o.lines.find(y => y.n === x.n); return l ? `${x.qty} × ${l.name}` : '' }).filter(Boolean).join(', '), out = r && (r.status === 'asked' || (r.status === 'yes' && r.how === 'refund'))
  const say = !r ? '' : r.status === 'asked' ? 'We have it, and answer by email within 2 days.' : r.status === 'no' ? 'We cannot take it back.' : r.status === 'withdrawn' ? 'This return is closed, and you keep the piece.' : r.status === 'yes' ? (r.how === 'new' ? 'Yes. Send it back, and we send you a new one when it is here.' : 'Yes. Send it back, and you get your money when it is here.')
    : r.status === 'done' ? (r.how === 'new' ? r.courier === own ? 'We bring you the new one ourselves.' : `The new one is on its way with ${courierName(r.courier ?? 'Other courier')}${r.tracking ? `, number ${r.tracking}` : ''}.` : 'Done. Your money is on its way back.') : r.how === 'new' ? 'We are making you a new one. You pay nothing for it.' : (r.came ? 'It is back with us. We send your money next.' : 'You do not have to send anything back. We send your money next.') + (o.cash ? ' If you did not give us a UPI ID, write to us with it.' : '')
  return (
    <div className="returns" ref={box} tabIndex={-1}>
      <h2 className="big">{r && !open ? 'Your return' : 'Something wrong?'}</h2>
      {r && !open && <div className="card"><p><b>{retKinds[r.kind]}</b>: {items}</p><p role="status">{say}</p>{r.reply && <p className="reply"><b>We wrote</b>{r.reply}</p>}
        {r.status === 'yes' && <p className="soft">Our address is on the <L className="link" href="/help#contact">help page</L>. Write {o.no} on the parcel. {r.kind === 'mind' ? 'You pay for sending it back.' : 'We pay for sending it back, so write to us before you book a courier.'}</p>}
        {r.status === 'done' && find && <a className="btn press" href={find.url} target="_blank" rel="noreferrer">Track the new one</a>}
        {err && <p className="err" role="alert">{err}</p>}
        {out && <button type="button" className="link" aria-busy={busy} onClick={async () => { if (busy) return; setBusy(true); setErr(''); const x = await leaveReturn(o.no, secret).catch(() => NET); setBusy(false); if (x.error) setErr(x.error); if (x.order) onNow(x.order) }}>{busy ? 'One moment' : 'I keep it after all'}</button>}</div>}
      {o.mayReturn && (open ? <Ask o={o} secret={secret} onNow={n => { setOpen(false); onNow(n) }} onBack={() => { shut.current = true; setOpen(false) }} /> : <div><button type="button" className="btn line press" autoFocus={shut.current} onClick={() => setOpen(true)}>{r ? 'Return something else' : 'Return or replace an item'}</button></div>)}
    </div>
  )
}
function Ask({ o, secret, onNow, onBack }: Props & { onBack: () => void }) {
  const lines = o.lines.filter(l => l.left !== 0).map(l => ({ ...l, qty: l.left ?? l.qty })), one = lines.length === 1, [kind, setKind] = useState<RetKind | ''>(''), [n, setN] = useState<Record<number, number>>(one ? { [lines[0].n!]: lines[0].qty } : {}), [say, setSay] = useState(''), [upi, setUpi] = useState(''), f = useFiles(), [busy, setBusy] = useState(''), lock = useRef(false), first = useRef<HTMLInputElement>(null)
  useEffect(() => { first.current?.focus({ preventScroll: true }) }, [])
  const kinds = (Object.keys(retKinds) as RetKind[]).filter(k => k !== 'mind' || !o.asked), pics = (l: File[]) => { const ok = l.filter(isPhoto); if (ok.length) f.add(ok); if (ok.length < l.length) f.setSay('Photos only here: JPG, PNG or WebP.') }
  async function send(e: React.FormEvent) {
    e.preventDefault(); if (lock.current) return; f.setSay('')
    const items = Object.entries(n).filter(([, q]) => q > 0).map(([k, qty]) => ({ n: Number(k), qty }))
    if (!kind) return f.setSay('Tell us what happened.'); if (!items.length) return f.setSay('Choose what you want to return.'); if (kind !== 'mind' && !f.list.length) return f.setSay('Add a photo, so we can see what is wrong.')
    lock.current = true; setBusy('Sending')
    try { const { ids, key } = await f.send(p => setBusy(`Sending, ${p}%`)), r = await askReturn(o.no, secret, { kind, items, say, upi, files: ids, key }); if (r.files) f.again(); if (r.error) f.setSay(r.error); else { f.clear(); if (r.order) onNow(r.order) } } catch (x) { f.setSay(f.why(x)) }
    lock.current = false; setBusy('')
  }
  return (
    <form className="form card" noValidate onSubmit={send}>
      <fieldset className="stackform"><legend>What happened?</legend>{kinds.map((k, i) => <label key={k} className="pay"><input ref={i ? undefined : first} type="radio" name="kind" checked={kind === k} onChange={() => { setKind(k); f.setSay('') }} /><b>{retKinds[k]}</b></label>)}</fieldset>
      {(!one || lines[0].qty > 1) && <fieldset className="stackform"><legend>Which pieces?</legend>{lines.map(l => { const on = !!n[l.n!]; return <div key={l.n} className="piece"><label className="tick"><input type="checkbox" checked={on} onChange={e => setN({ ...n, [l.n!]: e.target.checked ? l.qty : 0 })} /><span>{l.name}, {colour(l.colour).name}, {l.sizeName.toLowerCase()}</span></label>{l.qty > 1 && on && <select aria-label={`How many ${l.name}`} value={n[l.n!]} onChange={e => setN({ ...n, [l.n!]: Number(e.target.value) })}>{Array.from({ length: l.qty }, (_, i) => <option key={i} value={i + 1}>{i + 1} of {l.qty}</option>)}</select>}</div> })}</fieldset>}
      <label>{kind === 'mind' ? 'Anything we should know?' : 'What is wrong with it?'}<textarea value={say} readOnly={!!busy} maxLength={1000} placeholder={kind === 'mind' ? 'It has to be unused.' : 'One leaf broke off on the way.'} onChange={e => setSay(e.target.value)} /></label>
      {o.cash && <label>Your UPI ID, if you want the money back<input value={upi} readOnly={!!busy} maxLength={96} placeholder="name@bank" autoCapitalize="none" autoComplete="off" spellCheck={false} onChange={e => { setUpi(e.target.value); f.setSay('') }} /><small>You paid in cash, so we need to know where to send it. We delete it after we paid you.</small></label>}
      {f.list.length > 0 && <div inert={!!busy}><Picked list={f.list} onDrop={f.drop} /></div>}
      {f.say && <p className="err" role="alert">{f.say}</p>}
      <p role="status" className="vh">{busy ? 'Sending' : ''}</p>
      <div className="acts"><button className="btn press" aria-busy={!!busy}>{busy || 'Send'}</button><div style={{ display: 'contents' }} inert={!!busy}><AddFile photos onFiles={pics}>{kind === 'mind' ? 'Add a photo, if you like' : 'Add a photo'}</AddFile><button type="button" className="link" onClick={onBack}>Not now</button></div></div>
    </form>
  )
}
