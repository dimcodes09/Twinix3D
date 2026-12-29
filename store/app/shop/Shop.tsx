'use client'
import { useEffect, useMemo, useRef, useState } from 'react'
import { Icon } from '@/components/Icon'
import { L } from '@/components/L'
import { Shell } from '@/components/Shell'
import { Tile } from '@/components/Tile'
import { materials } from '@/lib/materials'
import { anyReady, catPath, cats, catSlug, fromPrice, products, soldOut, wallThemes } from '@/lib/products'
import { score } from '@/lib/search'

const start = { q: '', cat: '', ready: '', mat: '', price: '', sort: '' }
const prices: Record<string, [string, number, number]> = { low: ['Under ₹500', 0, 499], mid: ['₹500 to ₹1,000', 500, 1000], top: ['Over ₹1,000', 1001, Infinity] }
export function Shop({ at = '' }: { at?: string }) {
  const [f, setF] = useState({ ...start, cat: at }), box = useRef<HTMLInputElement>(null), all = products(), kinds = cats(), mats = materials.filter(m => all.some(p => p.mats.some(x => x.id === m.id)))
  /* choices live in the address, so Back returns to the same list and a link can be shared */
  useEffect(() => {
    const u = new URLSearchParams(location.search), s = { ...start }; for (const k in s) s[k as keyof typeof s] = (u.get(k) ?? '').slice(0, 60)
    let here = ''; try { here = decodeURIComponent(location.pathname.split('/')[2] ?? '') } catch { /* a broken address is no category */ }
    s.cat = kinds.find(k => catSlug(k) === here) ?? (kinds.includes(s.cat) ? s.cat : ''); // ?cat= is how older links say it
     if (!mats.some(m => m.id === s.mat)) s.mat = ''; if (!(s.price in prices)) s.price = ''; if (!['new', 'low', 'high'].includes(s.sort)) s.sort = ''
    setF(s); if (location.hash === '#search') box.current?.focus()
  }, [])
  /* on a phone the row of categories is wider than the screen: the chosen one slides into view */
  const row = useRef<HTMLDivElement>(null); useEffect(() => { const r = row.current, c = r?.querySelector<HTMLElement>('[aria-current]'); if (r && c) r.scrollLeft = c.offsetLeft - (r.clientWidth - c.offsetWidth) / 2 }, [f.cat])
  const link = ({ cat, ...n }: typeof start) => { const u = new URLSearchParams(Object.entries(n).filter(([, v]) => v)); return (cat ? catPath(cat) : '/shop') + (u.size ? '?' + u : '') }
  const put = (o: Partial<typeof start>) => {
    const n = { ...f, ...o }; setF(n)
    try { history.replaceState(history.state, '', link(n)) } catch { /* Safari limits how often this may run while typing */ }
  }
  const list = useMemo(() => {
    const q = f.q.trim(), [, from, to] = prices[f.price] ?? ['', 0, Infinity], hit = new Map(all.map(p => [p, q ? score(p, q) : 1]))
    const l = all.filter(p => hit.get(p) && (!f.cat || p.cat === f.cat) && (!f.ready || anyReady(p)) && (!f.mat || p.mats.some(m => m.id === f.mat)) && p.price >= from && p.price <= to), best = (p: typeof l[0]) => +(p.tag === 'Best seller'), fresh = (p: typeof l[0]) => +(p.tag === 'New')
    l.sort((a, b) => +soldOut(a) - +soldOut(b) || (f.sort === 'low' ? a.price - b.price : f.sort === 'high' ? b.price - a.price : f.sort === 'new' ? fresh(b) - fresh(a) : hit.get(b)! - hit.get(a)! || best(b) - best(a)))
    return l
  }, [f, all])
  const themes = useMemo(() => wallThemes(list), [list]), narrowed = f.cat || f.ready || f.mat || f.price
  return (
    <Shell>
      <div className="page">
        <h1>{f.cat || 'Shop'}</h1>
        {f.cat && <p className="soft lead">{fromPrice(all.filter(p => p.cat === f.cat))}, each in the colour you pick.</p>}
        <div className="filters">
          <label className="searchbox"><span className="vh">Search products</span><Icon name="search" /><input ref={box} type="search" enterKeyHint="search" placeholder="Search lamps, planters, cats" maxLength={60} value={f.q} onChange={e => put({ q: e.target.value })} /></label>
          <button type="button" className="chip press" aria-pressed={!!f.ready} onClick={() => put({ ready: f.ready ? '' : '1' })}>Ready to ship</button>
          {mats.length > 1 && <label><span className="vh">Material</span><select value={f.mat} onChange={e => put({ mat: e.target.value })}><option value="">Any material</option>{mats.map(m => <option key={m.id} value={m.id}>{m.name}</option>)}</select></label>}
          <label><span className="vh">Price</span><select value={f.price} onChange={e => put({ price: e.target.value })}><option value="">Any price</option>{Object.entries(prices).map(([k, [n]]) => <option key={k} value={k}>{n}</option>)}</select></label>
          <label><span className="vh">Sort by</span><select value={f.sort} onChange={e => put({ sort: e.target.value })}><option value="">Best sellers</option><option value="new">Newest</option><option value="low">Price, low to high</option><option value="high">Price, high to low</option></select></label>
        </div>
        <div className="chips" ref={row} role="navigation" aria-label="Categories">{['', ...kinds].map(c => <a key={c} href={link({ ...f, cat: c })} className="chip press" aria-current={c === f.cat ? 'page' : undefined} onClick={e => { if (e.metaKey || e.ctrlKey || e.shiftKey) return; e.preventDefault(); put({ cat: c }) }}>{c || 'All'}</a>)}</div>
        <p className="vh" role="status">{list.length} products</p>
        {list.length ? <div className="tiles">{list.map((p, i) => <Tile key={p.slug} p={p} theme={themes[i]} eager={i < 4} />)}</div>
          : narrowed ? <div className="empty"><h2>Nothing matches all of that</h2><p>Take off a filter, or let us print it for you.</p><div className="pair"><button type="button" className="btn press" onClick={() => put({ ...start, q: f.q })}>Clear filters</button><L className="btn line press" href="/custom">Make your own</L></div></div>
          : <div className="empty"><h2>Nothing like that yet</h2><p>We can still print it. Send a file or a photo and we will reply with a price.</p><L className="btn press" href="/custom">Make your own</L></div>}
      </div>
    </Shell>
  )
}
