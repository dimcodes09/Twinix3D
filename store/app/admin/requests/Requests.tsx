'use client'
import { useState } from 'react'
import { Admin, Status } from '@/components/Admin'
import { colour } from '@/lib/colours'
import { day, requests } from '@/lib/sample'
import { inr } from '@/lib/settings'
export function Requests() {
  const [list, setList] = useState(requests), [at, setAt] = useState(requests[0].id), [price, setPrice] = useState(''), [days, setDays] = useState('5')
  const r = list.find(x => x.id === at)!, cost = Math.round((r.grams * 1.1 + r.grams / 15 * 6 + 25) * r.qty), p = +price
  return (
    <Admin at="requests" title="Requests">
      <div className="two">
        <table className="cards num"><thead><tr><th>What</th><th>From</th><th>Pieces</th><th>Status</th><th /></tr></thead><tbody>{list.map(x => <tr key={x.id}><td><b>{x.what}</b><small>{x.id}, {x.kind.toLowerCase()}, {day(x.day)}</small></td><td>{x.who}</td><td>{x.qty}</td><td><Status s={x.status} /></td><td className="r"><button type="button" className="btn line press" aria-pressed={x.id === at} onClick={() => { setAt(x.id); setPrice('') }}>Open</button></td></tr>)}</tbody></table>
        <section className="card" aria-live="polite"><h2>{r.what}</h2><p>{r.note}</p><dl className="pl"><div><dt>File</dt><dd>{r.file || 'Shop product'}</dd></div><div><dt>Size</dt><dd>{r.size}</dd></div><div><dt>Colour</dt><dd>{colour(r.colour).name}</dd></div><div><dt>Material</dt><dd>{r.mat}</dd></div><div><dt>Your cost, estimate</dt><dd>{inr(cost)}</dd></div></dl>
          {r.status === 'New' ? <form className="form" style={{ gap: 14 }} onSubmit={e => { e.preventDefault(); if (p > 0) setList(list.map(x => x === r ? { ...x, status: 'Quoted' } : x)) }}><div className="row"><label>Price, ₹<input inputMode="numeric" value={price} onChange={e => setPrice(e.target.value.replace(/\D/g, '').slice(0, 7))} placeholder={String(Math.ceil(cost * 2.4 / 50) * 50)} /></label><label>Ready in, days<input inputMode="numeric" value={days} onChange={e => setDays(e.target.value.replace(/\D/g, '').slice(0, 3))} /></label></div>{p > 0 && <p>{p / 1.18 > cost ? <>You keep about <b>{inr(p / 1.18 - cost)}</b> after GST and making.</> : <span className="err">This price is below your cost.</span>}</p>}<button className="btn press" disabled={!p}>Send quote</button><p className="soft">In the live shop the customer gets an email with a pay button.</p></form> : <p><Status s={r.status} /></p>}</section>
      </div>
    </Admin>
  )
}
