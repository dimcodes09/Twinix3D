'use client'
import { useState } from 'react'
import { Admin, Item, Status } from '@/components/Admin'
import { products } from '@/lib/products'
import { LOW, spools as first } from '@/lib/sample'
export function Stock() {
  const [spools, setSpools] = useState(first), [n, setN] = useState(() => Object.fromEntries(products.filter(p => p.stock).map(p => [p.slug, p.stock]))), low = spools.filter(s => s.left < LOW)
  return (
    <Admin at="stock" title="Stock">
      <section><h2>Buy soon</h2>{low.length ? <div className="spoolgrid" style={{ marginTop: 10 }}>{low.map(s => <div key={s.id}><i className="spool" style={{ '--c': s.hex } as React.CSSProperties} /><span><b>{s.name}</b> <Status s="Low" /><br /><button type="button" className="link" onClick={() => setSpools(spools.map(x => x === s ? { ...x, left: x.left + 1000 } : x))}>Add a 1 kg spool</button></span></div>)}</div> : <p style={{ marginTop: 10 }}>Nothing is low.</p>}</section>
      <section><h2>Filament</h2><p className="soft">Goes down by itself when a print finishes or fails.</p><div className="spoolgrid num" style={{ marginTop: 10 }}>{spools.map(s => <div key={s.id}><i className="spool" style={{ '--c': s.hex } as React.CSSProperties} /><span><b>{s.name}</b><br />{s.left.toLocaleString('en-IN')} g left<span className="meter" style={{ display: 'block', marginTop: 5 }}><i style={{ width: Math.min(100, s.left / 30) + '%' }} /></span></span></div>)}</div></section>
      <section><h2 style={{ marginBottom: 8 }}>Finished products</h2><table className="cards num"><thead><tr><th>Product</th><th>Ready to ship</th><th /></tr></thead><tbody>{products.filter(p => p.stock).map(p => <tr key={p.slug}><td><Item slug={p.slug} colour={p.colour} /></td><td>{n[p.slug]} {n[p.slug] < 5 && <Status s="Low" />}</td><td className="r"><button type="button" className="btn line press" aria-label={`Remove one ${p.name}`} disabled={!n[p.slug]} onClick={() => setN({ ...n, [p.slug]: n[p.slug] - 1 })}>−</button> <button type="button" className="btn line press" aria-label={`Add one ${p.name}`} onClick={() => setN({ ...n, [p.slug]: n[p.slug] + 1 })}>+</button></td></tr>)}</tbody></table></section>
    </Admin>
  )
}
