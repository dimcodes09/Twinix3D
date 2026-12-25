'use client'
import { useEffect, useRef, useState } from 'react'
import { Icon } from '@/components/Icon'
import { L } from '@/components/L'
import { Shell } from '@/components/Shell'
import { Shot } from '@/components/Shot'
import { Spools } from '@/components/Spools'
import { Sweep, Word } from '@/components/Sweep'
import { Tile } from '@/components/Tile'
import { Toast } from '@/components/Toast'
import { Viewer, type ViewerApi } from '@/components/Viewer'
import { colour, colours } from '@/lib/colours'
import { products, themeOf, vars, wallThemes, type Product } from '@/lib/products'
import { inr, settings } from '@/lib/settings'
import { add, MAX, priceOf, toggleWish, useStore } from '@/lib/store'

export function ProductPage({ p }: { p: Product }) {
  const [c, setC] = useState(p.colour), [size, setSize] = useState(0), [qty, setQty] = useState(1), [n, setN] = useState(0), [on, setOn] = useState(false), [pin, setPin] = useState(''), [place, setPlace] = useState('')
  const view = useRef<ViewerApi>(null), now = useRef(c), { wish } = useStore(), t = themeOf(p, c), saved = wish.includes(p.slug)
  const more = [...products.filter(x => x.cat === p.cat && x !== p), ...products.filter(x => x.cat !== p.cat)].slice(0, 4), moreThemes = wallThemes(more)
  const instant = p.stock >= qty && c === p.colour && size === 0, price = priceOf(p, size)
  const paint = (id: string) => { now.current = id; setC(id); view.current?.colour(colour(id).hex); history.replaceState(history.state, '', id === p.colour ? '#' : '#' + id) }
  useEffect(() => { const h = location.hash.slice(1); if (colours.some(x => x.id === h)) { now.current = h; setC(h); view.current?.colour(colour(h).hex) } }, [])
  const check = (e: React.FormEvent) => { e.preventDefault(); setPlace(/^[1-9]\d{5}$/.test(pin) ? pin : 'bad') }
  const days = instant ? [3, 6] : [p.days + 3, p.days + 7]

  return (
    <Shell over tint={vars(t)} className="on-pdp">
      <div className="pdp" style={vars(t)}>
        <div className="show">
          <Sweep bg={t.bg} /><Word text={p.name} />
          {!on && <Shot p={p} colour={c} eager />}
          <Viewer label={`${p.name} in ${colour(c).name}. Drag to turn it.`} onReady={async v => {
            view.current = v
            const { shapeOf } = await import('@/lib/three/kit.js')
            try { const g = await shapeOf(p); if (view.current !== v) return; v.show(g, { colour: colour(now.current).hex, lamp: p.light, leaves: p.plant }); setOn(true) } catch { /* picture stays */ }
          }} />
          {on && <p className="hint">Drag to turn</p>}
        </div>
        <div className="buy">
          <div><h2>{p.what}</h2><p className="soft" style={{ marginTop: 12 }}>{p.about}</p></div>
          <p className="price">{inr(price)}{p.was && size === 0 && <><s>{inr(p.was)}</s><em>{inr(p.was - p.price)} off</em></>}</p>
          <Spools value={c} onChange={paint} />
          <fieldset className="opts"><legend>Size: <b>{p.sizes[size].mm / 10} cm tall</b></legend>{p.sizes.map((s, i) => <button key={s.name} type="button" className="opt press" aria-pressed={i === size} onClick={() => setSize(i)}>{s.name}<small>{s.mm / 10} cm, {inr(p.price + s.add)}</small></button>)}</fieldset>
          <div className="when">
            <p><b>{instant ? 'Ready to ship.' : 'Printed for you.'}</b> {instant ? `${p.stock} in stock in ${colour(c).name}.` : `This colour and size take about ${p.days} days to print.`}</p>
            <form onSubmit={check}><label className="vh" htmlFor="pin">Pincode</label><input id="pin" inputMode="numeric" autoComplete="postal-code" maxLength={6} placeholder="Your pincode" value={pin} onChange={e => { setPin(e.target.value.replace(/\D/g, '')); setPlace('') }} /><button className="btn press">Check</button></form>
            <p role="status" className={place === 'bad' ? 'err' : ''}>{place === 'bad' ? 'A pincode has 6 digits, like 411001.' : place ? `Reaches ${place} in about ${days[0]} to ${days[1]} days. Example until Shiprocket is connected.` : ''}</p>
          </div>
          <div className="addrow">
            <div className="qty"><button type="button" aria-label="One less" disabled={qty < 2} onClick={() => setQty(qty - 1)}><Icon name="minus" /></button><b aria-live="polite">{qty}</b><button type="button" aria-label="One more" disabled={qty >= MAX} onClick={() => setQty(qty + 1)}><Icon name="plus" /></button></div>
            <button type="button" className="btn press" style={{ '--ink': '#1c1420', '--on': '#fff' } as React.CSSProperties} onClick={() => { add({ slug: p.slug, colour: c, size, qty }); setN(n + 1) }}>Add to bag</button>
            <button type="button" className="round" aria-pressed={saved} aria-label={saved ? 'Remove from wishlist' : 'Save to wishlist'} onClick={() => toggleWish(p.slug)} style={{ width: 56, height: 56 }}><Icon name="heart" fill={saved} /></button>
          </div>
          <div>
            <details open><summary>Details</summary><div>PLA, a plant-based plastic. About {p.grams} g and {p.hours} hours of printing at the regular size. Fine lines from the printer are part of the look. Keep it away from heat above 50°C, such as a car dashboard in summer.</div></details>
            <details><summary>Delivery and returns</summary><div>Free delivery from {inr(settings.freeShippingFrom)}, otherwise {inr(settings.shipping)}. Cash on delivery up to {inr(settings.codLimit)}. If it arrives damaged, send a photo and we replace it. <L className="link" href="/help#returns">Full rules</L></div></details>
            <details><summary>Reviews</summary><div>No reviews yet. Only people who bought this can write one.</div></details>
          </div>
          <p>Need 20 or more? <L className="link" href={`/bulk#${p.slug}`}>Get a bulk price</L></p>
        </div>
      </div>
      <section className="also"><h2>More to print</h2><div className="tiles">{more.map((x, i) => <Tile key={x.slug} p={x} theme={moreThemes[i]} />)}</div></section>
      <Toast n={n} />
    </Shell>
  )
}
