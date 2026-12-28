'use client'
import { useState } from 'react'
import { groups, supplies, type Books, type Grp } from '@/lib/books'
import { colours } from '@/lib/colours'
import { dayNow } from '@/lib/contact'
import { material, materials, type MatId } from '@/lib/materials'
import { readyQty, type Product } from '@/lib/products'
import { inr, rupees } from '@/lib/settings'
import { newKey, toMoney, useRun } from '@/lib/use-run'
import { sellOffline, spend, type Offline } from './actions'

const digits = (v: string, n: number) => v.replace(/\D/g, '').slice(0, n)
/* the last day of the month on screen, or today */
const dayIn = (b: Books) => { const now = dayNow(), m = b.month.slice(0, 7); return now.startsWith(m) ? now : new Date(Date.UTC(+m.slice(0, 4), +m.slice(5), 0)).toISOString().slice(0, 10) }
export function Add({ b, list }: { b: Books; list: Product[] }) {
  const [kind, setKind] = useState<'spend' | 'sale'>('spend')
  return <div className="narrow stack" style={{ gap: 24 }}><div className="opts" role="group" aria-label="What do you want to add?">{([['spend', 'An expense', 'Filament, ads, a repair'], ['sale', 'An offline sale', 'At a market, or to a friend']] as const).map(([k, n, s]) => <button key={k} type="button" className="opt press" aria-pressed={k === kind} onClick={() => setKind(k)}>{n}<small>{s}</small></button>)}</div>{kind === 'spend' ? <Expense b={b} /> : <Sale b={b} list={list} />}</div>
}
function Expense({ b }: { b: Books }) {
  const [grp, setGrp] = useState<Grp>('filament'), [v, setV] = useState({ amount: '', day: dayIn(b), say: '', mat: 'pla', colour: 'koyla', grams: '1000' }), [key, setKey] = useState(newKey), { busy, err, done, run, setErr, setDone } = useRun(), set = (x: Partial<typeof v>) => { setV({ ...v, ...x }); setErr(''); setDone('') }
  const fil = grp === 'filament', cost = toMoney(v.amount), hint = groups.find(g => g[0] === grp)![2], later = supplies.some(s => s[0] === grp)
  async function add(e: React.FormEvent) {
    e.preventDefault(); if (!(cost > 0)) return setErr('Add the amount.'); if (fil && !+v.grams) return setErr('How many grams did you buy?')
    if (await run(() => spend({ key, day: v.day, grp, amount: cost, say: v.say, ...(fil && { mat: v.mat, colour: v.colour, grams: +v.grams }) }), `${rupees(cost)} is written down.${fil ? ' The filament is on your shelf.' : ''}`)) { setKey(newKey()); setV({ ...v, amount: '', say: '' }) }
  }
  return (
    <form className="form" onSubmit={add} noValidate>
      <label>What did you pay for?<select value={grp} onChange={e => { setGrp(e.target.value as Grp); setErr(''); setDone('') }}>{groups.map(([k, n]) => <option key={k} value={k}>{n}</option>)}</select>{hint && <small>{hint}</small>}</label>
      {fil && <div className="row three"><label>Material<select value={v.mat} onChange={e => set({ mat: e.target.value })}>{materials.map(m => <option key={m.id} value={m.id}>{m.name}</option>)}</select></label><label>Colour<select value={v.colour} onChange={e => set({ colour: e.target.value })}>{colours.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}</select></label><label>Grams<input inputMode="numeric" value={v.grams} onChange={e => set({ grams: digits(e.target.value, 7) })} /></label></div>}
      <div className="row"><label>Amount, ₹<input name="amount" inputMode="decimal" value={v.amount} onChange={e => set({ amount: e.target.value })} />{fil && cost > 0 && +v.grams > 0 && <small>{rupees(cost / +v.grams)} a gram. New orders in this colour count with it.</small>}</label><label>Date<input name="day" type="date" value={v.day} max={dayNow()} onChange={e => set({ day: e.target.value })} /></label></div>
      <label>Note<input name="say" value={v.say} maxLength={120} placeholder={fil ? 'Shop or brand' : later ? 'Bill for November' : 'What it was for'} onChange={e => set({ say: e.target.value })} /></label>
      {err && <p className="err" role="alert">{err}</p>}{done && <p className="done" role="status">{done}</p>}<div><button className="btn press" disabled={busy}>Add this expense</button></div>
    </form>
  )
}
function Sale({ b, list }: { b: Books; list: Product[] }) {
  const [slug, setSlug] = useState(list[0]?.slug ?? ''), p = list.find(x => x.slug === slug), [w, setW] = useState({ colour: p?.colour ?? '', size: 0, mat: (p?.mats[0].id ?? 'pla') as MatId }), [v, setV] = useState({ qty: '1', total: '', day: dayIn(b), say: '', title: '', cost: '' }), [how, setHow] = useState<Offline['how']>('cash'), [off, setOff] = useState(false), [key, setKey] = useState(newKey)
  const { busy, err, done, run, setErr, setDone } = useRun(), clear = () => { setErr(''); setDone('') }, set = (x: Partial<typeof v>) => { setV({ ...v, ...x }); clear() }, pick = (x: Partial<typeof w>) => { setW({ ...w, ...x }); clear() }, qty = +v.qty || 0, there = p ? readyQty(p, w) : 0, shelf = there >= qty && qty > 0 && !off, each = p ? p.price + (p.sizes[w.size]?.add ?? 0) + (p.mats.find(m => m.id === w.mat)?.add ?? 0) : 0
  async function add(e: React.FormEvent) {
    e.preventDefault(); const total = toMoney(v.total), cost = toMoney(v.cost); if (!p && !v.title.trim()) return setErr('Say what you sold.'); if (!qty) return setErr('How many did you sell?'); if (isNaN(total)) return setErr('How much did you get for it?'); if (!p && isNaN(cost)) return setErr('What did one piece cost you to make? 0 is fine.')
    const base = { key, day: v.day, qty, total, how, say: v.say }; if (await run(() => sellOffline(p ? { ...base, slug: p.slug, ...w, shelf } : { ...base, title: v.title, cost }), `${rupees(total)} is written down.${p ? shelf ? ` ${qty} less on the shelf.` : ' Its filament is taken off.' : ''}`)) { setKey(newKey()); setV({ ...v, qty: '1', total: '', say: '', title: '', cost: '' }) }
  }
  return (
    <form className="form" onSubmit={add} noValidate>
      <label>What did you sell?<select value={slug} onChange={e => { const x = list.find(q => q.slug === e.target.value); setSlug(e.target.value); if (x) setW({ colour: x.colour, size: 0, mat: x.mats[0].id }); clear() }}>{list.map(x => <option key={x.slug} value={x.slug}>{x.name}, {x.what.toLowerCase()}</option>)}<option value="">Something else</option></select></label>
      {p ? <div className="row three"><label>Colour<select value={w.colour} onChange={e => pick({ colour: e.target.value })}>{colours.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}</select></label><label>Size<select value={w.size} onChange={e => pick({ size: +e.target.value })}>{p.sizes.map((s, i) => <option key={i} value={i}>{s.name}</option>)}</select></label><label>Material<select value={w.mat} onChange={e => pick({ mat: e.target.value as MatId })}>{p.mats.map(m => <option key={m.id} value={m.id}>{material(m.id).name}</option>)}</select></label></div>
        : <div className="row"><label>Name<input name="title" value={v.title} maxLength={60} placeholder="Name plates" onChange={e => set({ title: e.target.value })} /></label><label>Making cost for one, ₹<input name="cost" inputMode="decimal" value={v.cost} onChange={e => set({ cost: e.target.value })} /></label></div>}
      <div className="row"><label>How many?<input name="qty" inputMode="numeric" value={v.qty} onChange={e => set({ qty: digits(e.target.value, 4) })} /></label><label>You got, all together, ₹<input name="total" inputMode="decimal" value={v.total} placeholder={p && qty ? `${inr(each * qty)} at the shop price` : ''} onChange={e => set({ total: e.target.value })} /></label></div>
      {p && (there > 0 ? <label className="tick"><input type="checkbox" checked={shelf} disabled={there < qty} onChange={e => { setOff(!e.target.checked); clear() }} /><span>Take {qty === 1 ? 'it' : 'them'} from the shelf<small style={{ display: 'block' }}>{there < qty ? `Only ${there} there, so we count ${qty === 1 ? 'it' : 'them'} as printed for this sale.` : `${there} there now.`}</small></span></label> : <p className="soft">None of these are on the shelf, so the filament for {qty === 1 ? 'it' : 'them'} is taken off.</p>)}
      <fieldset className="opts"><legend>How were you paid?</legend>{([['cash', 'Cash'], ['upi', 'UPI'], ['bank', 'Bank transfer']] as const).map(([k, n]) => <button key={k} type="button" className="opt press" aria-pressed={how === k} onClick={() => setHow(k)}>{n}</button>)}</fieldset>
      <div className="row"><label>Date<input name="day" type="date" value={v.day} max={dayNow()} onChange={e => set({ day: e.target.value })} /></label><label>Note<input name="say" value={v.say} maxLength={120} placeholder="Where, or to whom" onChange={e => set({ say: e.target.value })} /></label></div>
      {err && <p className="err" role="alert">{err}</p>}{done && <p className="done" role="status">{done}</p>}<div><button className="btn press" disabled={busy}>Add this sale</button></div>
    </form>
  )
}
