'use client'
import { useRouter } from 'next/navigation'
import { useEffect, useRef, useState } from 'react'
import { Admin, Status } from '@/components/Admin'
import { L } from '@/components/L'
import { Picked } from '@/components/Picked'
import { Shot } from '@/components/Shot'
import { AddFile, FileName, Thread, useFiles, Write } from '@/components/Thread'
import { Viewer, type ViewerApi } from '@/components/Viewer'
import type { Rates } from '@/lib/books'
import { colour, colours, families } from '@/lib/colours'
import { costOf } from '@/lib/draft'
import { rqMailNames, type RqKind } from '@/lib/mail'
import { material, materials, type MatId } from '@/lib/materials'
import { lookOf } from '@/lib/orders'
import { product, themeOf, vars } from '@/lib/products'
import { lastDay, pieces, type RqFile, type RqStatus, type RqView } from '@/lib/requests'
import { inr, settings } from '@/lib/settings'
import { priceOf } from '@/lib/store'
import { health } from '../photos/Photos'
import { mailAgain, sendPrice, work } from './actions'
import { day, timeOf } from '@/lib/when'

export type Asked = RqView & { costs: Record<string, number>; orderNo: string | null; paying: boolean; emails: { id: number; kind: RqKind; status: 'waiting' | 'sent' | 'failed'; sent_at: string | null; problem: string }[]; solid: { id: string; tall: number; tris: number; parts: number; holes: number; gone_at: string | null } | null }
const when = (t: string) => timeOf(t, true)
const state = (r: Asked) => r.turn === 'shop' ? 'To answer' : r.over ? 'Price ran out' : { new: 'Waiting for customer', quoted: 'Waiting for customer', ordered: 'Ordered', declined: 'We said no', withdrawn: 'They said no' }[r.status]
const lost = (r: Asked) => r.emails.some(e => e.status === 'failed')
const tabs: Record<string, [string, (r: Asked) => boolean]> = {
  all: ['All', () => true], answer: ['To answer', r => r.turn === 'shop'], wait: ['Waiting for customer', r => state(r) === 'Waiting for customer'], over: ['Ran out', r => state(r) === 'Price ran out'], ordered: ['Ordered', r => r.status === 'ordered'], closed: ['Closed', r => r.status === 'declined' || r.status === 'withdrawn'],
}
const NET = 'We could not reach the shop. Check your internet and try again.', at = (f: RqFile, save?: boolean) => `/admin/requests/files?id=${f.id}${save ? '&save' : ''}`
const seen = (r: Asked) => Math.max(0, ...r.notesOf.map(m => m.id)) // the last message on this screen
const pic = (r: Asked) => r.files.find(f => f.kind === 'look' && !f.gone) ?? r.files.find(f => f.kind === 'photo' && !f.gone)

export function Requests({ list, rates, start, more, mailOn }: { list: Asked[]; rates: Rates; start: string; more: boolean; mailOn: boolean }) {
  const [tab, setTab] = useState('all'), [q, setQ] = useState(start), [open, setOpen] = useState(''), [max, setMax] = useState(30), router = useRouter()
  useEffect(() => { const f = () => { const h = location.hash.slice(1); setOpen(/^RQ\d+$/.test(h) ? h : ''); if (h in tabs) setTab(h); if (/^RQ/.test(h)) scrollTo({ top: 0, behavior: 'instant' }) }, g = () => { f(); router.refresh() }; f(); addEventListener('hashchange', g); return () => removeEventListener('hashchange', g) }, [router]) // every step in and out of a request shows it as it is now
  const k = q.trim().toLowerCase(), found = list.filter(r => !k || `${r.no} ${r.title} ${r.name} ${r.company} ${r.phone} ${r.email} ${r.orderNo ?? ''}`.toLowerCase().includes(k)), show = found.filter(tabs[tab][1]), r = list.find(x => x.no === open)
  // something may have come in while the owner was in another tab
  useEffect(() => { let last = Date.now(); const f = () => { if (!document.hidden && Date.now() - last > 20_000) { last = Date.now(); router.refresh() } }; document.addEventListener('visibilitychange', f); return () => document.removeEventListener('visibilitychange', f) }, [router])
  if (r) return <One rates={rates} key={r.no} r={r} back={tab === 'all' ? '' : tab} mailOn={mailOn} />
  return (
    <Admin at="requests" title="Requests" note="Your answer goes to the customer by email, with a link to accept and pay." action={<input type="search" aria-label="Search requests" placeholder="Number, name or phone" value={q} onChange={e => { setQ(e.target.value); setMax(30) }} style={{ width: 260 }} />}>
      {!mailOn && <p className="note">Emails are not switched on yet, so they wait. The README says which keys are missing.</p>}
      {open && <p className="note">{open} is not in this list. <L className="link" href={'/admin/requests?q=' + open}>Search older requests</L></p>}
      <div className="chips" style={{ margin: 0, padding: '4px 0' }} role="group" aria-label="Show">{Object.entries(tabs).map(([id, [n, f]]) => <button key={id} type="button" className="chip press" aria-pressed={tab === id} onClick={() => { setTab(id); setMax(30); history.replaceState(history.state, '', id === 'all' ? location.pathname + location.search : '#' + id) }}>{n} <span className="num">{found.filter(f).length}</span></button>)}</div>
      {(more || start) && k !== start.toLowerCase() && <p><L className="link" href={'/admin/requests' + (k ? '?q=' + encodeURIComponent(k) : '')}>{k ? 'Search older requests too' : 'Show all requests'}</L></p>}
      {!show.length ? <p>{k ? 'No request matches your search.' : list.length ? 'Nothing here right now.' : 'No requests yet. New ones show up here, and you get an email.'}</p> : <table className="cards num"><thead><tr><th>What</th><th>From</th><th>Pieces</th><th>Status</th><th className="r">Price</th><th /></tr></thead>
        <tbody>{show.slice(0, max).map(r => { const p = lookOf({ slug: r.slug, name: r.title, what: r.kind, colour: r.colour }), f = pic(r); return <tr key={r.no}><td><span className="cellp" style={vars(themeOf(p, r.colour))}>{f ? <span className="shot seen"><img src={at(f)} alt="" loading="lazy" /></span> : <Shot p={p} colour={r.colour} />}<span style={{ color: 'var(--text)' }}><b>{r.title}</b><small>{r.no}, {when(r.at)}</small></span></span></td><td>{r.name}<small>{r.company || r.phone}</small></td><td style={{ whiteSpace: 'nowrap' }}>{pieces(r.qty)}<small>{r.kind === 'bulk' ? 'Bulk' : 'Custom'}</small></td><td><Status s={state(r)} />{lost(r) && <> <Status s="Email failed" /></>}</td><td className="r">{r.quote ? <><b>{inr(r.quote.total)}</b><small>{r.over ? 'ended' : r.status === 'quoted' ? `until ${lastDay(r.quote.ends)}` : ''}</small></> : r.orderNo ? <small>{r.orderNo}</small> : null}</td><td className="r"><a className="btn line press" href={'#' + r.no} aria-label={`Open ${r.no}`}>Open</a></td></tr> })}</tbody></table>}
      {show.length > max && <div><button type="button" className="btn line press" onClick={() => setMax(max + 30)}>Show more</button></div>}
    </Admin>
  )
}

/* the 3D file in the colour they chose, measured again on this computer: their browser could have said anything */
function Solid({ from, file, hex, name }: { from: string; file: string; hex: string; name: string }) {
  const [say, setSay] = useState('Opening the file')
  async function show(v: ViewerApi) {
    try { const r = await fetch(from); if (!r.ok) throw Error(); const { readModel } = await import('@/lib/three/files.js'), o = await readModel(new File([await r.blob()], file)); v.show(o.shape, { colour: hex }); setSay(`${o.mm.join(' × ')} mm in the file, about ${Math.max(1, Math.round(o.grams))} g of plastic`) } catch { setSay('This file could not be shown. Save it and open it in your slicer.') }
  }
  return <><Viewer label={`${name}. Drag to turn it.`} onReady={show} onFail={() => setSay('This device cannot show 3D. Save the file instead.')} /><p className="solid" role="status">{say}</p></>
}
function One({ r, rates, back, mailOn }: { r: Asked; rates: Rates; back: string; mailOn: boolean }) {
  const [solid, setSolid] = useState(false), [form, setForm] = useState(false), [no, setNo] = useState(false), [why, setWhy] = useState(''), [busy, setBusy] = useState(false), [err, setErr] = useState(''), [done, setDone] = useState(''), router = useRouter(), timer = useRef(0)
  useEffect(() => () => clearTimeout(timer.current), [])
  const soon = (say: string) => { setDone(say); setErr(''); clearTimeout(timer.current); timer.current = window.setTimeout(() => { router.refresh(); timer.current = window.setTimeout(() => setDone(''), 3500) }, 2500) } // by then the email has gone out
  const run = async (f: () => Promise<{ error?: string }>, say: string) => { if (busy) return; setBusy(true); setDone(''); setErr(''); const x = await f().catch(() => ({ error: NET })); setBusy(false); if (x.error) setErr(x.error); else soon(say); return !x.error }
  const c = colour(r.colour), p = lookOf({ slug: r.slug, name: r.title, what: r.kind, colour: r.colour }), t = themeOf(p, r.colour), f = pic(r), model = r.files.find(x => x.kind === 'model' && !x.gone), made = r.solid && !r.solid.gone_at ? { ...r.solid, stl: `/admin/photos/file?id=${r.solid.id}&what=stl&mm=${r.solid.tall}` } : null, sent = r.files.filter(x => x.kind !== 'look'), history = r.notesOf.flatMap(m => m.quote ?? []).reverse(), q = r.quote, ended = r.status === 'ordered', hello = `Hello ${r.name.split(' ')[0]}, this is ${settings.name} about your request ${r.no}.`
  return (
    <Admin at="requests" title={r.title} note={`${r.no}, ${r.kind === 'bulk' ? 'bulk' : 'custom'}, ${when(r.at)}`} action={<a className="btn line press" href={'#' + back}>All requests</a>}>
      {!mailOn && <p className="note">Emails are not switched on yet, so they wait. The README says which keys are missing.</p>}
      <div style={{ position: 'absolute' }}><div role="status">{done && <div className="toast tell">{done}</div>}</div><div role="alert">{err && !no && <div className="toast tell bad">{err} <button type="button" className="link" onClick={() => setErr('')}>Close</button></div>}</div></div>
      <div className="two rq">
        <div className="stack" style={{ gap: 26 }}>
          <div className="show" style={vars(t)}><div className="field" style={{ background: t.bg }} />{solid && (model || made) ? <Solid from={model ? at(model) : made!.stl} file={model?.name ?? 'made.stl'} hex={c.hex} name={r.title} /> : f ? <img className="photo" src={at(f)} alt={f.kind === 'look' ? `Their model in ${c.name}` : 'The photo they sent'} /> : <div className="lone"><Shot p={p} colour={r.colour} eager /></div>}
            {(model || made) && <button type="button" className="btn press" onClick={() => setSolid(!solid)}>{solid ? 'Back to the picture' : 'See it in 3D'}</button>}</div>
          <dl className="pl"><div><dt>Pieces</dt><dd>{r.qty.toLocaleString('en-IN')}</dd></div><div><dt>Colour</dt><dd>{c.name}{r.exact && <>, to match <b>{r.exact}</b></>}</dd></div><div><dt>Material</dt><dd>{r.mat === 'help' ? 'We choose' : material(r.mat).name}</dd></div><div><dt>Size</dt><dd>{r.size || 'Not said'}{r.scale !== 100 && `, ${r.scale}% of the file`}</dd></div>{r.grams ? <div><dt>Plastic, as their browser measured it</dt><dd>about {r.grams.toLocaleString('en-IN')} g each</dd></div> : null}{r.by && <div><dt>Needed by</dt><dd>{day(r.by)}</dd></div>}<div><dt>Deliver to pincode</dt><dd>{r.pin}</dd></div></dl>
          {made && <div className="card"><h2>3D model made from their photo</h2><p>{health(made)}. Longest side {made.tall / 10} cm. An AI made the shape, so look at it from all sides in 3D before you send a price.</p><div><a className="btn line press" href={made.stl} download>Save the print file</a></div></div>}
          {r.notes && <div><h2>Their notes</h2><p className="said" style={{ marginTop: 6 }}>{r.notes}</p></div>}
          {sent.length > 0 && <div><h2>Their files</h2><div className="files" style={{ marginTop: 10 }}>{sent.map(x => x.kind === 'photo' && !x.gone ? <a key={x.id} href={at(x)} target="_blank" rel="noreferrer" aria-label={`Open ${x.name}`}><img src={at(x)} alt={x.name} /></a> : <FileName key={x.id} f={x} href={at(x, true)} />)}</div><p className="soft" style={{ marginTop: 8 }}>Files come from strangers. Open them only in your slicer.</p></div>}
          <div><h2>Messages</h2>{r.notesOf.length > 0 && <Thread list={r.notesOf} me="shop" show={x => x.kind !== 'model' && !x.gone ? <a href={at(x)} target="_blank" rel="noreferrer" aria-label={`Open ${x.name}`}><img src={at(x)} alt={x.name} /></a> : <FileName f={x} href={at(x, true)} />} />}
            {r.status === 'withdrawn' ? <p className="soft" style={{ marginTop: 10 }}>The customer said no. They can ask again.</p> : <div style={{ marginTop: 18 }}><Write line told="Sent. The customer gets an email." label="Write to the customer" hint="A question, or a photo of the first sample" button="Send" onSend={async (w, ids, key) => { const x = await work(r.no, r.status, seen(r), 'answer', w, ids, key).catch((): { error?: string; files?: true } => ({ error: NET })); if (!x.error) soon(''); return x }}>{r.turn === 'shop' && r.status !== 'new' && <button type="button" className="link" disabled={busy} onClick={() => run(() => work(r.no, r.status, seen(r), 'done'), 'Done. It does not wait for you any more.')}>Nothing to answer</button>}</Write></div>}</div>
        </div>
        <div className="stack" style={{ gap: 26 }}>
          <div className="card"><p><Status s={state(r)} />{lost(r) && <> <Status s="Email failed" /></>}</p><p><b>{r.name}</b>{r.company && <><br />{r.company}</>}{r.gstin && <><br />GSTIN {r.gstin}</>}</p><p><a className="link" href={`tel:+91${r.phone}`}>{r.phone}</a>, <a className="link" target="_blank" rel="noreferrer" href={`https://wa.me/91${r.phone}?text=${encodeURIComponent(hello)}`}>WhatsApp</a><br /><a className="link" href={`mailto:${r.email}`} style={{ overflowWrap: 'anywhere' }}>{r.email}</a></p>{r.orderNo && <p>Paid. It is now order <L className="link" href={'/admin/orders?q=' + r.orderNo}>{r.orderNo}</L>.</p>}</div>
          {!ended && r.status !== 'withdrawn' && (r.status === 'declined' && !form ? <div><button type="button" className="btn line press" onClick={() => setForm(true)}>Send a price after all</button></div> : q && !form ? <div className="card"><h2>Your price</h2><p className="price">{inr(q.total)}</p><p>{pieces(q.qty)} at {inr(q.each)}, delivery {q.shipping ? inr(q.shipping) : 'free'}. {r.over ? <b>It ended on {lastDay(q.ends)}.</b> : <>Holds until {lastDay(q.ends)}.</>}</p>{r.costs[q.id] !== undefined && <p className="soft">Making costs you {inr(r.costs[q.id])} each.</p>}{r.paying && <p className="note">The customer is paying right now.</p>}<div><button type="button" className="btn press" onClick={() => setForm(true)}>{r.over ? 'Send a new price' : 'Change the price'}</button></div></div>
            : <Quote key={q?.id} r={r} rates={rates} last={q ?? history[0]} cost={history[0] && r.costs[history[0].id]} onSent={() => { setForm(false); soon('Price sent. The customer gets an email with a link to pay.') }} onBack={form ? () => setForm(false) : undefined} />)}
          {(r.status === 'new' || r.status === 'quoted') && !form && (no ? <form className="card" onSubmit={async e => { e.preventDefault(); if (await run(() => work(r.no, r.status, seen(r), 'decline', why), 'Closed. The customer gets an email with your reason.')) setNo(false) }}><h2>Say no</h2><label className="f">Why can you not make it?<textarea value={why} maxLength={1000} onChange={e => { setWhy(e.target.value); setErr('') }} placeholder="Too large for our printer. In two parts it would work." /></label>{err && <p className="err" role="alert">{err}</p>}<div className="acts"><button className="btn danger press" disabled={busy}>Send and close</button><button type="button" className="link" onClick={() => { setNo(false); setErr('') }}>Back</button></div></form> : <div><button type="button" className="link" onClick={() => { setNo(true); setErr('') }}>We cannot make this</button></div>)}
          {history.length > (q ? 1 : 0) && <details><summary>All prices you sent <span className="soft num">{history.length}</span></summary><ul className="log">{history.map(x => <li key={x.id}><span>{inr(x.total)} for {pieces(x.qty)}</span><span className="soft">{x.status === 'open' ? r.over ? 'ended' : 'now' : x.status === 'accepted' ? 'paid' : x.status === 'withdrawn' ? 'closed' : 'replaced'}</span></li>)}</ul></details>}
          {r.emails.length > 0 && <details open={lost(r)}><summary>Emails <span className="soft num">{r.emails.length}</span></summary><ul className="log">{[...r.emails].sort((a, b) => a.id - b.id).map(m => <li key={m.id}><span>{rqMailNames[m.kind]}{m.problem && <small className={m.status === 'failed' ? 'err' : 'soft'}>{m.problem}</small>}</span><span className="soft">{m.status === 'sent' ? when(m.sent_at!) : m.status === 'failed' ? 'Did not go out' : m.problem ? 'Trying again soon' : 'Going out'}{m.status !== 'waiting' && <> <button type="button" className="link" disabled={busy} onClick={() => run(() => mailAgain(m.id), 'That email goes out again, if it is still true.')}>Send again</button></>}</span></li>)}</ul></details>}
        </div>
      </div>
    </Admin>
  )
}

const free = (sum: number) => sum >= settings.freeShippingFrom ? 0 : settings.shipping // the shop's own rule for delivery
const digits = (v: string, n: number) => v.replace(/\D/g, '').slice(0, n)
/* last: the price before this one, to start from */
function Quote({ r, rates, last, cost: had, onSent, onBack }: { r: Asked; rates: Rates; last?: NonNullable<RqView['quote']>; cost?: number; onSent: () => void; onBack?: () => void }) {
  const p = product(r.slug), size = p?.sizes.findIndex(s => s.name === r.size) ?? -1, shop = p && size >= 0 ? priceOf(p, { size, mat: r.mat }) : 0, off = (n: number) => [...settings.bulk].reverse().find(b => n >= b.from)?.off ?? 0
  const [v, setV] = useState({ title: last?.title ?? r.title, size: last?.size ?? r.size, colour: last?.colour ?? r.colour, mat: last?.mat ?? (r.mat === 'help' ? 'pla' : r.mat), qty: String(last?.qty ?? r.qty), each: last ? String(last.each) : '', ship: last && last.shipping !== free(last.qty * last.each) ? String(last.shipping) : '', // empty: worked out again from the new price
    days: String(last?.days ?? 5), hold: '7', say: '', cost: had === undefined ? '' : String(had) })
  const set = (k: keyof typeof v, x: string) => setV(o => ({ ...o, [k]: x })), f = useFiles(), [busy, setBusy] = useState(''), lock = useRef(false)
  const qty = +v.qty || 0, each = +v.each || 0, ship = v.ship === '' ? free(qty * each) : +v.ship, total = qty * each + ship, guess = shop ? Math.round(shop * (1 - off(qty) / 100)) : 0, about = r.grams ? costOf({ grams: r.grams, hours: r.grams / 15 }, rates, v.mat as MatId) : 0
  const net = settings.gstin ? each / (1 + settings.gstRate / 100) : each, keep = v.cost !== '' && each ? Math.round((net - +v.cost) * qty) : null
  async function send(e: React.FormEvent) {
    e.preventDefault(); if (lock.current) return; lock.current = true; f.setSay(''); setBusy('Sending')
    try {
      const { ids, key } = await f.send(n => setBusy(`Sending, ${n}%`)), x = await sendPrice(r.no, r.status, seen(r), { title: v.title, size: v.size, colour: v.colour, mat: v.mat, qty, each, shipping: ship, days: +v.days, hold: +v.hold, say: v.say, cost: v.cost === '' ? null : +v.cost }, ids, key)
      if (x.files) f.again(); if (x.error) f.setSay(x.error); else { f.clear(); onSent() }
    } catch (x) { f.setSay(f.why(x)) }
    lock.current = false; setBusy('')
  }
  return (
    <form className="card quote" onSubmit={send} noValidate><h2>{last ? 'A new price' : 'Send a price'}</h2><fieldset className="form" disabled={!!busy} style={{ gap: 14 }}>
      <label>What it is<input value={v.title} maxLength={40} onChange={e => set('title', e.target.value)} /></label>
      <label>Size<input value={v.size} maxLength={60} placeholder="12 × 8 × 6 cm" onChange={e => set('size', e.target.value)} /></label>
      <div className="row"><label>Material<select value={v.mat} onChange={e => set('mat', e.target.value)}>{materials.map(m => <option key={m.id} value={m.id}>{m.name}</option>)}</select></label><label>Colour<select value={v.colour} onChange={e => set('colour', e.target.value)}>{families.map(x => <optgroup key={x} label={x}>{colours.filter(c => c.family === x).map(c => <option key={c.id} value={c.id}>{c.name}</option>)}</optgroup>)}</select></label></div>
      <div className="row"><label>Pieces<input inputMode="numeric" value={v.qty} onChange={e => set('qty', digits(e.target.value, 5))} /></label><label>Price each, ₹<input inputMode="numeric" value={v.each} placeholder={guess ? String(guess) : ''} onChange={e => set('each', digits(e.target.value, 7))} /></label></div>
      {guess > 0 && <p className="soft">Your shop price is {inr(shop)}. With {off(qty)}% bulk discount that is {inr(guess)} each.</p>}
      <div className="row"><label>Delivery, ₹<input inputMode="numeric" value={v.ship} placeholder={String(ship)} onChange={e => set('ship', digits(e.target.value, 6))} /></label><label>Days to make<input inputMode="numeric" value={v.days} onChange={e => set('days', digits(e.target.value, 3))} /></label></div>
      <label>Price holds for<select value={v.hold} onChange={e => set('hold', e.target.value)}>{[3, 7, 14, 30].map(n => <option key={n} value={n}>{n} days</option>)}</select></label>
      <label>Making cost per piece, ₹ (only you see this)<input inputMode="numeric" value={v.cost} placeholder={about ? `About ${about} for ${r.grams} g` : ''} onChange={e => set('cost', digits(e.target.value, 7))} /></label>
      <label>Message<textarea value={v.say} maxLength={1000} placeholder="Anything they should know before they pay" onChange={e => set('say', e.target.value)} /></label>
      {f.list.length > 0 && <Picked list={f.list} onDrop={f.drop} />}
      <div className="tally num"><p>Customer pays <b>{each && qty ? inr(total) : '₹0'}</b></p>{keep !== null && (keep >= 0 ? <p>You keep about <b>{inr(keep)}</b> after making{settings.gstin && ' and GST'}. Packing and payment fees come off that.</p> : <p className="err">This price is below your cost.</p>)}</div>
      {f.say && <p className="err" role="alert">{f.say}</p>}
      <div className="acts"><button className="btn press" aria-busy={!!busy}>{busy || 'Send this price'}</button><AddFile onFiles={f.add}>Add a photo</AddFile>{onBack && <button type="button" className="link" onClick={onBack}>Back</button>}</div>
    </fieldset></form>
  )
}
