'use client'
import { useRouter } from 'next/navigation'
import { useEffect, useRef, useState } from 'react'
import { Admin } from '@/components/Admin'
import { FileName } from '@/components/Thread'
import { L } from '@/components/L'
import { Shot } from '@/components/Shot'
import { useStaff } from '@/components/Staff'
import { colour, lineColour } from '@/lib/colours'
import { dayNow } from '@/lib/contact'
import { material, type MatId } from '@/lib/materials'
import { lookOf } from '@/lib/orders'
import { themeOf, vars } from '@/lib/products'
import { day } from '@/lib/when'
import { addPrinter, usePrinter, workJob, type Do } from './actions'

export type Job = { id: number; order_no: string; return_id: string | null; slug: string; name: string; what: string; colour: string; size_name: string; mm: number; mat: MatId; asked: string | null; qty: number; made: number; last: number; status: 'waiting' | 'printing' | 'done'; void: boolean; printer_id: string | null; grams: number | null; hours: number | null; used: number; fails: number; due: string; done_at: string | null; updated_at: string; files: string[] }
type Printer = { id: string; name: string; active: boolean }
type Act = (j: Job, what: Do, a?: Parameters<typeof workJob>[3]) => Promise<boolean>
const NET = 'We could not reach the shop. Check your internet and try again.', told: Record<Do, string> = { start: 'is printing', made: 'is written down', failed: 'is back in the queue', wait: 'is waiting again', undo: 'is printing again', stop: 'is off the list' }
const hoursOf = (l: Job[]) => Math.round(l.reduce((s, j) => s + (j.hours ?? 0) * (j.qty - j.made), 0))

export type Short = { mat: MatId; colour: string; grams: number; need: number }
export function Prints({ jobs, printers, short }: { jobs: Job[]; printers: Printer[]; short: Short[] }) {
  const [busy, setBusy] = useState(false), [err, setErr] = useState(''), [done, setDone] = useState(''), router = useRouter(), owner = useStaff().role === 'owner', line = useRef<HTMLParagraphElement>(null)
  // new jobs come in while this page stays open next to the printer
  useEffect(() => { let last = Date.now(); const f = () => { if (!document.hidden && Date.now() - last > 20_000) { last = Date.now(); router.refresh() } }, t = setInterval(() => { if (!document.hidden) { last = Date.now(); router.refresh() } }, 60_000); document.addEventListener('visibilitychange', f); return () => { clearInterval(t); document.removeEventListener('visibilitychange', f) } }, [router])
  useEffect(() => { if (done && (!document.activeElement || document.activeElement === document.body)) line.current?.focus({ preventScroll: true }) }, [done, jobs])
  const act: Act = async (j, what, a) => { if (busy) return false; setBusy(true); setErr(''); setDone(''); const bad = await workJob(j.id, j.updated_at, what, a).catch(() => NET); setBusy(false); if (bad) setErr(`${j.name}, ${j.order_no}: ${bad}`); else setDone(`${j.name} for ${j.order_no} ${told[what]}.`); return !bad }
  const wait = jobs.filter(j => j.status === 'waiting'), on = jobs.filter(j => j.status === 'printing'), off = jobs.filter(j => j.status === 'done'), hours = hoursOf(wait), names = new Map(printers.map(p => [p.id, p.name]))
  // same colour and material together, and the heap with the earliest day first
  const heaps = [...wait.reduce((m, j) => { const k = j.colour + j.mat; m.set(k, [...m.get(k) ?? [], j]); return m }, new Map<string, Job[]>()).values()].sort((a, b) => a[0].due.localeCompare(b[0].due))
  // not enough on the shelf for everything that waits in this colour
  const thin = (j: Job) => { const s = short.find(x => x.mat === j.mat && x.colour === j.colour); return s && <p className="err">{s.grams > 0 ? `Only ${s.grams.toLocaleString('en-IN')}\u00a0g` : 'None'} left, the queue needs {s.need.toLocaleString('en-IN')}&nbsp;g. <L className="link" href="/admin/stock#buy">See stock</L></p> }
  const card = (j: Job) => <Card key={j.id + j.status} j={j} busy={busy} act={act} printers={printers.filter(p => p.active)} on={names.get(j.printer_id ?? '')} owner={owner} />
  return (
    <Admin at="prints" title="Print queue" note="Every confirmed order with something to print shows up here by itself.">
      {err && <p className="err" role="alert">{err}</p>}<p role="status" tabIndex={-1} ref={line} className="done">{done}</p>
      {wait.length > 0 && <p>{hours > 0 && `About ${hours} hour${hours === 1 ? '' : 's'} of printing waiting. `}Jobs in the same colour sit together, so you change filament less often.</p>}
      <div className="lanes">
        <section className="lane"><h2>Waiting <span className="soft num">{wait.length}</span></h2>{heaps.map(h => <div key={h[0].id} className="stack" style={{ gap: 10 }}><p className="heap" style={{ '--fil': colour(h[0].colour).hex } as React.CSSProperties}><i />{colour(h[0].colour).name} {material(h[0].mat).name}</p>{thin(h[0])}{h.map(card)}</div>)}{!wait.length && <p className="soft">Nothing waits. New orders come here after you confirm them.</p>}</section>
        <section className="lane"><h2>Printing <span className="soft num">{on.length}</span></h2>{on.map(card)}{!on.length && <p className="soft">Nothing is printing.</p>}</section>
        <section className="lane"><h2>Done <span className="soft num">{off.length}</span></h2>{off.map(card)}{!off.length && <p className="soft">What you finish stays here for 2 days.</p>}</section>
      </div>
      {owner && <Printers list={printers} />}
    </Admin>
  )
}
function Card({ j, busy, act, printers, on, owner }: { j: Job; busy: boolean; act: Act; printers: Printer[]; on?: string; owner: boolean }) {
  const left = j.qty - j.made, p = lookOf(j), c = colour(j.colour), [n, setN] = useState(left), [bad, setBad] = useState(false), [g, setG] = useState(''), [why, setWhy] = useState(''), [at, setAt] = useState(''), to = printers.some(x => x.id === at) ? at : printers[0]?.id ?? '', guess = (j.grams ?? 0) * n, late = j.status !== 'done' && !j.void && j.due < dayNow()
  useEffect(() => { setN(left); setBad(false) }, [left])
  const count = left > 1 && <label>How many?<select value={n} onChange={e => setN(Number(e.target.value))}>{Array.from({ length: Math.min(left, 200) }, (_, i) => <option key={i} value={left - i}>{left - i} of {left}</option>)}</select></label>
  return (
    <div className="job" style={{ '--fil': lineColour(c.hex) } as React.CSSProperties}>
      <span className="cellp" style={vars(themeOf(p, j.colour))}><Shot p={p} colour={j.colour} /><span style={{ color: 'var(--text)' }}><b>{j.qty > 1 ? `${j.qty} × ` : ''}{j.name}</b><small>{c.name} {material(j.mat).name}, {j.size_name.toLowerCase()}{j.mm > 0 && !/\d/.test(j.size_name) && `, ${j.mm} mm`}</small></span></span>
      <p className="soft num">{j.order_no}{j.return_id && ', a new piece for a return'}{j.status !== 'done' && !j.void && <>, <span className={late ? 'late' : ''}>{late ? 'late, was due' : 'due'} {day(j.due)}</span></>}{j.grams ? `, ${j.grams * j.qty} g` : ''}{j.hours ? `, ${Math.round(j.hours * j.qty * 10) / 10} h` : ''}{j.status === 'printing' && on && `, on ${on}`}{j.fails > 0 && <b className="err">, failed {j.fails}×</b>}</p>
      {j.void && j.status === 'printing' && <p className="note">This order was cancelled. {j.asked ? 'It was made only for them, so it does not go into stock. Stop it.' : 'Stop it, or finish it for the shelf.'}</p>}
      {j.status !== 'done' && j.files.map((f, i) => <FileName key={i} f={{ id: '', name: f, kind: 'model', size: 0, gone: false }} href={`/admin/prints/file?job=${j.id}&n=${i}`} plain />)}
      {j.asked && j.status !== 'done' && owner && <p><L className="link" href={'/admin/requests#' + j.asked}>See request {j.asked}</L></p>}
      {j.made > 0 && j.status !== 'done' && <><div className="meter" role="img" aria-label={`${j.made} of ${j.qty} printed`}><i style={{ width: j.made / j.qty * 100 + '%' }} /></div><p className="num">{j.made} of {j.qty} printed</p></>}
      {j.status === 'waiting' && <>{printers.length > 1 && <div className="form"><label>Printer<select value={to} onChange={e => setAt(e.target.value)}>{printers.map(x => <option key={x.id} value={x.id}>{x.name}</option>)}</select></label></div>}<div className="acts"><button type="button" className="btn press" disabled={busy} onClick={() => act(j, 'start', { printer: to })}>Start</button></div></>}
      {j.status === 'printing' && (bad ? <form className="form" noValidate onSubmit={e => { e.preventDefault(); act(j, 'failed', { n, grams: g === '' ? guess : Number(g), why }) }}>
        <div className="row2">{count}<label>Filament lost, g<input inputMode="numeric" value={g} placeholder={String(guess)} onChange={e => setG(e.target.value.replace(/\D/g, '').slice(0, 6))} /></label></div><label>What went wrong?<input value={why} maxLength={200} placeholder="Came off the plate" onChange={e => setWhy(e.target.value)} /></label>
        <div className="acts"><button className="btn danger press" disabled={busy}>Write it down</button><button type="button" className="link" onClick={() => setBad(false)}>Back</button></div></form>
        : <>{count && <div className="form">{count}</div>}<div className="acts"><button type="button" className="btn press" disabled={busy} onClick={() => act(j, 'made', { n })}>{j.void ? j.asked ? 'It is finished' : 'Finished, put it on the shelf' : n < left ? `${n} are done` : 'Done'}</button><button type="button" className="btn line press" onClick={() => setBad(true)}>It failed</button>{j.void ? <button type="button" className="link" disabled={busy} onClick={() => act(j, 'stop')}>Stopped it</button> : <button type="button" className="link" disabled={busy} onClick={() => act(j, 'wait')}>{j.made ? 'Back to waiting' : 'Not started yet'}</button>}</div></>)}
      {j.status === 'done' && <div className="acts"><span className="soft">{j.void ? j.asked ? 'Printed, not in stock' : 'On the shelf' : 'Printed'}</span>{j.last > 0 && !j.void && <button type="button" className="link" disabled={busy} onClick={() => act(j, 'undo')}>Undo</button>}</div>}
      {j.status !== 'done' && j.last > 0 && !j.void && <button type="button" className="link" disabled={busy} onClick={() => act(j, 'undo')} style={{ justifySelf: 'start' }}>Take back the last {j.last}</button>}
    </div>
  )
}
function Printers({ list }: { list: Printer[] }) {
  const [name, setName] = useState(''), [err, setErr] = useState(''), [busy, setBusy] = useState(false)
  const run = async (f: () => Promise<string | undefined>) => { if (busy) return; setBusy(true); const x = await f().catch(() => NET); setBusy(false); setErr(x ?? ''); return !x }
  return (
    <details><summary>Your printers <span className="soft num">{list.filter(p => p.active).length}</span></summary>
      <div className="printers"><p className="soft">With two or more, you choose the printer when you press Start.</p><ul>{list.map(p => <li key={p.id}><span className={p.active ? '' : 'soft'}>{p.name}{!p.active && ', not in use'}</span><button type="button" className="link" disabled={busy} onClick={() => run(() => usePrinter(p.id, !p.active))}>{p.active ? 'Take out of use' : 'Use again'}</button></li>)}</ul>
        <form onSubmit={async e => { e.preventDefault(); if (await run(() => addPrinter(name))) setName('') }}><input aria-label="Name of the printer" placeholder="Bambu A1, left" value={name} maxLength={30} onChange={e => { setName(e.target.value); setErr('') }} /><button className="btn press" disabled={busy}>Add</button></form>{err && <p className="err" role="alert">{err}</p>}</div></details>
  )
}
