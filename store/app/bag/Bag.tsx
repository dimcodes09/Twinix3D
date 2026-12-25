'use client'
import { Icon } from '@/components/Icon'
import { L } from '@/components/L'
import { Shell } from '@/components/Shell'
import { Shot } from '@/components/Shot'
import { Summary } from '@/components/Summary'
import { colour } from '@/lib/colours'
import { product, themeOf, vars } from '@/lib/products'
import { inr } from '@/lib/settings'
import { MAX, priceOf, setQty, useStore } from '@/lib/store'
export function Bag() {
  const { bag } = useStore()
  return (
    <Shell><div className="page"><h1>Your bag</h1>
      {!bag.length ? <div className="empty"><h2>Nothing in here yet</h2><p>Pick something and choose its colour.</p><L className="btn press" href="/shop">Go to the shop</L></div> : (
        <div className="split">
          <ul>{bag.map(l => { const p = product(l.slug)!; return (
            <li className="bagline" key={l.slug + l.colour + l.size} style={vars(themeOf(p, l.colour))}>
              <L href={`/product/${p.slug}#${l.colour}`} aria-label={p.name}><Shot p={p} colour={l.colour} eager /></L>
              <div><h3>{p.name}</h3><p>{colour(l.colour).name}, {p.sizes[l.size].name.toLowerCase()}</p><p className="soft">{inr(priceOf(p, l.size))} each</p></div>
              <div className="end"><strong className="num">{inr(priceOf(p, l.size) * l.qty)}</strong>
                <div className="qty"><button type="button" aria-label={l.qty === 1 ? `Remove ${p.name}` : 'One less'} onClick={() => setQty(l, l.qty - 1)}><Icon name={l.qty === 1 ? 'close' : 'minus'} /></button><b>{l.qty}</b><button type="button" aria-label="One more" disabled={l.qty >= MAX} onClick={() => setQty(l, l.qty + 1)}><Icon name="plus" /></button></div></div>
            </li>) })}</ul>
          <Summary pay="online"><L className="btn full press" href="/checkout">Checkout</L></Summary>
        </div>
      )}
    </div></Shell>
  )
}
