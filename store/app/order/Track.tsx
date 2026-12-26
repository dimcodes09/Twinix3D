'use client'
import { useEffect, useState } from 'react'
import { L } from '@/components/L'
import { Shell } from '@/components/Shell'
import { Shot } from '@/components/Shot'
import { Sweep } from '@/components/Sweep'
import { colour, lineColour } from '@/lib/colours'
import { material } from '@/lib/materials'
import { anyProduct, themeOf, vars } from '@/lib/products'
import { day, demoOrders, stages } from '@/lib/sample'
import { inr } from '@/lib/settings'
import { useStore } from '@/lib/store'

const say = ['We have your order and your filament is on the shelf.', 'Your piece is growing layer by layer.', 'Checked by hand and boxed.', 'With the courier. The tracking link comes here and by email.', 'It is with you. Tell us how it looks.']
const grown = [6, 58, 100, 100, 100]
export function Track() {
  const { orders } = useStore(), [id, setId] = useState(''), [q, setQ] = useState(''), [err, setErr] = useState(''), [peek, setPeek] = useState<number | null>(null)
  useEffect(() => { const f = () => { setId(location.hash.slice(1)); setPeek(null) }; f(); addEventListener('hashchange', f); return () => removeEventListener('hashchange', f) }, [])
  const all = [...orders, ...demoOrders], o = all.find(x => x.id === id)
  if (!o) return (
    <Shell><div className="page"><form className="form centre" onSubmit={e => { e.preventDefault(); const k = q.trim().toUpperCase(); if (all.some(x => x.id === k)) location.hash = k; else setErr('We cannot find that order. The number starts with TX and is in your email.') }}>
      <h1>Track an order</h1><label>Order number<input value={q} onChange={e => setQ(e.target.value)} placeholder="TX1038" autoCapitalize="characters" /></label>{err && <p className="err" role="alert">{err}</p>}<button className="btn press">Track it</button><p className="soft">Try the sample order <a className="link" href="#TX1038">TX1038</a>.</p>
    </form></div></Shell>
  )
  const step = peek ?? o.step, l = o.lines[0], p = anyProduct(l.slug)!, t = themeOf(p, l.colour), mine = orders.some(x => x.id === o.id)
  return (
    <Shell over tint={vars(t)}>
      <div className="track" style={{ ...vars(t), '--fil': lineColour(colour(l.colour).hex) } as React.CSSProperties}>
        <div className="show"><Sweep bg={t.bg} /><div className="rising"><Shot p={p} colour={l.colour} eager /><Shot key={step} p={p} colour={l.colour} eager className="now" /></div><style>{`.rising{--left:${100 - (14 + grown[step] * .76)}%}`}</style></div>
        <section>
          <h1>{step === 0 && mine ? 'Thank you. It is ours to make now.' : step === 4 ? 'Delivered.' : step === 1 ? 'Printing now.' : step === 0 ? 'Order confirmed.' : stages[step] + '.'}</h1>
          <p style={{ marginTop: 18 }}>Order <b>{o.id}</b>, {day(o.at)}. {o.pay === 'cod' ? `Pay ${inr(o.total)} on delivery` : `${inr(o.total)} paid online`}.</p>
          <ol className="steps">{stages.map((s, i) => <li key={s} className={(i <= step ? 'done ' : '') + (i < step ? 'past' : '')} aria-current={i === step ? 'step' : undefined}><span><b>{s}</b>{i === step && say[i]}</span></li>)}</ol>
          <ul className="stack">{o.lines.map((x, i) => <li key={i}>{x.qty} × <b>{anyProduct(x.slug)!.name}</b>, {colour(x.colour).name}, {anyProduct(x.slug)!.sizes[x.size].name.toLowerCase()}, {material(x.mat).name}</li>)}</ul>
          <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', marginTop: 30, ['--ink' as string]: '#1c1420', ['--on' as string]: '#fff' }}><L className="btn press" href={'/invoice#' + o.id}>Invoice</L>{step === 0 ? <L className="btn line press" href="/help#returns">Cancel order</L> : <L className="btn line press" href="/help#contact">Get help</L>}</div>
          <p className="note" style={{ marginTop: 30 }}>Preview only: <button type="button" className="link" onClick={() => setPeek((step + 1) % 5)}>show the next stage</button></p>
        </section>
      </div>
    </Shell>
  )
}
