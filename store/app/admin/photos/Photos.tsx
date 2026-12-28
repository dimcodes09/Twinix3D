'use client'
import { useRouter } from 'next/navigation'
import { useEffect, useState } from 'react'
import { Admin, Status } from '@/components/Admin'
import { L } from '@/components/L'
import { Spin } from '@/components/Spin'
import { gramsAt, sizeAt } from '@/lib/solid'
import { timeOf } from '@/lib/when'
import { removePhoto, savePhotos } from './actions'

export type Row = { id: string; email: string; status: 'waiting' | 'making' | 'drawing' | 'ready' | 'failed'; name: string; tries: number; problem: string; box: number[] | null; vol: number | null; area: number | null; tris: number | null; parts: number | null; holes: number | null; tall: number | null; gone_at: string | null; created_at: string; quote_requests: { no: string; title: string } | null }
type Maker = 'practice' | 'none' | 'shared' | 'own'
const NET = () => 'We could not reach the shop. Check your internet and try again.', file = (id: string, what: string) => `/admin/photos/file?id=${id}&what=${what}`
const state = (m: Row) => m.gone_at ? 'Deleted' : { waiting: 'In line', making: 'Making it', drawing: 'Making it', ready: m.quote_requests ? 'Price asked' : 'Ready', failed: 'Did not work' }[m.status]
/* what the owner has to know before printing */
export const health = (m: { parts: number | null; holes: number | null }) => !m.holes && m.parts === 1 ? 'One solid piece without holes' : [m.parts !== 1 && `${m.parts} separate pieces`, m.holes && `${m.holes.toLocaleString('en-IN')} open ${m.holes === 1 ? 'edge' : 'edges'}, mend it in your slicer first`].filter(Boolean).join(', ')
const why = (p: string) => p === 'quota' ? 'The free time of the 3D maker is used up for today' : p === 'our side' ? 'Something went wrong on our side' : p === 'no answer' ? 'The 3D maker did not answer in time' : p

export function Photos({ list, on, daily, used, maker }: { list: Row[]; on: boolean; daily: number; used: number; maker: Maker }) {
  const [open, setOpen] = useState(''), router = useRouter(), busy = list.some(m => ['waiting', 'making', 'drawing'].includes(m.status)), one = list.find(m => m.id === open && m.status === 'ready' && !m.gone_at)
  useEffect(() => { if (!busy) return; const t = setInterval(() => router.refresh(), 5000); return () => clearInterval(t) }, [busy, router])
  return (
    <Admin at="photos" title="Photo to 3D" note="Customers see pictures of their model from all sides. Only you can save the model itself.">
      <div className="two">
        <div className="stack" style={{ gap: 26 }}>
          {one && <One key={one.id} m={one} onClose={() => setOpen('')} />}
          {!list.length ? <p>No models yet. Try it yourself first: <L className="link" href="/custom">open Make your own</L>, add a photo and sign in there with your owner email.</p> : <table className="cards num"><thead><tr><th>Photo</th><th>From</th><th>State</th><th /></tr></thead>
            <tbody>{list.map(m => <tr key={m.id}><td><span className="cellp">{m.gone_at ? <span className="shot" /> : <span className="shot seen"><img src={file(m.id, 'photo')} alt="" loading="lazy" /></span>}<span style={{ color: 'var(--text)' }}><b>{m.gone_at ? 'Files deleted' : m.name}</b><small>{timeOf(m.created_at, true)}</small></span></span></td><td>{m.email || 'Deleted'}{m.quote_requests && <small><L className="link" href={'/admin/requests#' + m.quote_requests.no}>{m.quote_requests.no}</L></small>}</td>
              <td><Status s={state(m)} />{m.problem && !m.gone_at && <small>{why(m.problem)}</small>}{m.status === 'ready' && !m.gone_at && <small>{health(m)}</small>}</td><td className="r">{m.status === 'ready' && !m.gone_at ? <button type="button" className="btn line press" onClick={() => { setOpen(m.id); scrollTo({ top: 0, behavior: 'instant' }) }}>Open</button> : m.status === 'failed' && !m.gone_at && <Gone id={m.id} />}</td></tr>)}</tbody></table>}
        </div>
        <Switch on={on} daily={daily} used={used} maker={maker} />
      </div>
    </Admin>
  )
}
function One({ m, onClose }: { m: Row; onClose: () => void }) {
  const [mm, setMm] = useState(m.tall ?? 100), [bad, setBad] = useState(false)
  return (
    <section className="card"><div className="row2of"><div className="show mini">{bad ? <p>The pictures did not load.</p> : <Spin src={file(m.id, 'look')} hex="#ff8a0a" label={`${m.name}. Drag, or use the arrow keys, to turn it.`} onFail={() => setBad(true)} />}</div><img src={file(m.id, 'photo')} alt="The photo it was made from" /></div>
      <p><b>{health(m)}</b><br />{sizeAt(m.box!, mm).join(' × ')} mm, about {gramsAt(m, mm)} g of plastic. {m.tris?.toLocaleString('en-IN')} triangles.</p>
      <label className="f">Longest side: {mm / 10} cm<input type="range" min={40} max={250} step={5} value={mm} onChange={e => setMm(+e.target.value)} style={{ padding: 0, border: 0, accentColor: '#1c1420', height: 28 }} /></label>
      <div className="acts"><a className="btn press" href={`${file(m.id, 'stl')}&mm=${mm}`} download>Save the print file</a><button type="button" className="link" onClick={onClose}>Close</button>{!m.quote_requests && <Gone id={m.id} />}</div>
    </section>
  )
}
function Gone({ id }: { id: string }) {
  const [sure, setSure] = useState(false), [busy, setBusy] = useState(false), [err, setErr] = useState('')
  return <>{sure ? <><button type="button" className="link" disabled={busy} onClick={async () => { setBusy(true); const bad = await removePhoto(id).catch(NET); setBusy(false); setErr(bad ?? ''); setSure(false) }}>{busy ? 'Deleting' : 'Yes, delete it'}</button> <button type="button" className="link" autoFocus onClick={() => setSure(false)}>Keep it</button></> : <button type="button" className="link" onClick={() => setSure(true)}>Delete</button>}{err && <small className="err" role="alert">{err}</small>}</>
}
function Switch({ on, daily, used, maker }: { on: boolean; daily: number; used: number; maker: Maker }) {
  const [v, setV] = useState({ on, daily: String(daily) }), [say, setSay] = useState<{ bad?: string; ok?: string }>({}), [busy, setBusy] = useState(false)
  return (
    <form className="card form" noValidate onChange={() => setSay({})} onSubmit={async e => { e.preventDefault(); if (busy) return; setBusy(true); const bad = await savePhotos(v.on, /^\d{1,2}$/.test(v.daily) ? +v.daily : NaN).catch(NET); setBusy(false); setSay(bad ? { bad } : { ok: v.on ? 'Saved. Customers can use it now.' : 'Saved. Only owners can use it.' }) }}>
      <h2>{on ? 'Open for customers' : 'Closed for customers'}</h2>
      <p>{used} of {daily} used in the last 24 hours.</p>
      {maker === 'practice' && <p className="note">Practice maker: every photo becomes the same vase. Nothing leaves this computer. The README says how to connect the real one.</p>}
      {maker === 'none' && <p className="note">No 3D maker is connected, so nobody can use it yet. The README says how.</p>}
      {maker === 'shared' && <p className="note">You use somebody else&apos;s 3D maker. Fine for your own tests, but it stays closed for customers until you have your own copy.</p>}
      <label className="tick"><input type="checkbox" checked={v.on} onChange={e => setV({ ...v, on: e.target.checked })} /><span>Customers can use it</span></label>
      <label>Models a day, for the whole shop<input inputMode="numeric" value={v.daily} onChange={e => setV({ ...v, daily: e.target.value.replace(/\D/g, '').slice(0, 2) })} /></label>
      <p className="soft">Each customer gets one a day, after a code by email, and three before they have to ask for a price. While it is closed, you can still use it on Make your own, signed in to the shop with your owner email.</p>
      {say.bad && <p className="err" role="alert">{say.bad}</p>}
      <button className="btn press" aria-busy={busy} style={{ justifySelf: 'start' }}>{busy ? 'Saving' : 'Save'}</button><p role="status" style={{ fontWeight: 600 }}>{say.ok}</p>
    </form>
  )
}
