'use client'
import { useState } from 'react'
import { L, useGo } from '@/components/L'
import { Shell } from '@/components/Shell'
import { Summary } from '@/components/Summary'
import { filled, firstProblem, okEmail, okPhone, okPin, states } from '@/lib/contact'
import { inr, settings } from '@/lib/settings'
import { product } from '@/lib/products'
import { most, place, readyIn, totals, useStore } from '@/lib/store'

export function Checkout() {
  const { bag, coupon } = useStore(), [pay, setPay] = useState<'online' | 'cod'>('online'), [err, setErr] = useState(''), go = useGo()
  const codOk = totals(bag, coupon, 'cod').total <= settings.codLimit, how = codOk ? pay : 'online', s = totals(bag, coupon, how), days = readyIn(bag)
  function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const bad = firstProblem(e.currentTarget, { email: [okEmail, 'Check your email address.'], phone: [okPhone, 'Add a 10-digit mobile number.'], name: [filled, 'Add your full name.'], pin: [okPin, 'A pincode has 6 digits, like 411001.'], address: [v => v.trim().length > 5, 'Add your house number and street.'], city: [filled, 'Add your city.'], state: [filled, 'Choose your state.'] })
    setErr(bad); if (bad) return
    if (bag.some(l => l.qty > most(product(l.slug)!, l))) return setErr('Something in your bag sold out. Open your bag to change it.')
    const d = new FormData(e.currentTarget), id = place({ total: s.total, pay: how, name: String(d.get('name')), place: `${d.get('city')} ${d.get('pin')}` })
    go('/order#' + id)
  }
  return (
    <Shell><div className="page"><h1>Checkout</h1>
      {!bag.length ? <div className="empty"><h2>Your bag is empty</h2><L className="btn press" href="/shop">Go to the shop</L></div> : (
        <div className="split">
          <form className="form" id="pay" onSubmit={submit} onChange={() => err && setErr("")} noValidate>
            <fieldset className="form"><legend className="big">Contact</legend><div className="row"><label>Email<input name="email" type="email" autoComplete="email" autoCapitalize="none" /></label><label>Mobile<input name="phone" type="tel" autoComplete="tel" /></label></div></fieldset>
            <fieldset className="form"><legend className="big">Deliver to</legend>
              <div className="row"><label>Full name<input name="name" autoComplete="name" /></label><label>Pincode<input name="pin" inputMode="numeric" maxLength={6} autoComplete="postal-code" /></label></div>
              <label>House number and street<input name="address" autoComplete="street-address" /></label>
              <div className="row"><label>City<input name="city" autoComplete="address-level2" /></label><label>State<select name="state" autoComplete="address-level1" defaultValue=""><option value="" disabled>Choose</option>{states.map(x => <option key={x}>{x}</option>)}</select></label></div>
              <label>GSTIN<input name="gstin" maxLength={15} autoCapitalize="characters" placeholder="Only for a business invoice" /></label>
            </fieldset>
            <fieldset className="form" style={{ gap: 10 }}><legend className="big">Pay</legend>
              <label className="pay"><input type="radio" name="pay" checked={how === 'online'} onChange={() => setPay('online')} /><span><b>Pay online, {settings.prepaidOff}% off</b>UPI, cards or net banking through Razorpay</span></label>
              <label className="pay"><input type="radio" name="pay" checked={how === 'cod'} disabled={!codOk} onChange={() => setPay('cod')} /><span><b>Cash on delivery</b>{codOk ? 'We confirm on WhatsApp before we print' : `Available up to ${inr(settings.codLimit)}`}</span></label>
            </fieldset>
            <p className="note">This is a preview. No payment is taken and your details stay in this browser.</p>
          </form>
          <Summary pay={how}>{err && <p className="err" role="alert" style={{ marginTop: 14 }}>{err}</p>}<button className="btn full press" form="pay">{how === 'online' ? `Pay ${inr(s.total)}` : 'Place order'}</button><p className="soft" style={{ marginTop: 14 }}>Leaves us in {days === 1 ? '1 day' : `about ${days} days`}. <L className="link" href="/help#returns">Returns</L></p></Summary>
        </div>
      )}
    </div></Shell>
  )
}
