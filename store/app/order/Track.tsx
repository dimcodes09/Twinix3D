'use client'
import { useEffect, useRef, useState } from 'react'
import { findOrder } from '@/app/checkout/actions'
import { L, useGo } from '@/components/L'
import { Shell } from '@/components/Shell'
import { Shot } from '@/components/Shot'
import { Sweep } from '@/components/Sweep'
import { CancelOrder, MoneyBack, Returns } from '@/components/AfterOrder'
import { ReviewForm } from '@/components/ReviewForm'
import { colour, lineColour } from '@/lib/colours'
import { courierName, own, tracking } from '@/lib/courier'
import { material } from '@/lib/materials'
import { lookOf, refOf, stepOf, type OrderView } from '@/lib/orders'
import { themeOf, vars } from '@/lib/products'
import { okRq } from '@/lib/requests'
import { stages } from '@/lib/sample'
import { inr, isPreview } from '@/lib/settings'
import { finish, forget, useStore } from '@/lib/store'
import { useOrder } from '@/lib/use-order'
import { day, timeOf } from '@/lib/when'

const say = ['We have your order. Printing starts soon.', 'Your piece is growing layer by layer.', 'Checked by hand and boxed.', 'With the courier. The tracking link comes here and by email.', 'It is with you.']
const grown = [6, 58, 100, 100, 100], WAIT = 12, ids = ['confirmed', 'printing', 'packed', 'shipped', 'delivered']
const when = (t: string) => timeOf(t)
/* the name a review is shown under: Asha Kumar becomes Asha K. */
const by = (n: string) => { const w = n.trim().split(/\s+/); return w[0].slice(0, 30) + (w.length > 1 ? ` ${w.at(-1)![0].toUpperCase()}.` : '') }
function Parcel({ o }: { o: OrderView }) {
  const [copied, setCopied] = useState(false), find = tracking(o.courier, o.tracking)
  if (!o.courier || o.courier === own) return null
  return <div className="card parcel"><p>{o.status === 'delivered' ? 'Came' : 'On its way'} with <b>{courierName(o.courier)}</b></p>{o.tracking && <p className="numrow"><b className="num">{o.tracking}</b><button type="button" className="link" onClick={() => navigator.clipboard.writeText(o.tracking!).then(() => { setCopied(true); setTimeout(() => setCopied(false), 2500) }, () => {})}>{copied ? 'Copied' : 'Copy'}</button></p>}{o.scan && o.status === 'shipped' && <p className="soft">Last seen{o.scan.place && ` in ${o.scan.place}`} on {when(o.scan.at)}: {o.scan.say}</p>}{find && o.status === 'shipped' && <><a className="btn press" href={find.url} target="_blank" rel="noreferrer">Track at {o.courier.split(' via ').at(-1)}</a>{!find.fills && <p className="soft">Paste the number there.</p>}</>}</div>
}
export function Track() {
  const { orders, asks, now } = useStore(), go = useGo(), { o, at, down, show, retry } = useOrder(), [err, setErr] = useState(''), [busy, setBusy] = useState(false), [peek, setPeek] = useState<number | null>(null), [asked, setAsked] = useState(0)
  const [why, setWhy] = useState(''), top = useRef<HTMLHeadingElement>(null), note = useRef<HTMLParagraphElement>(null), moved = useRef(false)
  useEffect(() => { setPeek(null); setAsked(0); setWhy('') }, [at])
  // the box with the button is gone after cancelling, or when it was too late: the keyboard goes on from what happened
  useEffect(() => { if (moved.current) { moved.current = false; (note.current ?? top.current)?.focus() } }, [o])
  // paid a moment ago, but the bank has not told us yet: look again for a minute
  useEffect(() => { if (o?.status !== 'unpaid' || asked >= WAIT || !at.includes('.')) return; const t = setTimeout(() => { setAsked(asked + 1); retry() }, asked < 4 ? 2500 : 6000); return () => clearTimeout(t) }, [o, asked])
  useEffect(() => { if (now?.no && o?.no === now.no && !['unpaid', 'expired'].includes(o.status)) finish(now) }, [o, now])
  if (down && !o) return <Shell><div className="page"><h1 className="vh">Your order</h1><div className="empty"><h2>We could not load your order</h2><p>Check your internet and try again.</p><button type="button" className="btn press" onClick={retry}>Try again</button></div></div></Shell>
  if (o === undefined) return <Shell><div className="page"><h1 className="vh">Your order</h1><p className="waiting" role="status">Getting your order</p></div></Shell>
  if (!o) {
    const mine = [...(now?.no ? [{ no: now.no, key: now.key }] : []), ...orders]
    return (
      <Shell><div className="page"><form className="form centre" noValidate onSubmit={async e => { e.preventDefault(); if (busy) return; const d = new FormData(e.currentTarget), no = String(d.get('no')).trim().toUpperCase(); if (isPreview && no === 'TX1038') { location.hash = no; return } if (okRq(no)) return go('/request#' + refOf(no, asks.find(a => a.no === no)?.key)); setBusy(true); setErr(''); const r = await findOrder(no, String(d.get('contact'))).catch(() => ({ error: 'We could not reach the shop. Check your internet and try again.', order: undefined })); setBusy(false); if (r.order) show(r.order); else setErr(r.error!) }}>
        <h1>Track an order</h1>{at && <p className="note">That link does not open an order here. Look it up instead.</p>}
        <label>Order number<input name="no" placeholder="TX2001" autoCapitalize="characters" autoComplete="off" /></label><label>Email or mobile you ordered with<input name="contact" autoCapitalize="none" autoComplete="email" /></label>{err && <p className="err" role="alert">{err}</p>}<button className="btn press" aria-busy={busy}>Track it</button>
        {mine.length > 0 && <p>Ordered here: {mine.slice(0, 6).map((m, i) => <span key={m.no}>{i > 0 && ', '}<a className="link" href={'#' + refOf(m.no, m.key)}>{m.no}</a></span>)}. <button type="button" className="link" onClick={forget}>Forget them on this device</button></p>}
        <p>Asked for a price? <L className="link" href="/request">See your request</L></p>
        {isPreview && <p className="soft">Or see the sample order <a className="link" href="#TX1038">TX1038</a>.</p>}
      </form></div></Shell>
    )
  }
  const real = stepOf(o.status), step = peek ?? real, l = o.lines[0], p = lookOf(l), t = themeOf(p, l.colour), wait = o.status === 'unpaid', dead = ['expired', 'cancelled', 'returned'].includes(o.status), open = o.sample || at.startsWith(o.no)
  const time = (s: string) => o.steps?.findLast(x => x.status === s || (s === 'confirmed' && o.status === 'new' && x.status === 'new'))?.at, flat = !o.sample && real > 1 && !time('printing') // came from the shelf: nothing was printed
  const more = [o.invoice && 'see the invoice', o.status === 'delivered' && o.lines.some(l => !l.gone) && 'write a review', o.status === 'delivered' && 'return something', (o.status === 'new' || o.status === 'confirmed') && 'cancel this order'].filter(x => !!x)
  const pieces = o.lines.filter((x, i) => o.lines.findIndex(y => y.slug === x.slug) === i && !x.gone)
  const title = wait ? asked < WAIT ? 'Checking your payment.' : 'Not paid yet.' : o.status === 'expired' ? 'This order was not paid.' : o.status === 'cancelled' ? 'Cancelled.' : o.status === 'returned' ? 'It came back to us.' : step === 0 && !o.sample ? o.status === 'new' ? 'Thank you. We have your order.' : 'Thank you. It is ours to make now.' : step === 4 ? 'Delivered.' : step === 1 ? 'Printing now.' : step === 0 ? 'Order confirmed.' : stages[step] + '.'
  return (
    <Shell over tint={vars(t)}>
      <div className="track" style={{ ...vars(t), '--fil': lineColour(colour(l.colour).hex) } as React.CSSProperties}>
        <div className="show"><Sweep bg={t.bg} /><div className="rising"><Shot p={p} colour={l.colour} eager />{!wait && !dead && <Shot key={step} p={p} colour={l.colour} eager className="now" />}</div><style>{`.rising{--left:${100 - (14 + grown[step] * .76)}%}`}</style></div>
        <section>
          <h1 ref={top} tabIndex={-1}>{title}</h1>
          <p style={{ marginTop: 18 }}>Order <b>{o.no}</b>{o.asked && `, from your request ${o.asked}`}, {day(o.at)}. {o.paid ? `${inr(o.total)} paid online.` : dead ? '' : o.pay === 'cod' ? o.status === 'delivered' ? `${inr(o.total)}, cash on delivery.` : `Pay ${inr(o.total)} on delivery.` : `${inr(o.total)} to pay.`}</p>
          {why && <p className="note" role="alert" ref={note} tabIndex={-1} style={{ marginTop: 24 }}>{why}</p>}
          {wait && <p className="note" role="status" style={{ marginTop: 24 }}>{asked < WAIT ? 'This usually takes a few seconds. You can leave this page open.' : 'If you paid, this page shows it as soon as your bank tells us. If you did not, ' + (o.asked ? 'go back to your request. The price is still there.' : 'go back to checkout. Your bag is still there.')}</p>}
          {o.status === 'expired' && <p className="note" style={{ marginTop: 24 }}>Nothing was charged that we know of. If money did leave your account, it shows here once the bank tells us.</p>}
          {o.status === 'new' && <p className="note" style={{ marginTop: 24 }}>We contact you to confirm before we print.</p>}
          <MoneyBack o={o} />
          {!wait && !dead && <ol className="steps">{stages.map((s, i) => flat && i === 1 ? null : <li key={s} className={(i <= step ? 'done ' : '') + (i < step ? 'past' : '')} aria-current={i === step ? 'step' : undefined}><span><b>{i === 0 && o.status === 'new' ? 'Received' : s}</b>{i === step && (step === 0 && !o.sample ? `We have your order. It leaves us in ${o.days === 1 ? '1 day' : `about ${o.days} days`}.` : i === 3 && o.courier === own ? 'We bring it to you ourselves.' : i === 3 && !o.sample ? 'With the courier.' : i === 4 && pieces.length ? 'It is with you. Tell us how it looks.' : say[i])}{i <= real && time(ids[i]) && <small className="soft">{when(time(ids[i])!)}</small>}</span></li>)}</ol>}
          {(o.status === 'shipped' || o.status === 'delivered') && <Parcel o={o} />}
          {!open && more.length > 0 && <p className="soft" style={{ marginTop: 24 }}>To {more.length > 1 ? `${more.slice(0, -1).join(', ')} or ${more.at(-1)}` : more[0]}, open the link in our email.</p>}
          {o.status === 'delivered' && open && !o.sample && pieces.length > 0 && <div style={{ marginTop: 28 }}><h2 className="big">Your review</h2>{pieces.map(l => <ReviewForm key={l.slug} no={o.no} secret={at.split('.')[1]} line={l} said={o.reviews?.find(r => r.slug === l.slug)} by={by(o.name)} />)}</div>}
          {open && !o.sample && <Returns o={o} secret={at.split('.')[1]} onNow={show} />}
          <ul className="stack" style={{ marginTop: 28 }}>{o.lines.map((x, i) => <li key={i}>{x.qty} × <b>{x.name}</b>, {colour(x.colour).name}, {x.sizeName.toLowerCase()}, {material(x.mat).name}</li>)}</ul>
          {!o.sample && <dl className="num sums">{([['Items', o.items], [`Coupon ${o.coupon}`, -o.couponOff], ['Paying online', -o.prepaidOff]] as const).filter(x => x[1]).map(([a, b]) => <div key={a}><dt>{a}</dt><dd>{b < 0 ? '−' : ''}{inr(Math.abs(b))}</dd></div>)}<div><dt>Delivery</dt><dd>{o.shipping ? inr(o.shipping) : 'Free'}</dd></div><div className="tot"><dt>Total</dt><dd>{inr(o.total)}</dd></div></dl>}
          <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', marginTop: 30, ['--ink' as string]: '#1c1420', ['--on' as string]: '#fff' }}>{wait || o.status === 'expired' ? o.asked ? <L className="btn press" href={'/request#' + refOf(o.asked, asks.find(a => a.no === o.asked)?.key)}>Go to your request</L> : <L className="btn press" href="/checkout">Go to checkout</L> : open && o.invoice && <L className="btn press" href={'/invoice#' + at}>{o.credits?.length ? 'Invoice and credit note' : 'Invoice'}</L>}{open && o.mayCancel && !o.sample ? <CancelOrder o={o} secret={at.split('.')[1]} onNow={(x, late = '') => { setWhy(late); moved.current = true; show(x) }} /> : <L className="btn line press" href="/help#contact">Get help</L>}</div>
          {o.sample && <p className="note" style={{ marginTop: 30 }}>Sample order: <button type="button" className="link" onClick={() => setPeek((step + 1) % 5)}>show the next stage</button></p>}
        </section>
      </div>
    </Shell>
  )
}
