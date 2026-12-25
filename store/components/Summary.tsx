'use client'
import { useState } from 'react'
import { inr, settings } from '@/lib/settings'
import { setCoupon, totals, useStore } from '@/lib/store'
export function Summary({ pay, children }: { pay: 'online' | 'cod'; children?: React.ReactNode }) {
  const { bag, coupon } = useStore(), s = totals(bag, coupon, pay), [code, setCode] = useState(''), [msg, setMsg] = useState(''), left = settings.freeShippingFrom - (s.items - s.off)
  return (
    <aside className="sum">
      <h2 className="big">Total</h2>
      {coupon ? <p><b>{coupon}</b> added. <button type="button" className="link" onClick={() => setCoupon('')}>Remove</button></p> : (
        <form onSubmit={e => { e.preventDefault(); const k = code.trim().toUpperCase(); if (settings.coupons[k]) { setCoupon(k); setMsg('') } else setMsg(k ? 'That code does not work.' : 'Type a code first.') }}>
          <div className="coupon"><label className="vh" htmlFor="code">Coupon code</label><input id="code" value={code} onChange={e => setCode(e.target.value)} placeholder="Coupon, try FIRST10" autoCapitalize="characters" autoComplete="off" /><button className="btn press" style={{ margin: 0, padding: '10px 20px' }}>Apply</button></div>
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
      <p className="soft">GST included.{s.ship > 0 && left > 0 && ` Add ${inr(left)} more for free delivery.`}</p>
      {children}
    </aside>
  )
}
