'use client'
import { useEffect, useRef, useState } from 'react'
import { Drop } from '@/components/Drop'
import { Icon } from '@/components/Icon'
import { L, useGo } from '@/components/L'
import { Shell } from '@/components/Shell'
import { Shot } from '@/components/Shot'
import { Spools } from '@/components/Spools'
import { Sweep, Word } from '@/components/Sweep'
import { Tile } from '@/components/Tile'
import { Toast } from '@/components/Toast'
import { colour } from '@/lib/colours'
import { give } from '@/lib/handoff'
import { product, products, themeOf, vars, wallThemes, type Product } from '@/lib/products'
import { inr } from '@/lib/settings'
import { add } from '@/lib/store'

const lead = ['gaja', 'ashta', 'lehar', 'billi', 'jaali', 'diya'].map(s => product(s)!)
const best = ['jaali', 'ashta', 'chand', 'gamla', 'billi', 'gaja'].map(s => product(s)!)
const bestThemes = wallThemes(best), fresh = products.filter(p => p.tag === 'New'), freshThemes = wallThemes(fresh)
type Engine = { leave(): Promise<void>; enter(p: Product, hex: string): Promise<void>; colour(hex: string): void; destroy(): void; load(p: Product): Promise<unknown> }

export function Home() {
  const [at, setAt] = useState({ i: 0, c: lead[0].colour }), [added, setAdded] = useState(0), [flat, setFlat] = useState(false), [on, setOn] = useState(false), [still, setStill] = useState(true) // still: the picture, faded out once the first layers are drawn
  const canvas = useRef<HTMLCanvasElement>(null), stage = useRef<HTMLDivElement>(null), wall = useRef<HTMLDivElement>(null), path = useRef<SVGPathElement>(null), engine = useRef<Engine>(null), busy = useRef(false), now = useRef(at)
  const go = useGo(), p = lead[at.i], t = themeOf(p, at.c)

  useEffect(() => {
    let off = false, e: Engine | undefined
    import('@/lib/three/home.js').then(async m => {
      if (off) return
      const tiles = [...wall.current!.children].map((el, i) => ({ el, item: best[i], hex: colour(best[i].colour).hex }))
      e = engine.current = m.createHome({ canvas: canvas.current!, stage: stage.current!, tiles, onShown: () => { if (!off) setOn(true) } }) as Engine
      const first = now.current // the visitor may have moved on while this was loading
      await e.enter(lead[first.i], colour(first.c).hex); if (off) return
      if (now.current.i === first.i) e.colour(colour(now.current.c).hex)
      e.load(lead[(first.i + 1) % lead.length]).catch(() => {})
    }).catch(() => { if (!off) setFlat(true) }) // no 3D on this device: pictures stay
    return () => { off = true; engine.current = null; e?.destroy() }
  }, [])

  /* the strand of filament draws itself as you scroll */
  useEffect(() => {
    const el = path.current!, len = el.getTotalLength() * 1.6, box = el.ownerSVGElement!; el.style.strokeDasharray = String(len); let f = 0
    const draw = () => { f = 0; const b = box.getBoundingClientRect(), k = Math.min(1, Math.max(0, (innerHeight * .8 - b.top) / (b.height * .92))); el.style.strokeDashoffset = String(len * (1 - k)) }
    const ask = () => { f ||= requestAnimationFrame(draw) }
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return
    draw(); addEventListener('scroll', ask, { passive: true }); addEventListener('resize', ask)
    return () => { cancelAnimationFrame(f); removeEventListener('scroll', ask); removeEventListener('resize', ask) }
  }, [])

  const put = (v: typeof at) => { now.current = v; setAt(v) }
  async function step(d: number) {
    if (busy.current) return
    busy.current = true
    const i = (at.i + d + lead.length) % lead.length, n = lead[i]
    try { await engine.current?.load(n); await engine.current?.leave(); if (on) setStill(false); put({ i, c: n.colour }); await engine.current?.enter(n, colour(n.colour).hex) } catch { put({ i, c: n.colour }) }
    busy.current = false; engine.current?.load(lead[(i + d + lead.length) % lead.length]).catch(() => {})
  }
  const paint = (c: string) => { put({ ...at, c }); engine.current?.colour(colour(c).hex) }

  return (
    <Shell over late style={{ ...vars(t), '--fil': colour(at.c).hex } as React.CSSProperties}>
      <canvas id="gl" ref={canvas} aria-hidden="true" />
      <section className="hero" aria-label="Featured product">
        <Sweep bg={t.bg} /><Word text={p.name} />
        {(flat || still) && <div aria-hidden={on} onTransitionEnd={e => { if (e.target === e.currentTarget) setStill(false) }} style={{ position: 'absolute', inset: 0, zIndex: 2, pointerEvents: 'none', opacity: on ? 0 : 1, transition: 'opacity 500ms ease' }}><Shot p={p} colour={at.c} className="still" eager /></div>}
        <div className="stage" ref={stage} />
        <div className="arrows"><button type="button" className="press" onClick={() => step(-1)} aria-label="Previous product"><Icon name="left" /></button><button type="button" className="press" onClick={() => step(1)} aria-label="Next product"><Icon name="right" /></button></div>
        <div className="dock">
          <div className="info"><p>{p.what}</p><strong>{inr(p.price)}</strong></div>
          <Spools value={at.c} onChange={paint} />
          <div className="go"><L className="btn line press" href={`/product/${p.slug}#${at.c}`}>See it</L><button type="button" className="btn press" onClick={() => { add({ slug: p.slug, colour: at.c, size: 0, qty: 1 }); setAdded(added + 1) }}>Add to bag</button></div>
        </div>
      </section>
      <section className="wall">
        <svg id="strand" viewBox="0 0 1440 1500" preserveAspectRatio="none" aria-hidden="true"><path ref={path} d="M-40 120C300 -40 520 330 860 190S1330 20 1300 330 640 380 380 640 40 900 420 960 1240 760 1330 1080 820 1420 -60 1380" /></svg>
        <h2>Everything, in any colour you like.</h2>
        <div className="live-grid" ref={wall}>{best.map((b, i) => <L key={b.slug} className="live-tile press" href={`/product/${b.slug}`} style={vars(bestThemes[i])}><Shot p={b} /><div><b>{b.name}</b><span>{b.what}</span></div><strong>{inr(b.price)}</strong></L>)}</div>
      </section>
      <section className="make">
        <div><h2><span>Your file.</span> <span>Your colour.</span> <span>Our printer.</span></h2><p>Drop a 3D file or just a photo of what you want. See it in your colour, then we reply with a price.</p></div>
        <Drop onFiles={async f => { await give(f); go('/custom') }} />
      </section>
      <section className="new"><h2>New on the print bed</h2><div className="tiles">{fresh.map((b, i) => <Tile key={b.slug} p={b} theme={freshThemes[i]} />)}</div></section>
      <section className="bulkline"><div><h2>Need twenty or more?</h2><p>Gifts, event giveaways or parts for your business. The price per piece drops from 20 pieces.</p></div><L className="btn press" href="/bulk">Ask for a bulk price</L></section>
      <Toast n={added} />
    </Shell>
  )
}
