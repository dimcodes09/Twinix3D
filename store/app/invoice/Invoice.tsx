'use client'
import { useEffect, useState } from 'react'
import { L } from '@/components/L'
import { Shell } from '@/components/Shell'
import { colour } from '@/lib/colours'
import { material } from '@/lib/materials'
import { anyProduct } from '@/lib/products'
import { day, demoOrders } from '@/lib/sample'
import { inr, isPreview, settings } from '@/lib/settings'
import { priceOf, useStore } from '@/lib/store'
export function Invoice() {
  const { orders } = useStore(), [id, setId] = useState(''); useEffect(() => setId(location.hash.slice(1)), [])
  const o = [...orders, ...demoOrders].find(x => x.id === id) ?? demoOrders[0], items = o.lines.reduce((s, l) => s + priceOf(anyProduct(l.slug)!, l) * l.qty, 0), diff = o.total - items, gst = Math.round(o.total * 18 / 118)
  return (
    <Shell><div className="page invoice">
      <header><div><span className="logo">{settings.mark}</span><p>[Business address]<br />GSTIN [added after registration]</p></div><div><h1>Invoice</h1><p>{o.id}, {day(o.at)} {o.at.slice(0, 4)}</p></div></header>
      <p><b>Billed to</b><br />{o.name}<br />{o.place}</p>
      <table className="num"><thead><tr><th>Item</th><th>Qty</th><th>Price</th><th>Amount</th></tr></thead><tbody>{o.lines.map((l, i) => { const p = anyProduct(l.slug)!, c = priceOf(p, l); return <tr key={i}><td>{p.name}, {p.what.toLowerCase()}<br /><span className="soft">{colour(l.colour).name}, {p.sizes[l.size].name.toLowerCase()}, {material(l.mat).name}</span></td><td>{l.qty}</td><td>{inr(c)}</td><td>{inr(c * l.qty)}</td></tr> })}</tbody>
        <tfoot>{diff !== 0 && <tr><td colSpan={3}>Discounts and delivery</td><td>{diff < 0 ? '−' : ''}{inr(Math.abs(diff))}</td></tr>}<tr className="big"><td colSpan={3}>Total</td><td>{inr(o.total)}</td></tr><tr><td colSpan={3}>GST included, at 18%</td><td>{inr(gst)}</td></tr></tfoot></table>
      <p className="soft">Sample invoice. The GST rate and HSN code are confirmed by your CA before launch.</p>
      <div className="noprint" style={{ display: 'flex', gap: 10 }}>{!isPreview && <button type="button" className="btn press" onClick={() => print()}>Print or save as PDF</button>}<L className="btn line press" href={'/order#' + o.id}>Back to order</L></div>
    </div></Shell>
  )
}
