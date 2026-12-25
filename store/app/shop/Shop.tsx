'use client'
import { useEffect, useMemo, useRef, useState } from 'react'
import { Icon } from '@/components/Icon'
import { L } from '@/components/L'
import { Shell } from '@/components/Shell'
import { Tile } from '@/components/Tile'
import { cats, products, wallThemes } from '@/lib/products'

export function Shop() {
  const [cat, setCat] = useState('All'), [q, setQ] = useState(''), [ready, setReady] = useState(false), [sort, setSort] = useState('best'), box = useRef<HTMLInputElement>(null)
  useEffect(() => { if (location.hash === '#search') box.current?.focus() }, [])
  const list = useMemo(() => {
    const s = q.trim().toLowerCase()
    const l = products.filter(p => (cat === 'All' || p.cat === cat) && (!ready || p.stock > 0) && (!s || `${p.name} ${p.what} ${p.cat} ${p.about}`.toLowerCase().includes(s)))
    if (sort === 'low') l.sort((a, b) => a.price - b.price); if (sort === 'high') l.sort((a, b) => b.price - a.price); if (sort === 'new') l.sort((a, b) => +(b.tag === 'New') - +(a.tag === 'New'))
    return l
  }, [cat, q, ready, sort])
  const themes = useMemo(() => wallThemes(list), [list])
  return (
    <Shell>
      <div className="page">
        <h1>Shop</h1>
        <div className="filters">
          <label className="searchbox"><span className="vh">Search products</span><Icon name="search" /><input ref={box} type="search" enterKeyHint="search" placeholder="Search lamps, planters, cats" value={q} onChange={e => setQ(e.target.value)} /></label>
          <button type="button" className="chip press" aria-pressed={ready} onClick={() => setReady(!ready)}>Ready to ship</button>
          <label><span className="vh">Sort by</span><select value={sort} onChange={e => setSort(e.target.value)}><option value="best">Best sellers</option><option value="new">Newest</option><option value="low">Price, low to high</option><option value="high">Price, high to low</option></select></label>
        </div>
        <div className="chips" role="group" aria-label="Categories">{cats.map(c => <button key={c} type="button" className="chip press" aria-pressed={c === cat} onClick={() => setCat(c)}>{c}</button>)}</div>
        <p className="vh" role="status">{list.length} products</p>
        {list.length ? <div className="tiles">{list.map((p, i) => <Tile key={p.slug} p={p} theme={themes[i]} eager={i < 4} />)}</div>
          : <div className="empty"><h2>Nothing like that yet</h2><p>We can still print it. Send a file or a photo and we will reply with a price.</p><L className="btn press" href="/custom">Make your own</L></div>}
      </div>
    </Shell>
  )
}
