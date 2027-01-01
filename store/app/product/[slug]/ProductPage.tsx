'use client'
import { useEffect, useRef, useState, ViewTransition } from 'react'
import { Icon } from '@/components/Icon'
import { L } from '@/components/L'
import { Shell } from '@/components/Shell'
import { Shot } from '@/components/Shot'
import { Spools } from '@/components/Spools'
import { Stars } from '@/components/Stars'
import { Sweep, Word } from '@/components/Sweep'
import { Tile } from '@/components/Tile'
import { Toast } from '@/components/Toast'
import { Viewer, type ViewerApi } from '@/components/Viewer'
import { colour, colours } from '@/lib/colours'
import { okPin, pinIn } from '@/lib/contact'
import { material, type MatId } from '@/lib/materials'
import { usePageColour } from '@/lib/page-colour'
import { catPath, firstPick, has3d, keep, products, readyQty, soldOut, themeOf, vars, wallThemes, type Pick, type Product } from '@/lib/products'
import { inr, isPreview, onlyIn, settings } from '@/lib/settings'
import type { Rating } from '@/lib/server/reviews'
import { add, most, priceOf, toggleWish, totals, useStore } from '@/lib/store'
import { Wa, wish as wishes } from '@/components/Wa'
import { monthOf } from '@/lib/when'

const cm = (mm: number) => `${mm / 10} cm`
function Reviews({ said }: { said: Rating }) {
  const [max, setMax] = useState(4)
  if (!said.many) return <div>No reviews yet. Only people who bought this can write one.</div>
  return <div><ul className="reviews">{said.list.slice(0, max).map((r, i) => <li key={i}><p><Stars n={r.stars} /></p>{r.say && <p className="said">{r.say}</p>}<p className="soft">{r.name}, {monthOf(r.at)}, in {colour(r.colour).name}</p>{r.reply && <p className="reply"><b>{settings.name}</b> {r.reply}</p>}</li>)}</ul>{said.list.length > max && <button type="button" className="link" onClick={() => setMax(max + 10)}>More reviews</button>}<p className="soft" style={{ marginTop: 14 }}>Only people whose order arrived can write one. We show good and bad ones.</p></div>
}
export function ProductPage({ p, said, online }: { p: Product; said: Rating; online: boolean }) {
  keep(p)
  const [w, setW] = useState<Pick>(() => firstPick(p)), [many, setQty] = useState(1), [n, setN] = useState(0), [full, setFull] = useState(false), [on, setOn] = useState<'' | 'on' | 'over' | 'off'>(''), [held, setHeld] = useState(false), [pin, setPin] = useState(''), [place, setPlace] = useState(''), [photo, setPhoto] = useState(0) // photo 0 = the 3D or main picture
  const view = useRef<ViewerApi>(null), now = useRef(w.colour), { wish } = useStore(), t = themeOf(p, w.colour), saved = wish.includes(p.slug), solid = has3d(p), c = w.colour; usePageColour(t.bg) // on: '' = loading, 'on' = the 3D fades in over the picture, 'over' = the picture is gone, 'off' = no 3D on this device
  const [more] = useState(() => { const all = products().filter(x => x.slug !== p.slug && !soldOut(x)); return [...all.filter(x => x.cat === p.cat), ...all.filter(x => x.cat !== p.cat)].slice(0, 4) }), moreThemes = wallThemes(more)
  const gone = soldOut(p), left = readyQty(p, w), top = Math.max(1, most(p, w)), qty = Math.min(many, top), instant = left >= qty, price = priceOf(p, w), shelfOnly = p.toOrder ? undefined : [...new Set(p.ready.filter(r => r.qty).map(r => r.colour))]
  /* pieces sold only from the shelf: a choice we do not have moves to the nearest one we do */
  const choose = (o: Partial<Pick>) => {
    let v = { ...w, ...o }
    if (!p.toOrder && !readyQty(p, v)) { const k = Object.keys(o)[0] as keyof Pick, like = p.ready.filter(r => r.qty && r[k] === v[k]), r = like.find(r => r.colour === v.colour) ?? like[0]; if (!r) return; v = { colour: r.colour, size: r.size, mat: r.mat } }
    setW(v); if (v.mat !== w.mat) view.current?.material(v.mat); if (v.colour === now.current) return
    now.current = v.colour; view.current?.colour(colour(v.colour).hex); history.replaceState(history.state, '', v.colour === p.colour ? '#' : '#' + v.colour)
  }
  useEffect(() => { const h = location.hash.slice(1); if (colours.some(x => x.id === h) && (p.toOrder || shelfOnly!.includes(h))) choose({ colour: h }) }, [])
  const check = (e: React.FormEvent) => { e.preventDefault(); setPlace(!okPin(pin) ? 'bad' : pinIn(pin, home) ? pin : 'far') }, home = onlyIn(settings)
  const days = instant ? [3, 6] : [p.days + 3, p.days + 7], main = p.shot ? 1 : 0, views = main + p.photos.length, at = (i: number) => p.photos[i - main]

  return (
    <Shell over tint={vars(t)} className="on-pdp">
      <div className="pdp" style={vars(t)}>
        <div className="show" onPointerDown={() => { if (on) setHeld(true) }}>
          <Sweep bg={t.bg} /><Word text={p.name} as="div" />
          {!(main && photo === 0) ? <span className="shot flat"><img src={at(photo) + '.webp'} alt={`${p.name}, photo ${photo + 1 - main}`} width={1200} height={1200} /></span> : on !== 'over' && <ViewTransition name={'shot-' + p.slug} share="morph" default="none"><Shot p={p} colour={c} className={on === 'on' ? 'off' : ''} onGone={() => setOn('over')} eager /></ViewTransition>}
          {solid && <Viewer wait on={on === 'on' || on === 'over'} hide={!!main && photo > 0} label={`${p.name} in ${colour(c).name}. Drag to turn it.`} onReady={async v => {
            view.current = v
            const { shapeOf } = await import('@/lib/three/kit.js')
            try { const g = await shapeOf(p); if (view.current !== v) return; v.material(w.mat); await v.show(g, { colour: colour(now.current).hex, lamp: p.light, leaves: p.plant, scan: true }); if (view.current === v) setOn('on') } catch { setOn('off') /* the picture stays */ }
          }} onFail={() => setOn('off')} />}
          {solid && !photo && on !== 'off' && <p className={'hint' + (held ? ' gone' : '')}>{on ? 'Drag to turn' : 'Loading 3D'}</p>}
          {solid && !photo && (on === 'on' || on === 'over') && <p className="ruler" aria-hidden="true"><b key={w.size}>{cm(p.sizes[w.size].mm)}</b></p>}
          {views > 1 && <div className="thumbs" role="group" aria-label="Pictures">{Array.from({ length: views }, (_, i) => <button key={i} type="button" className="press" aria-pressed={i === photo} aria-label={main && !i ? (solid ? '3D view' : 'Picture') : `Photo ${i + 1 - main}`} onClick={() => setPhoto(i)}>{main && !i ? <Shot p={p} colour={c} /> : <img src={at(i) + '.webp'} alt="" width={64} height={64} loading="lazy" />}</button>)}</div>}
        </div>
        <div className="buy">
          <div><nav className="crumbs" aria-label="You are in"><L href="/shop">Shop</L><i aria-hidden="true">/</i><L href={catPath(p.cat)}>{p.cat}</L></nav><h1><span className="vh">{p.name}, </span>{p.what}</h1>{said.many > 0 && <button type="button" className="rating" onClick={() => { const d = document.getElementById('reviews') as HTMLDetailsElement; d.open = true; d.scrollIntoView({ block: 'center' }) }}><b className="num">{said.average.toFixed(1)}</b> <span aria-hidden="true">★</span><span className="vh"> of 5 stars,</span> <span className="link">{said.many} review{said.many === 1 ? '' : 's'}</span></button>}<p className="soft" style={{ marginTop: 12 }}>{p.about}</p></div>
          <p className="price">{inr(price)}{p.was && price === p.price && <><s>{inr(p.was)}</s><em>{inr(p.was - p.price)} off</em></>}</p>
          {!gone && <Spools value={c} onChange={id => choose({ colour: id })} only={shelfOnly} />}
          <fieldset className="opts"><legend>Size: <b>{cm(p.sizes[w.size].mm)} tall</b></legend>{p.sizes.map((s, i) => <button key={i} type="button" className="opt press" aria-pressed={i === w.size} disabled={!p.toOrder && !p.ready.some(r => r.qty && r.size === i)} onClick={() => choose({ size: i })}>{s.name}<small>{cm(s.mm)}, {inr(priceOf(p, { size: i, mat: w.mat }))}</small></button>)}</fieldset>
          <fieldset className="opts"><legend>Material: <b>{material(w.mat).name}</b></legend>{p.mats.length > 1 ? p.mats.map(m => <button key={m.id} type="button" className="opt press" aria-pressed={m.id === w.mat} disabled={!p.toOrder && !p.ready.some(r => r.qty && r.mat === m.id)} onClick={() => choose({ mat: m.id as MatId })}>{material(m.id).name}<small>{material(m.id).say}{m.add ? `, +${inr(m.add)}` : ''}</small></button>) : <p className="soft">{material(w.mat).say}</p>}</fieldset>
          <div className="when">
            <p>{gone ? <><b>Sold out.</b> Save it to your wishlist, or ask us to print one for you on <L className="link" href="/custom">Make your own</L>.</> : instant ? <><b>Ready to ship.</b> {left} in stock in {colour(c).name}.</> : <><b>Printed for you.</b> This choice takes about {p.days} day{p.days === 1 ? '' : 's'} to print.</>}</p>
            {!gone && <><form onSubmit={check}><label className="vh" htmlFor="pin">Pincode</label><input id="pin" inputMode="numeric" autoComplete="postal-code" maxLength={6} placeholder="Your pincode" value={pin} onChange={e => { setPin(e.target.value.replace(/\D/g, '')); setPlace('') }} /><button className="btn press">Check</button></form>
            <p role="status" className={place === 'bad' || place === 'far' ? 'err' : ''}>{place === 'bad' ? 'A pincode has 6 digits, like 411001.' : place === 'far' ? `This pincode is not in ${home}. For now we deliver inside ${home} only.` : place ? `Reaches ${place} in about ${days[0]} to ${days[1]} days.${isPreview ? ' Example until Shiprocket is connected.' : ''}` : home ? `For now we deliver inside ${home} only.` : ''}</p></>}
          </div>
          <div className="addrow">
            {!gone && <div className="qty"><button type="button" aria-label="One less" disabled={qty < 2} onClick={() => setQty(qty - 1)}><Icon name="minus" /></button><b aria-live="polite">{qty}</b><button type="button" aria-label="One more" disabled={qty >= top} onClick={() => setQty(qty + 1)}><Icon name="plus" /></button></div>}
            <button type="button" className="btn press" disabled={gone} style={{ '--ink': '#1c1420', '--on': '#fff' } as React.CSSProperties} onClick={() => { setFull(!add({ slug: p.slug, ...w, qty })); setN(n + 1) }}>{gone ? 'Sold out' : 'Add to bag'}</button>
            <button type="button" className="round" aria-pressed={saved} aria-label={saved ? 'Remove from wishlist' : 'Save to wishlist'} onClick={() => toggleWish(p.slug)} style={{ width: 56, height: 56 }}><Icon name="heart" fill={saved} /></button>
          </div>
          {!online && !gone && settings.whatsapp && <div className="orwa"><Wa line text={wishes([{ slug: p.slug, ...w, qty }], totals([{ slug: p.slug, ...w, qty }], null, 'cod').total, place === pin && pin ? [`Pincode: ${pin}`] : [])} /><p className="soft">Paying online opens soon. Until then, message us your order, or pay cash on delivery up to {inr(settings.codLimit)}.</p></div>}
          <div>
            <details open><summary>Details</summary><div>{material(w.mat).care}{p.grams > 0 && ` About ${p.grams} g${p.hours ? ` and ${p.hours} hour${p.hours === 1 ? '' : 's'} of printing` : ''} at the ${p.sizes[0].name.toLowerCase()} size.`}</div></details>
            <details><summary>Delivery and returns</summary><div>Free delivery from {inr(settings.freeShippingFrom)}, otherwise {inr(settings.shipping)}. Cash on delivery up to {inr(settings.codLimit)}. If it arrives damaged, send a photo and we replace it. <L className="link" href="/help#returns">Full rules</L></div></details>
            <details id="reviews"><summary>Reviews{said.many > 0 && ` (${said.many})`}</summary><Reviews said={said} /></details>
          </div>
          <p>Need 20 or more? <L className="link" href={`/bulk#${p.slug}`}>Get a bulk price</L><br />Not sure about something? {settings.whatsapp ? <a className="link" href={`https://wa.me/${settings.whatsapp}?text=${encodeURIComponent(`Hi, I have a question about ${p.name} (${p.what.toLowerCase()}).`)}`}>Ask us on WhatsApp</a> : <L className="link" href="/help#contact">Ask us</L>}</p>
        </div>
      </div>
      {more.length > 0 && <section className="also"><h2>More to print</h2><div className="tiles">{more.map((x, i) => <Tile key={x.slug} p={x} theme={moreThemes[i]} late />)}</div></section>}
      <Toast n={n} full={full} />
    </Shell>
  )
}
