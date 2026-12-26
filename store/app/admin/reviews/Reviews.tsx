'use client'
import { useRef, useState } from 'react'
import { Admin, Item, Status } from '@/components/Admin'
import { L } from '@/components/L'
import { Stars } from '@/components/Stars'
import { anyProduct } from '@/lib/products'
import { judge } from './actions'
export type Review = { id: string; name: string; stars: number; say: string; colour: string; status: 'waiting' | 'shown' | 'hidden'; why: string; reply: string; created_at: string; updated_at: string; products: { slug: string; name: string } }
const names = { waiting: 'To check', shown: 'In the shop', hidden: 'Hidden' }, whys = { abuse: 'Abusive or hateful', private: 'Shows private details', fake: 'Not about this product', other: 'Another legal reason' }
const day = (t: string) => new Date(t).toLocaleDateString('en-IN', { day: 'numeric', month: 'long', timeZone: 'Asia/Kolkata' })
export function Reviews({ list }: { list: Review[] }) {
  const [tab, setTab] = useState<keyof typeof names>('waiting'), [done, setDone] = useState(''), line = useRef<HTMLParagraphElement>(null), show = list.filter(r => r.status === tab)
  return (
    <Admin at="reviews" title="Reviews" note="Only people whose order arrived can write one">
      <p className="note" style={{ maxWidth: 760 }}>Show the bad ones too, and answer them. Hiding a review because it is negative misleads buyers. Hide only abuse, private details or things that are not about the product. You cannot change what a customer wrote.</p>
      <div className="chips" style={{ margin: 0, padding: '4px 0' }} role="group" aria-label="Show">{(Object.keys(names) as (keyof typeof names)[]).map(k => <button key={k} type="button" className="chip press" aria-pressed={k === tab} onClick={() => setTab(k)}>{names[k]} <span className="num">{list.filter(r => r.status === k).length}</span></button>)}</div>
      <p role="status" tabIndex={-1} ref={line} className="done">{done}</p>
      {!show.length ? <p>{tab === 'waiting' ? 'Nothing to check. New reviews wait here before they show in the shop.' : tab === 'shown' ? 'No reviews in the shop yet.' : 'Nothing is hidden.'}</p> : <ul className="judge">{show.map(r => <One key={r.id} r={r} said={t => { setDone(t); line.current?.focus() }} />)}</ul>}
    </Admin>
  )
}
function One({ r, said }: { r: Review; said: (t: string) => void }) {
  const [reply, setReply] = useState(r.reply), [why, setWhy] = useState(''), [hide, setHide] = useState(false), [busy, setBusy] = useState(false), [err, setErr] = useState('')
  async function save(status: 'shown' | 'hidden') { if (busy) return; setBusy(true); setErr(''); const bad = await judge(r.id, r.updated_at, { status, why: status === r.status ? r.why : why, reply }).catch(() => 'We could not reach the shop. Check your internet and try again.'); setBusy(false); if (bad) setErr(bad); else said(status === 'hidden' ? `The review by ${r.name} is hidden.` : status === r.status ? 'Your answer is saved.' : `The review by ${r.name} is in the shop.`) }
  return (
    <li className="card two">
      <div className="stack">{anyProduct(r.products.slug) ? <L href={'/product/' + r.products.slug} style={{ textDecoration: 'none' }}><Item slug={r.products.slug} colour={r.colour} sub={`${r.name}, ${day(r.created_at)}`} /></L> : <p><b>{r.products.name}</b><br /><span className="soft">{r.name}, {day(r.created_at)}</span></p>}
        <Stars n={r.stars} />{r.say ? <p className="said">{r.say}</p> : <p className="soft">Stars only, no words.</p>}{r.status === 'hidden' && <p><Status s="Hidden" /> {whys[r.why as keyof typeof whys]}</p>}</div>
      <div className="form" style={{ gap: 12 }}>
        <label>Your answer, shown below the review<textarea value={reply} maxLength={600} style={{ minHeight: 84 }} onChange={e => setReply(e.target.value)} /></label>
        {err && <p className="err" role="alert">{err}</p>}
        {r.status !== 'shown' ? <button type="button" className="btn press" disabled={busy} onClick={() => save('shown')}>Show it in the shop</button> : reply.trim() !== r.reply && <button type="button" className="btn press" disabled={busy} onClick={() => save('shown')}>Save the answer</button>}
        {r.status !== 'hidden' && (hide ? <><label>Why hide it?<select value={why} onChange={e => setWhy(e.target.value)}><option value="">Choose</option>{Object.entries(whys).map(([k, n]) => <option key={k} value={k}>{n}</option>)}</select></label><button type="button" className="btn danger press" disabled={busy || !why} onClick={() => save('hidden')}>Hide it</button></> : <button type="button" className="link" onClick={() => setHide(true)}>Hide it</button>)}
      </div>
    </li>
  )
}
