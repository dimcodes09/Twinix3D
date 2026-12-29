'use client'
import { useRef, useState, useTransition } from 'react'
import { Admin, Item, Status } from '@/components/Admin'
import { L } from '@/components/L'
import type { Rates } from '@/lib/books'
import { costOf } from '@/lib/draft'
import { material } from '@/lib/materials'
import { isLow, soldOut } from '@/lib/products'
import { inr, settings } from '@/lib/settings'
import { deleteProduct, showProduct } from './actions'
import type { Row } from './page'
export function Products({ list, rates }: { list: Row[]; rates: Rates }) {
  const [q, setQ] = useState(''), [msg, setMsg] = useState(''), [gone, setGone] = useState<Row | null>(null), [busy, start] = useTransition(), box = useRef<HTMLDialogElement>(null), s = q.trim().toLowerCase(), shown = list.filter(p => `${p.name} ${p.what} ${p.cat}`.toLowerCase().includes(s))
  const asks = list.filter(p => p.own?.asks).length
  const run = (f: () => Promise<string | undefined>) => start(async () => { setMsg((await f().catch(() => 'That did not work. Check your connection and try again.')) ?? '') })
  return (
    <Admin at="products" title="Products" note={`${list.filter(p => p.live).length} in the shop, ${list.filter(p => !p.live).length - asks} hidden${asks ? `, ${asks} to check` : ''}`} action={<L className="btn press" href="/admin/products/new">Add a product</L>}>
      {list.length > 6 && <input type="search" aria-label="Find a product" placeholder="Find a product" value={q} onChange={e => setQ(e.target.value)} style={{ maxWidth: 380 }} />}
      {asks > 0 && <p className="note">{asks === 1 ? 'One product is' : `${asks} products are`} waiting for you. Open {asks === 1 ? 'it' : 'each one'} to check the price and the pictures, then press Show to put it in the shop.</p>}
      {msg && <p className="err" role="alert">{msg}</p>}
      {!list.length ? <div className="empty"><h2>No products yet</h2><p>Drop in a 3D file or a photo and the page builds itself around it.</p></div> : !shown.length ? <p>Nothing called “{q}”.</p> : (
      <table className="cards num"><thead><tr><th>Product</th><th>Shop</th><th>Stock</th><th className="r">Making cost</th><th className="r">Price</th><th className="r">{settings.gstin ? 'Left after GST' : 'Left on each'}</th><th /></tr></thead><tbody>{shown.map(p => { const known = p.own?.cost != null || p.grams > 0, cost = costOf({ ...p, cost: p.own?.cost }, rates, p.mats[0]?.id), gst = settings.gstin ? p.own?.gst ?? settings.gstRate : 0, left = p.price * 100 / (100 + gst) - cost, ready = p.ready.reduce((a, r) => a + r.qty, 0); return (
        <tr key={p.id}><td><Item slug={p.slug} p={p} colour={p.colour} sub={p.what} /></td><td><Status s={p.own?.asks ? 'To check' : !p.live ? 'Hidden' : soldOut(p) ? 'Sold out' : 'On sale'} /><small>{p.cat}, {p.mats.map(m => material(m.id).name).join(', ')}</small>{p.own?.by && <small>Added by {p.own.by}</small>}</td><td>{ready ? <>{ready} ready {isLow(p) && <Status s="Low" />}</> : p.toOrder ? 'Printed to order' : 'None left'}</td><td className="r">{known ? <>{inr(cost)}<small>{p.own?.cost == null ? 'estimate' : ''}</small></> : <span className="soft">Not set</span>}</td><td className="r"><b>{inr(p.price)}</b>{p.was && <small>was {inr(p.was)}</small>}</td><td className={'r' + (known && left < 0 ? ' err' : '')}>{known ? (left < 0 ? '−' : '') + inr(Math.abs(left)) : ''}</td>
          <td className="r"><span className="rowacts"><L className="link" href={'/admin/products/' + p.id} aria-label={`Edit ${p.name}`}>Edit</L><button type="button" className="link" disabled={busy} aria-label={`${p.live ? 'Hide' : 'Show'} ${p.name}`} onClick={() => run(() => showProduct(p.id, !p.live, p.seen))}>{p.live ? 'Hide' : 'Show'}</button><button type="button" className="link" disabled={busy} aria-label={`Delete ${p.name}`} onClick={() => { setGone(p); box.current?.showModal() }}>Delete</button></span></td></tr>) })}</tbody></table>)}
      <dialog ref={box} className="ask" onClick={e => { if (e.target === box.current) box.current?.close() }}><div><h2>Delete {gone?.name}?</h2><p>The product, its pictures and its saved 3D file are removed for good. To take it out of the shop for a while, hide it instead.</p><div className="pair"><button type="button" className="btn line press" onClick={() => box.current?.close()}>Keep it</button><button type="button" className="btn press danger" onClick={() => { const p = gone!; box.current?.close(); run(() => deleteProduct(p.id)) }}>Delete for good</button></div></div></dialog>
    </Admin>
  )
}
