'use client'
import { useEffect, useState } from 'react'
import { Admin, Item, Status } from '@/components/Admin'
import { Ask } from '@/components/Ask'
import { L } from '@/components/L'
import { useStaff } from '@/components/Staff'
import { colour, colours, lineColour } from '@/lib/colours'
import { material, materials, type MatId } from '@/lib/materials'
import type { Product, Ready } from '@/lib/products'
import { rupees } from '@/lib/settings'
import { newKey, toMoney, useRun } from '@/lib/use-run'
import { dayNow } from '@/lib/contact'
import { day } from '@/lib/when'
import { spend } from '../accounts/actions'
import { addStock, countFilament, printedForShelf, takeBack } from './actions'

export type Fil = { mat: MatId; colour: string; grams: number; low: number; counted: boolean; need: number; month: number; price: number | null; short: boolean }
export type Move = { id: number; mat: MatId; colour: string; grams: number; why: 'bought' | 'used' | 'failed' | 'count' | 'start' | 'void'; say: string; at: string }
export type Shelf = { id: number; name: string; colour: string; mat: MatId; qty: number; grams: number; at: string; void_at: string | null }
type Row = Product & { live: boolean }
const g = (n: number) => (n < 0 ? '−' : '') + Math.abs(n).toLocaleString('en-IN') + '\u00a0g', digits = (v: string, n: number) => v.replace(/\D/g, '').slice(0, n)
const whys: Record<Move['why'], string> = { bought: 'Bought', used: 'Printed', failed: 'Failed print', count: 'Counted', start: 'First count', void: 'Taken back' }
const named = (f: { mat: string; colour: string }) => `${colour(f.colour).name} ${material(f.mat).name}`

/* one line of ready pieces. The number changes at once and goes back if saving fails */
function Line({ p, r }: { p: Product; r: Ready }) {
  const [n, setN] = useState(r.qty), [bad, setBad] = useState(false), [busy, setBusy] = useState(false); useEffect(() => setN(r.qty), [r.qty])
  async function by(d: 1 | -1) { setBad(false); setBusy(true); setN(n + d); const now = await addStock(p.id, r, d).catch(() => null); setBusy(false); if (now === null) { setN(n); setBad(true) } else setN(now) }
  return <tr><td><Item slug={p.slug} p={p} colour={r.colour} sub={`${colour(r.colour).name}, ${(p.sizes[r.size]?.name ?? '').toLowerCase()}, ${material(r.mat).name}`} /></td><td><span className="left">{n}</span> {n < 5 && (n > 0 || !p.toOrder) && <Status s="Low" />}{bad && <small className="err" role="alert">Not saved. Try again.</small>}</td><td className="r"><button type="button" className="btn line press" aria-label={`Remove one ${p.name}, ${colour(r.colour).name}`} disabled={!n || busy} onClick={() => by(-1)}>−</button> <button type="button" className="btn line press" aria-label={`Add one ${p.name}, ${colour(r.colour).name}`} disabled={busy} onClick={() => by(1)}>+</button></td></tr>
}
type Open = { what: 'count' | 'buy'; f?: Fil } | { what: 'print' } | { what: 'back'; s: Shelf }
export function Stock({ list, fil, moves, shelf }: { list: Row[]; fil: Fil[]; moves: Move[]; shelf: Shelf[] }) {
  const [open, setOpen] = useState<Open | null>(null), [told, setTold] = useState(''), owner = useStaff().role === 'owner', close = (say?: string) => { setOpen(null); setTold(say ?? '') }
  const lines = list.flatMap(p => p.ready.map(r => ({ p, r }))), low = fil.filter(f => f.short), few = list.filter(p => p.live && !p.toOrder).flatMap(p => p.ready.filter(r => r.qty < 5).map(r => ({ p, r }))), uncounted = fil.filter(f => !f.counted)
  const go = (o: Open) => { setTold(''); setOpen(o) }, spool = (f: Fil) => <i className="spool" style={{ '--c': colour(f.colour).hex } as React.CSSProperties} />
  return (
    <Admin at="stock" title="Stock" note="Filament goes down by itself when a print finishes or fails." action={<div className="pair"><button type="button" className="btn press" onClick={() => go({ what: 'print' })}>Printed for the shelf</button></div>}>
      <p role="status" className="done">{told}</p>
      <section id="buy"><h2>Running low</h2>{low.length || few.length ? <ul className="lowlist">{low.map(f => <li key={f.mat + f.colour}>{spool(f)}<span><b>{named(f)}</b><small>{f.grams > 0 ? `${g(f.grams)} left` : 'Used up'}{f.grams < f.need && `, the print queue needs ${g(f.need)}`}</small></span>{owner ? <button type="button" className="btn line press" onClick={() => go({ what: 'buy', f })}>I bought more</button> : <Status s="Low" />}</li>)}{few.map(({ p, r }) => <li key={p.id + r.colour + r.size + r.mat}><Item slug={p.slug} p={p} colour={r.colour} sub={`${r.qty ? `${r.qty} left` : 'None left'}, ${colour(r.colour).name}, ${(p.sizes[r.size]?.name ?? '').toLowerCase()}`} /></li>)}</ul> : <p className="soft" style={{ marginTop: 6 }}>Nothing is low.</p>}</section>
      <section><div className="headrow"><div><h2>Filament</h2><p className="soft">{fil.length ? 'Weigh a spool now and then, and correct the number here.' : 'Add the spools you have, and the shop counts them down as you print.'}</p></div><div className="pair">{owner && <button type="button" className="btn line press" onClick={() => go({ what: 'buy' })}>I bought filament</button>}<button type="button" className="btn line press" onClick={() => go({ what: 'count' })}>Add a spool I have</button></div></div>
        {uncounted.length > 0 && <p className="note" style={{ marginTop: 14 }}>{uncounted.length === 1 ? `${named(uncounted[0])} is not counted yet.` : `${uncounted.length} colours are not counted yet.`} Weigh {uncounted.length === 1 ? 'it' : 'them'} once, and we warn you before {uncounted.length === 1 ? 'it runs' : 'they run'} out.</p>}
        {fil.length > 0 && <div className="spoolgrid num roomy">{fil.map(f => <div key={f.mat + f.colour}>{spool(f)}<span><b>{named(f)}</b> {f.short && <Status s="Low" />}<br />{f.counted ? f.grams > 0 ? `${g(f.grams)} left` : f.grams < 0 ? 'Used up. Weigh it again' : 'Used up' : f.grams < 0 ? `Not counted, ${g(-f.grams)} used` : 'Not counted yet'}
          {f.counted && <span className="meter" style={{ display: 'block', margin: '6px 0', '--fil': lineColour(colour(f.colour).hex) } as React.CSSProperties}><i style={{ width: Math.max(0, Math.min(100, f.grams / 10)) + '%' }} /></span>}<small className="soft">{[f.need > 0 && `Queue needs ${g(f.need)}`, f.month > 0 && `${g(f.month)} used in 30 days`, f.price !== null && `${rupees(+f.price)}\u00a0a\u00a0gram`].filter(Boolean).join(', ')}</small>
          <span className="rowacts"><button type="button" className="link" aria-label={`Count ${named(f)}`} onClick={() => go({ what: 'count', f })}>Count</button>{owner && <button type="button" className="link" aria-label={`Bought more ${named(f)}`} onClick={() => go({ what: 'buy', f })}>Bought more</button>}</span></span></div>)}</div>}</section>
      <section><h2>Finished products</h2><p className="soft" style={{ marginBottom: 8 }}>Plus and minus only correct the count. When you print for the shelf, press “Printed for the shelf”, so its filament is taken off too.</p>{lines.length ? <table className="cards num"><thead><tr><th>Product</th><th>Ready to ship</th><th /></tr></thead><tbody>{lines.map(({ p, r }) => <Line key={p.id + r.colour + r.size + r.mat} p={p} r={r} />)}</tbody></table> : <p className="soft">Nothing on the shelf yet.</p>}</section>
      {shelf.length > 0 && <section><details><summary><b>Printed for the shelf</b></summary><table className="cards ledger num"><thead><tr><th>What</th><th>Date</th><th>Filament</th><th className="r">Grams</th><th /></tr></thead><tbody>{shelf.map(s => <tr key={s.id} className={s.void_at ? 'gone' : ''}><td><b>{s.qty} × {s.name}</b></td><td>{day(s.at)}</td><td>{named(s)}</td><td className="r"><b>{g(s.grams)}</b>{s.void_at && <small>taken back</small>}</td><td className="r">{!s.void_at && <button type="button" className="link" aria-label={`Take back ${s.qty} × ${s.name}`} onClick={() => go({ what: 'back', s })}>Take back</button>}</td></tr>)}</tbody></table></details></section>}
      {moves.length > 0 && <section><details><summary><b>Last changes to your filament</b></summary><table className="cards ledger num"><thead><tr><th>What</th><th>Date</th><th>Filament</th><th className="r">Grams</th></tr></thead><tbody>{moves.map(m => <tr key={m.id}><td><b>{whys[m.why]}</b>{m.say && <small>{m.say}</small>}</td><td>{day(m.at)}</td><td>{named(m)}</td><td className="r"><b>{m.grams > 0 && '+'}{g(m.grams)}</b></td></tr>)}</tbody></table></details></section>}
      {open?.what === 'count' && <Count f={open.f} fil={fil} onClose={close} />}{open?.what === 'buy' && <Buy f={open.f} onClose={close} />}{open?.what === 'print' && <Printed list={list} onClose={close} />}{open?.what === 'back' && <Back s={open.s} onClose={close} />}
    </Admin>
  )
}
type End = { onClose: (say?: string) => void }
const Which = ({ v, set }: { v: { mat: string; colour: string }; set: (x: { mat?: MatId; colour?: string }) => void }) => <div className="row"><label>Material<select value={v.mat} onChange={e => set({ mat: e.target.value as MatId })}>{materials.map(m => <option key={m.id} value={m.id}>{m.name}</option>)}</select></label><label>Colour<select value={v.colour} onChange={e => set({ colour: e.target.value })}>{colours.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}</select></label></div>
const Foot = ({ busy, err, say, onClose }: { busy: boolean; err: string; say: string } & End) => <>{err && <p className="err" role="alert">{err}</p>}<div className="pair"><button type="button" className="btn line press" onClick={() => onClose()}>Close</button><button className="btn press" disabled={busy}>{say}</button></div></>

function Count({ f: given, fil, onClose }: { f?: Fil; fil: Fil[] } & End) {
  const [w, setW] = useState({ mat: given?.mat ?? 'pla', colour: given?.colour ?? 'koyla' }), f = fil.find(x => x.mat === w.mat && x.colour === w.colour), [n, setN] = useState(''), [low, setLow] = useState(String(given?.low ?? 300)), { busy, err, run, setErr } = useRun(), diff = f?.counted && n !== '' ? +n - f.grams : 0
  return <Ask title={given ? `Count ${named(given)}` : 'Add a spool you have'} onClose={() => onClose()}><form className="form" noValidate onSubmit={async e => { e.preventDefault(); if (n === '') return setErr('How many grams are there?'); if (await run(() => countFilament({ ...w, grams: +n, seen: f?.grams ?? 0, low: low === '' ? -1 : +low }))) onClose(`${named(w)}: ${g(+n)}.`) }}>
    {!given && <Which v={w} set={x => { setW({ ...w, ...x }); setErr('') }} />}
    <label>Grams of filament now<input name="grams" data-first={given && true} inputMode="numeric" value={n} placeholder={f?.counted ? `We think ${Math.max(0, f.grams)}` : 'A new spool often has 1000'} onChange={e => { setN(digits(e.target.value, 6)); setErr('') }} /><small>{diff ? `${g(Math.abs(diff))} ${diff < 0 ? 'less than we thought. It counts as wasted.' : 'more than we thought.'}` : 'Weigh the spool and take off the empty reel, often 150 to 250 g.'}</small></label>
    <label>Warn me below, grams<input name="low" inputMode="numeric" value={low} onChange={e => { setLow(digits(e.target.value, 5)); setErr('') }} /></label><Foot {...{ busy, err, onClose }} say="Save" /></form></Ask>
}
function Buy({ f, onClose }: { f?: Fil } & End) {
  const [w, setW] = useState({ mat: f?.mat ?? 'pla', colour: f?.colour ?? 'koyla' }), [v, setV] = useState({ grams: '1000', amount: '', say: '', day: dayNow() }), [key] = useState(newKey), { busy, err, run, setErr } = useRun(), set = (x: Partial<typeof v>) => { setV({ ...v, ...x }); setErr('') }, cost = toMoney(v.amount)
  return <Ask title={f ? `Bought ${named(f)}` : 'Bought filament'} onClose={() => onClose()}><form className="form" noValidate onSubmit={async e => { e.preventDefault(); if (!+v.grams) return setErr('How many grams did you buy?'); if (!(cost > 0)) return setErr('What did you pay for it?'); if (await run(() => spend({ key, day: v.day, grp: 'filament', amount: cost, say: v.say, ...w, grams: +v.grams }))) onClose(`${g(+v.grams)} of ${named(w)} added, and ${rupees(cost)} written down in Accounts.`) }}>
    {!f && <Which v={w} set={x => { setW({ ...w, ...x }); setErr('') }} />}
    <div className="row"><label>Grams<input name="grams" inputMode="numeric" value={v.grams} onChange={e => set({ grams: digits(e.target.value, 7) })} /></label><label>You paid, ₹<input name="amount" data-first={f && true} inputMode="decimal" value={v.amount} onChange={e => set({ amount: e.target.value })} /></label></div>
    <div className="row dated"><label>Date<input type="date" value={v.day} max={dayNow()} onChange={e => set({ day: e.target.value })} /></label><label>Shop or brand<input value={v.say} maxLength={120} onChange={e => set({ say: e.target.value })} /></label></div><Foot {...{ busy, err, onClose }} say="Add it" /></form></Ask>
}
function Back({ s, onClose }: { s: Shelf } & End) {
  const { busy, err, run } = useRun(), them = s.qty === 1 ? 'piece leaves' : 'pieces leave'
  return <Ask title={`Take back ${s.qty} × ${s.name}?`} onClose={() => onClose()}><p>For a wrong number. The {them} the shelf again, and {g(s.grams)} of {named(s)} come back. Then write it down once more.</p>{err && <p className="err" role="alert">{err}</p>}<div className="pair"><button type="button" className="btn line press" onClick={() => onClose()}>Keep it</button><button type="button" className="btn danger press" disabled={busy} onClick={async () => { if (await run(() => takeBack(s.id))) onClose(`${s.qty} × ${s.name}: taken back.`) }}>Take it back</button></div></Ask>
}
function Printed({ list, onClose }: { list: Row[] } & End) {
  const first = list[0], [slug, setSlug] = useState(first?.slug ?? ''), p = list.find(x => x.slug === slug), [w, setW] = useState({ colour: first?.colour ?? '', size: 0, mat: (first?.mats[0].id ?? 'pla') as MatId }), [qty, setQty] = useState('1'), [grams, setGrams] = useState(''), [key] = useState(newKey), { busy, err, run, setErr } = useRun(), set = (x: Partial<typeof w>) => { setW({ ...w, ...x }); setErr('') }
  if (!p) return <Ask title="Printed for the shelf" onClose={() => onClose()}><p>Add a product first.</p><div className="pair"><button type="button" className="btn line press" onClick={() => onClose()}>Close</button><L className="btn press" href="/admin/products/new">Add a product</L></div></Ask>
  const about = Math.round(p.grams * ((p.sizes[w.size]?.mm ?? 1) / (p.sizes[0].mm || 1)) ** 2) * (+qty || 0) // a bigger size takes more, the same rule as in the print queue
  return <Ask title="Printed for the shelf" onClose={() => onClose()}><form className="form" noValidate onSubmit={async e => { e.preventDefault(); if (!+qty) return setErr('How many did you print?'); if (await run(() => printedForShelf({ key, slug, ...w, qty: +qty, grams: grams === '' ? about : +grams }))) onClose(`${qty} × ${p.name} ${+qty === 1 ? 'is' : 'are'} on the shelf.`) }}>
    <label>Product<select value={slug} onChange={e => { const x = list.find(q => q.slug === e.target.value)!; setSlug(x.slug); set({ colour: x.colour, size: 0, mat: x.mats[0].id }) }}>{list.map(x => <option key={x.slug} value={x.slug}>{x.name}, {x.what.toLowerCase()}</option>)}</select></label>
    <div className="row"><label>Colour<select value={w.colour} onChange={e => set({ colour: e.target.value })}>{colours.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}</select></label><label>Size<select value={w.size} onChange={e => set({ size: +e.target.value })}>{p.sizes.map((s, i) => <option key={i} value={i}>{s.name}</option>)}</select></label></div>
    <div className="row"><label>Material<select value={w.mat} onChange={e => set({ mat: e.target.value as MatId })}>{p.mats.map(m => <option key={m.id} value={m.id}>{material(m.id).name}</option>)}</select></label><label>How many?<input name="qty" inputMode="numeric" value={qty} onChange={e => { setQty(digits(e.target.value, 3)); setErr('') }} /></label></div>
    <label>Filament used, grams<input name="grams" inputMode="numeric" value={grams} placeholder={about ? `About ${about}` : '0'} onChange={e => { setGrams(digits(e.target.value, 6)); setErr('') }} /><small>Leave it empty to use our guess.</small></label><Foot {...{ busy, err, onClose }} say="Put on the shelf" /></form></Ask>
}
