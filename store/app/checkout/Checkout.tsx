'use client'
import { useRef, useState } from 'react'
import { Address, addressRules, TryNote } from '@/components/Address'
import { Hush, useBack, Wrong } from '@/components/Form'
import { L, useGo } from '@/components/L'
import { Robot, type RobotApi } from '@/components/Robot'
import { Shell } from '@/components/Shell'
import { Summary } from '@/components/Summary'
import { Unfinished } from '@/components/Unfinished'
import { Wa, wish } from '@/components/Wa'
import { firstProblem, okEmail, okPhone } from '@/lib/contact'
import { refOf } from '@/lib/orders'
import { payIn } from '@/lib/razorpay-window'
import { inr, onlyIn, settings } from '@/lib/settings'
import { product } from '@/lib/products'
import { begin, finish, most, numbered, readyIn, setCoupon, totals, useStore } from '@/lib/store'
import { confirmPayment, placeOrder, type Ask } from './actions'

const NET = 'We could not reach the shop. Check your internet and press the button again. You cannot order twice by mistake.'
type Me = Record<'email' | 'name' | 'phone' | 'line' | 'city' | 'state' | 'pin', string>
export function Checkout({ me, online, practice }: { me: Me; online: boolean; practice: boolean }) {
  const { bag, coupon } = useStore(), [want, setWant] = useState<'online' | 'cod'>(online ? 'online' : 'cod'), [err, setErr] = useState(''), [busy, setBusy] = useState(''), [before, setBefore] = useState(''), lock = useRef(false), robot = useRef<RobotApi>(null), button = useBack(!!busy), go = useGo()
  const cod = totals(bag, coupon, 'cod').total <= settings.codLimit, pay = want === 'cod' && !cod && online ? 'online' : want, s = totals(bag, coupon, pay), days = readyIn(bag), stuck = pay === 'cod' ? !cod : !online, home = onlyIn(settings), wa = !online && !!settings.whatsapp

  async function order(d: FormData) {
    const v = (k: string) => String(d.get(k) ?? ''), ask = async (key: string, prev?: string): Promise<Ask> => ({ key, prev, robot: await robot.current?.token() ?? '', lines: bag, coupon: s.off ? coupon!.code : '', pay, total: s.total, to: { email: v('email'), phone: v('phone'), name: v('name'), line: v('address'), city: v('city'), state: v('state'), pin: v('pin'), gstin: v('gstin') } })
    let key = begin().key, r = await placeOrder(await ask(key))
    if (r.again) { const prev = key; key = begin(true).key; r = await placeOrder(await ask(key, prev)); if (r.already) key = prev }
    if (r.already) { finish({ key, no: r.already, lines: [] }); setBefore(refOf(r.already, key)); return } // the bag stays, in case they do want a second one
    if (r.coupon !== undefined) setCoupon(r.coupon)
    if (r.error || !r.no) return setErr(r.error ?? NET)
    const t = { key, no: r.no, lines: bag }; numbered(t)
    if (r.pay) {
      setBusy('Waiting for your payment')
      const done = await payIn(r.pay).catch(() => undefined)
      if (done === undefined) return setErr('The payment window could not open. Nothing was charged. Check your internet, or switch off an ad blocker for this page, then try again.')
      if (!done) return setErr('Not paid yet. We keep your pieces for a few minutes, so you can press Pay again.')
      setBusy('Checking your payment')
      if (!await confirmPayment(r.no, key, done.razorpay_payment_id, done.razorpay_signature).catch(() => false)) { go('/order#' + refOf(r.no, key)); return true } // the bag stays until the money is confirmed
    }
    finish(t); go('/order#' + refOf(r.no, key)); return true
  }
  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault(); if (lock.current) return
    const bad = firstProblem(e.currentTarget, { email: [okEmail, 'Check your email address.'], phone: [okPhone, 'Add a 10-digit mobile number.'], ...addressRules(e.currentTarget, home) })
    setErr(bad); setBefore(''); if (bad) return
    if (bag.some(l => l.qty > most(product(l.slug)!, l))) return setErr('Something in your bag sold out. Open your bag to change it.')
    if (stuck) return setErr(online ? 'Choose how to pay.' : `Paying online is not switched on yet, and cash on delivery works up to ${inr(settings.codLimit)}.`)
    lock.current = true; setBusy(pay === 'online' ? 'Opening the payment window' : 'Placing your order')
    const left = await order(new FormData(e.currentTarget)).catch(() => { setErr(NET) })
    if (!left) { lock.current = false; setBusy('') }
  }
  return (
    <Shell><div className="page"><h1>Checkout</h1><Unfinished /><Robot what="checkout" ref={robot} />
      {!bag.length ? <div className="empty"><h2>{busy ? 'One moment' : 'Your bag is empty'}</h2>{!busy && <L className="btn press" href="/shop">Go to the shop</L>}</div> : (
        <div className="split">
          <form className="form" id="pay" onSubmit={submit} onChange={() => err && setErr("")} noValidate inert={!!busy}>
            <fieldset className="form"><legend className="big">Contact</legend><div className="row"><label>Email<input name="email" type="email" autoComplete="email" autoCapitalize="none" maxLength={254} defaultValue={me.email} /></label><label>Mobile<input name="phone" type="tel" autoComplete="tel" defaultValue={me.phone} /></label></div>{!me.email && <p className="soft">Have an account? <L className="link" href="/account">Sign in</L> to fill this in. You do not need one to buy.</p>}</fieldset>
            <Address me={me} home={home} />
            <fieldset className="form" style={{ gap: 10 }}><legend className="big">Pay</legend>
              <label className="pay"><input type="radio" name="pay" checked={pay === 'online'} disabled={!online} onChange={() => setWant('online')} /><span><b>Pay online{settings.prepaidOff > 0 && `, ${settings.prepaidOff}% off`}</b>{online ? 'UPI, cards or net banking through Razorpay' : 'Opens soon'}</span></label>
              <label className="pay"><input type="radio" name="pay" checked={pay === 'cod'} disabled={!cod} onChange={() => setWant('cod')} /><span><b>Cash on delivery</b>{cod ? 'We confirm on WhatsApp before we print' : `Available up to ${inr(settings.codLimit)}`}</span></label>
            </fieldset>
            <TryNote practice={practice} />
          </form>
          <Summary pay={pay}>{before && <p className="note" role="alert" style={{ marginTop: 14 }}>Your earlier order {before.split('.')[0]} did go through, so we did not make another. <L className="link" href={'/order#' + before}>See it</L>. If you want a second order too, press the button again.</p>}<Wrong say={err} /><Hush say={busy} />{!(stuck && wa) && <button className="btn full press" ref={button} form="pay" aria-busy={!!busy}>{busy || (pay === 'online' ? `Pay ${inr(s.total)}` : 'Place order')}</button>}{wa && !busy && <div className="orwa"><Wa line={!stuck} text={wish(bag, s.total, s.off ? [`Coupon ${coupon!.code}: −${inr(s.off)}`] : [])} /></div>}<p className="soft" style={{ marginTop: 14 }}>Leaves us in {days === 1 ? '1 day' : `about ${days} days`}. <L className="link" href="/help#returns">Returns</L></p></Summary>
        </div>
      )}
    </div></Shell>
  )
}
