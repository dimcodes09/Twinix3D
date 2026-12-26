'use client'
import { useState } from 'react'
import { Admin, Item } from '@/components/Admin'
import { colour, lineColour } from '@/lib/colours'
import { anyProduct } from '@/lib/products'
import { sales } from '@/lib/sample'
type Job = { id: string; slug: string; colour: string; size: number; qty: number; lane: 0 | 1 | 2; done: number; fails: number }
const first: Job[] = sales.filter(s => ['Confirmed', 'Printing', 'Packed'].includes(s.status)).map((s, i) => ({ id: s.id, slug: s.slug, colour: s.colour, size: s.size, qty: s.qty, lane: s.status === 'Packed' ? 2 : s.status === 'Printing' && i % 2 ? 1 : 0, done: 20 + (i * 37) % 70, fails: 0 }))
export function Prints() {
  const [jobs, setJobs] = useState(first), set = (j: Job, o: Partial<Job>) => setJobs(jobs.map(x => x === j ? { ...x, ...o } : x))
  const need = (j: Job) => { const p = anyProduct(j.slug)!, g = (p.sizes[j.size].mm / p.sizes[0].mm) ** 2 * j.qty; return { g: Math.round(p.grams * g), h: Math.round(p.hours * g) } }
  const wait = jobs.filter(j => j.lane === 0).sort((a, b) => a.colour.localeCompare(b.colour)), hours = wait.reduce((a, j) => a + need(j).h, 0)
  return (
    <Admin at="prints" title="Print queue">
      <p>{hours} hours of printing waiting. Jobs in the same colour sit together, so you change filament less often.</p>
      <div className="lanes">{(['Waiting', 'Printing', 'Done'] as const).map((n, lane) => { const l = lane === 0 ? wait : jobs.filter(j => j.lane === lane); return (
        <section key={n} className="lane"><h2>{n} <span className="soft num">{l.length}</span></h2>{l.map(j => { const x = need(j); return (
          <div key={j.id} className="job" style={{ '--fil': lineColour(colour(j.colour).hex) } as React.CSSProperties}><Item {...j} /><p className="soft num">{j.id}, {x.g} g, {x.h} h{j.fails > 0 && <b className="err">, failed {j.fails}×</b>}</p>
            {lane === 1 && <div className="meter" role="img" aria-label={`${j.done}% printed`}><i style={{ width: j.done + '%' }} /></div>}
            <div className="acts">{lane === 0 && <button type="button" className="btn press" onClick={() => set(j, { lane: 1, done: 3 })}>Start</button>}{lane === 1 && <><button type="button" className="btn press" onClick={() => set(j, { lane: 2 })}>Done</button><button type="button" className="btn line press" onClick={() => set(j, { lane: 0, fails: j.fails + 1 })}>It failed</button></>}{lane === 2 && <span className="soft">Ready to ship</span>}</div></div>) })}{!l.length && <p className="soft">Nothing here.</p>}</section>) })}</div>
      <p className="soft">Marking a print as failed takes its filament out of stock and adds the cost to your accounts.</p>
    </Admin>
  )
}
