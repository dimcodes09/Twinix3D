'use client'
import { useState } from 'react'
import { checkCoupon } from '@/app/checkout/actions'
import { inr, settings } from '@/lib/settings'
import { setCoupon, totals, useStore } from '@/lib/store'
export function Summary({ pay, children }: { pay: 'online' | 'cod'; children?: React.ReactNode }) {
  const { bag, coupon } = useStore(), s = totals(bag, coupon, pay), [code, setCode] = useState(''), [msg, setMsg] = useState(''), [busy, setBusy] = useState(false), left = settings.freeShippingFrom - (s.items - s.off)
  async function apply(e: React.FormEvent) {
    e.preventDefault(); const k = code.trim(); if (busy) return; if (!k) return setMsg('Type a code first.')
    setBusy(true); const r = await checkCoupon(k).catch(() => ({ error: 'We could not reach the shop. Check your internet and try again.', coupon: undefined })); setBusy(false)
    if (r.coupon) { setCoupon(r.coupon); setCode(''); setMsg('') } else setMsg(r.error!)
  }
  return (
    <aside className="sum">
      <h2 className="big">Total</h2>
      {coupon ? <><p><b>{coupon.code}</b> added, {coupon.off}% off. <button type="button" className="link" onClick={() => setCoupon(null)}>Remove</button></p>{s.items < coupon.min && <p className="soft">It works from {inr(coupon.min)}. Add {inr(coupon.min - s.items)} more.</p>}</> : (
        <form onSubmit={apply}>
          <div className="coupon"><label className="vh" htmlFor="code">Coupon code</label><input id="code" value={code} maxLength={16} onChange={e => { setCode(e.target.value); setMsg('') }} placeholder="Coupon code" autoCapitalize="characters" autoComplete="off" /><button className="btn press" aria-busy={busy} style={{ margin: 0, padding: '10px 20px' }}>Apply</button></div>
          {msg && <p className="err" role="alert">{msg}</p>}
        </form>
      )}
      <dl className="num">
        <div><dt>{s.count} item{s.count === 1 ? '' : 's'}</dt><dd>{inr(s.items)}</dd></div>
        {s.off > 0 && <div><dt>Coupon</dt><dd>−{inr(s.off)}</dd></div>}
        {s.prepaid > 0 && <div><dt>{settings.prepaidOff}% off for paying online</dt><dd>−{inr(s.prepaid)}</dd></div>}
        <div><dt>Delivery</dt><dd>{s.ship ? inr(s.ship) : 'Free'}</dd></div>
        <div className="tot"><dt>To pay</dt><dd>{inr(s.total)}</dd></div>
      </dl>
      <p className="soft">{settings.gstin ? 'GST included.' : 'Nothing is added later.'}{s.ship > 0 && left > 0 && ` Add ${inr(left)} more for free delivery.`}</p>
      {children}
    </aside>
  )
}
