'use client'
import { useEffect, useState } from 'react'
import { findOrder } from '@/app/checkout/actions'
import { L } from '@/components/L'
import { Shell } from '@/components/Shell'
import { Shot } from '@/components/Shot'
import { Sweep } from '@/components/Sweep'
import { colour, lineColour } from '@/lib/colours'
import { material } from '@/lib/materials'
import { lookOf, refOf, stepOf } from '@/lib/orders'
import { themeOf, vars } from '@/lib/products'
import { day, stages } from '@/lib/sample'
import { inr } from '@/lib/settings'
import { finish, useStore } from '@/lib/store'
import { useOrder } from '@/lib/use-order'

const say = ['We have your order. Printing starts soon.', 'Your piece is growing layer by layer.', 'Checked by hand and boxed.', 'With the courier. The tracking link comes here and by email.', 'It is with you. Tell us how it looks.']
const grown = [6, 58, 100, 100, 100], WAIT = 12
export function Track() {
  const { orders, now } = useStore(), { o, at, down, show, retry } = useOrder(), [err, setErr] = useState(''), [busy, setBusy] = useState(false), [peek, setPeek] = useState<number | null>(null), [asked, setAsked] = useState(0)
  useEffect(() => { setPeek(null); setAsked(0) }, [at])
  // paid a moment ago, but the bank has not told us yet: look again for a minute
  useEffect(() => { if (o?.status !== 'unpaid' || asked >= WAIT || !at.includes('.')) return; const t = setTimeout(() => { setAsked(asked + 1); retry() }, asked < 4 ? 2500 : 6000); return () => clearTimeout(t) }, [o, asked])
  useEffect(() => { if (now?.no && o?.no === now.no && !['unpaid', 'expired'].includes(o.status)) finish(now) }, [o, now])
  if (down) return <Shell><div className="page"><div className="empty"><h2>We could not load your order</h2><p>Check your internet and try again.</p><button type="button" className="btn press" onClick={retry}>Try again</button></div></div></Shell>
  if (o === undefined) return <Shell><div className="page"><h1 className="vh">Your order</h1><p className="waiting" role="status">Getting your order</p></div></Shell>
  if (!o) {
    const mine = [...(now?.no ? [{ no: now.no, key: now.key }] : []), ...orders]
    return (
      <Shell><div className="page"><form className="form centre" noValidate onSubmit={async e => { e.preventDefault(); if (busy) return; const d = new FormData(e.currentTarget), no = String(d.get('no')).trim().toUpperCase(); if (no === 'TX1038') { location.hash = no; return } setBusy(true); setErr(''); const r = await findOrder(no, String(d.get('contact'))).catch(() => ({ error: 'We could not reach the shop. Check your internet and try again.', order: undefined })); setBusy(false); if (r.order) show(r.order); else setErr(r.error!) }}>
        <h1>Track an order</h1>{at && <p className="note">That link does not open an order here. Look it up instead.</p>}
        <label>Order number<input name="no" placeholder="TX2001" autoCapitalize="characters" autoComplete="off" /></label><label>Email or mobile you ordered with<input name="contact" autoCapitalize="none" autoComplete="email" /></label>{err && <p className="err" role="alert">{err}</p>}<button className="btn press" aria-busy={busy}>Track it</button>
        {mine.length > 0 && <p>Ordered here: {mine.slice(0, 6).map((m, i) => <span key={m.no}>{i > 0 && ', '}<a className="link" href={'#' + refOf(m.no, m.key)}>{m.no}</a></span>)}</p>}
        <p className="soft">Or see the sample order <a className="link" href="#TX1038">TX1038</a>.</p>
      </form></div></Shell>
    )
  }
  const real = stepOf(o.status), step = peek ?? real, l = o.lines[0], p = lookOf(l), t = themeOf(p, l.colour), wait = o.status === 'unpaid', dead = ['expired', 'cancelled', 'returned'].includes(o.status), open = o.sample || at.startsWith(o.no)
  const title = wait ? asked < WAIT ? 'Checking your payment.' : 'Not paid yet.' : o.status === 'expired' ? 'This order was not paid.' : o.status === 'cancelled' ? 'Cancelled.' : o.status === 'returned' ? 'Returned.' : step === 0 && !o.sample ? 'Thank you. It is ours to make now.' : step === 4 ? 'Delivered.' : step === 1 ? 'Printing now.' : step === 0 ? 'Order confirmed.' : stages[step] + '.'
  return (
    <Shell over tint={vars(t)}>
      <div className="track" style={{ ...vars(t), '--fil': lineColour(colour(l.colour).hex) } as React.CSSProperties}>
        <div className="show"><Sweep bg={t.bg} /><div className="rising"><Shot p={p} colour={l.colour} eager />{!wait && !dead && <Shot key={step} p={p} colour={l.colour} eager className="now" />}</div><style>{`.rising{--left:${100 - (14 + grown[step] * .76)}%}`}</style></div>
        <section>
          <h1>{title}</h1>
          <p style={{ marginTop: 18 }}>Order <b>{o.no}</b>, {day(o.at)}. {o.paid ? `${inr(o.total)} paid online.` : dead ? '' : o.pay === 'cod' ? `Pay ${inr(o.total)} on delivery.` : `${inr(o.total)} to pay.`}</p>
          {wait && <p className="note" role="status" style={{ marginTop: 24 }}>{asked < WAIT ? 'This usually takes a few seconds. You can leave this page open.' : 'If you paid, this page shows it as soon as your bank tells us. If you did not, go back to checkout. Your bag is still there.'}</p>}
          {o.status === 'expired' && <p className="note" style={{ marginTop: 24 }}>Nothing was charged that we know of. If money did leave your account, it shows here once the bank tells us.</p>}
          {o.status === 'new' && <p className="note" style={{ marginTop: 24 }}>We contact you to confirm before we print.</p>}
          {!wait && !dead && <ol className="steps">{stages.map((s, i) => <li key={s} className={(i <= step ? 'done ' : '') + (i < step ? 'past' : '')} aria-current={i === step ? 'step' : undefined}><span><b>{i === 0 && o.status === 'new' ? 'Received' : s}</b>{i === step && (step === 0 && !o.sample ? `We have your order. It leaves us in ${o.days === 1 ? '1 day' : `about ${o.days} days`}.` : say[i])}</span></li>)}</ol>}
          <ul className="stack" style={{ marginTop: 28 }}>{o.lines.map((x, i) => <li key={i}>{x.qty} × <b>{x.name}</b>, {colour(x.colour).name}, {x.sizeName.toLowerCase()}, {material(x.mat).name}</li>)}</ul>
          <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', marginTop: 30, ['--ink' as string]: '#1c1420', ['--on' as string]: '#fff' }}>{wait || o.status === 'expired' ? <L className="btn press" href="/checkout">Go to checkout</L> : open && !dead && <L className="btn press" href={'/invoice#' + at}>Invoice</L>}{real === 0 && !wait && !dead ? <L className="btn line press" href="/help#returns">Cancel order</L> : <L className="btn line press" href="/help#contact">Get help</L>}</div>
          {o.sample && <p className="note" style={{ marginTop: 30 }}>Sample order: <button type="button" className="link" onClick={() => setPeek((step + 1) % 5)}>show the next stage</button></p>}
        </section>
      </div>
    </Shell>
  )
}
