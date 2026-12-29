'use client'
import { useRef, useState, useTransition } from 'react'
import { Admin, Item, Status } from '@/components/Admin'
import { L } from '@/components/L'
import { inr } from '@/lib/settings'
import { deleteProduct } from './actions'
import type { MyRow } from './page'
/* What a product helper sees: their own products, and how far each one is. */
export function Mine({ list }: { list: MyRow[] }) {
  const [msg, setMsg] = useState(''), [gone, setGone] = useState<MyRow | null>(null), [busy, start] = useTransition(), box = useRef<HTMLDialogElement>(null), wait = list.filter(p => p.asks).length
  return (
    <Admin at="products" title="Your products" note={list.length ? `${wait} waiting for approval, ${list.filter(p => p.live).length} in the shop` : 'Everything you add shows up here'} action={list.length ? <L className="btn press" href="/admin/products/new">Add a product</L> : undefined}>
      {msg && <p className="err" role="alert">{msg}</p>}
      {!list.length ? <div className="empty"><h2>Add your first product</h2><p>You need a photo or a 3D file, a name and a price. The owner checks each product before customers can see it.</p><L className="btn press" href="/admin/products/new">Add a product</L></div> : (
      <table className="cards num"><thead><tr><th>Product</th><th>Where it is</th><th className="r">Price</th><th /></tr></thead><tbody>{list.map(p => (
        <tr key={p.id}><td><Item slug={p.slug} p={p} colour={p.colour} sub={p.what} /></td><td><Status s={p.live ? 'In the shop' : p.asks ? 'Waiting for approval' : 'Hidden'} /></td><td className="r"><b>{inr(p.price)}</b>{p.was && <small>was {inr(p.was)}</small>}</td>
          <td className="r"><span className="rowacts">{p.live ? <L className="link" href={'/product/' + p.slug} aria-label={`See ${p.name} in the shop`}>See its page</L> : <><L className="link" href={'/admin/products/' + p.id} aria-label={`Edit ${p.name}`}>Edit</L><button type="button" className="link" disabled={busy} aria-label={`Delete ${p.name}`} onClick={() => { setGone(p); box.current?.showModal() }}>Delete</button></>}</span></td></tr>))}</tbody></table>)}
      {list.some(p => p.live) && <p className="soft">Something wrong with a product that is in the shop? Ask the owner to hide it. Then you can change it here.</p>}
      <dialog ref={box} className="ask" onClick={e => { if (e.target === box.current) box.current?.close() }}><div><h2>Delete {gone?.name}?</h2><p>The product, its pictures and its 3D file are removed for good.</p><div className="pair"><button type="button" className="btn line press" onClick={() => box.current?.close()}>Keep it</button><button type="button" className="btn press danger" onClick={() => { const p = gone!; box.current?.close(); start(async () => { setMsg((await deleteProduct(p.id).catch(() => 'That did not work. Check your connection and try again.')) ?? '') }) }}>Delete for good</button></div></div></dialog>
    </Admin>
  )
}
