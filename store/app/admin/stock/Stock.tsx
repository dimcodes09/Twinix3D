'use client'
import { useState } from 'react'
import { Admin, Item, Status } from '@/components/Admin'
import { colour } from '@/lib/colours'
import { material } from '@/lib/materials'
import type { Product, Ready } from '@/lib/products'
import { LOW, spools as first } from '@/lib/sample'
import { addStock } from './actions'
/* one line of ready pieces. The number changes at once and goes back if saving fails */
function Line({ p, r }: { p: Product; r: Ready }) {
  const [n, setN] = useState(r.qty), [bad, setBad] = useState(false), [busy, setBusy] = useState(false)
  async function by(d: 1 | -1) { setBad(false); setBusy(true); setN(n + d); const now = await addStock(p.id, r, d).catch(() => null); setBusy(false); if (now === null) { setN(n); setBad(true) } else setN(now) }
  return <tr><td><Item slug={p.slug} p={p} colour={r.colour} sub={`${colour(r.colour).name}, ${(p.sizes[r.size]?.name ?? '').toLowerCase()}, ${material(r.mat).name}`} /></td><td>{n} {n < 5 && (n > 0 || !p.toOrder) && <Status s="Low" />}{bad && <small className="err" role="alert">Not saved. Try again.</small>}</td><td className="r"><button type="button" className="btn line press" aria-label={`Remove one ${p.name}, ${colour(r.colour).name}`} disabled={!n || busy} onClick={() => by(-1)}>−</button> <button type="button" className="btn line press" aria-label={`Add one ${p.name}, ${colour(r.colour).name}`} disabled={busy} onClick={() => by(1)}>+</button></td></tr>
}
export function Stock({ list }: { list: Product[] }) {
  const [spools, setSpools] = useState(first), low = spools.filter(s => s.left < LOW), lines = list.flatMap(p => p.ready.map(r => ({ p, r })))
  return (
    <Admin at="stock" title="Stock" note="Finished products are real. Filament amounts are samples until your spool list is in.">
      <section><h2>Buy soon</h2>{low.length ? <div className="spoolgrid" style={{ marginTop: 10 }}>{low.map(s => <div key={s.id}><i className="spool" style={{ '--c': s.hex } as React.CSSProperties} /><span><b>{s.name}</b> <Status s="Low" /><br /><button type="button" className="link" onClick={() => setSpools(spools.map(x => x === s ? { ...x, left: x.left + 1000 } : x))}>Add a 1 kg spool</button></span></div>)}</div> : <p style={{ marginTop: 10 }}>Nothing is low.</p>}</section>
      <section><h2>Filament</h2><p className="soft">Goes down by itself when a print finishes or fails.</p><div className="spoolgrid num" style={{ marginTop: 10 }}>{spools.map(s => <div key={s.id}><i className="spool" style={{ '--c': s.hex } as React.CSSProperties} /><span><b>{s.name}</b><br />{s.left.toLocaleString('en-IN')} g left<span className="meter" style={{ display: 'block', marginTop: 5 }}><i style={{ width: Math.min(100, s.left / 30) + '%' }} /></span></span></div>)}</div></section>
      <section><h2 style={{ marginBottom: 8 }}>Finished products</h2>{lines.length ? <table className="cards num"><thead><tr><th>Product</th><th>Ready to ship</th><th /></tr></thead><tbody>{lines.map(({ p, r }) => <Line key={p.id + r.colour + r.size + r.mat} p={p} r={r} />)}</tbody></table> : <p className="soft">Nothing in stock. Open a product and choose “Keep in stock” to count its pieces here.</p>}</section>
    </Admin>
  )
}
