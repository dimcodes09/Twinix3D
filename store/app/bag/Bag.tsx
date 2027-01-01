'use client'
import { Icon } from '@/components/Icon'
import { L } from '@/components/L'
import { Shell } from '@/components/Shell'
import { Shot } from '@/components/Shot'
import { Summary } from '@/components/Summary'
import { Unfinished } from '@/components/Unfinished'
import { Wa, wish } from '@/components/Wa'
import { colour } from '@/lib/colours'
import { material } from '@/lib/materials'
import { product, themeOf, vars } from '@/lib/products'
import { inr, settings } from '@/lib/settings'
import { most, priceOf, setQty, totals, useStore } from '@/lib/store'
export function Bag({ online }: { online: boolean }) {
  const { bag, coupon } = useStore(), pay = online ? 'online' : 'cod', s = totals(bag, coupon, pay), wa = !online && !!settings.whatsapp, far = wa && s.total > settings.codLimit /* too much for cash: only WhatsApp is left */, short = bag.some(l => l.qty > most(product(l.slug)!, l))
  return (
    <Shell><div className="page"><h1>Your bag</h1><Unfinished />
      {!bag.length ? <div className="empty"><h2>Nothing in here yet</h2><p>Pick something and choose its colour.</p><L className="btn press" href="/shop">Go to the shop</L></div> : (
        <div className="split">
          <ul>{bag.map(l => { const p = product(l.slug)!; return (
            <li className="bagline" key={l.slug + l.colour + l.size + l.mat} style={vars(themeOf(p, l.colour))}>
              <L href={`/product/${p.slug}#${l.colour}`} aria-label={p.name}><Shot p={p} colour={l.colour} eager /></L>
              <div><h3>{p.name}</h3><p>{colour(l.colour).name}, {p.sizes[l.size].name.toLowerCase()}, {material(l.mat).name}</p><p className="soft">{inr(priceOf(p, l))} each</p>{l.qty > most(p, l) && <p className="err">{most(p, l) ? `Only ${most(p, l)} left. Lower the number to go on.` : 'Sold out. Remove it to go on.'}</p>}</div>
              <div className="end"><strong className="num">{inr(priceOf(p, l) * l.qty)}</strong>
                <div className="qty"><button type="button" aria-label={l.qty === 1 ? `Remove ${p.name}` : 'One less'} onClick={() => setQty(l, l.qty - 1)}><Icon name={l.qty === 1 ? 'close' : 'minus'} /></button><b>{l.qty}</b><button type="button" aria-label="One more" disabled={l.qty >= most(p, l)} onClick={() => setQty(l, l.qty + 1)}><Icon name="plus" /></button></div></div>
            </li>) })}</ul>
          <Summary pay={pay}>{short ? <p className="err" style={{ marginTop: 14 }}>Something in your bag sold out. Change it to go on.</p> : <>{!far && <L className="btn full press" href="/checkout">{wa ? 'Cash on delivery' : 'Checkout'}</L>}{wa && <div className="orwa"><Wa line={!far} text={wish(bag, s.total, s.off ? [`Coupon ${coupon!.code}: −${inr(s.off)}`] : [])} /><p className="soft">{far ? `Paying online opens soon, and cash on delivery works up to ${inr(settings.codLimit)}. Message us your order and we agree how you pay.` : 'Paying online opens soon. On WhatsApp we agree how you pay.'}</p></div>}</>}</Summary>
        </div>
      )}
    </div></Shell>
  )
}
