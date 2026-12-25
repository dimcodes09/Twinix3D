'use client'
import { useState } from 'react'
import { Admin } from '@/components/Admin'
import { day } from '@/lib/sample'
import { inr, settings } from '@/lib/settings'
export function Offers() {
  const [list, setList] = useState([{ code: 'FIRST10', off: 10, on: true, min: 0, end: '' }, { code: 'DIWALI15', off: 15, on: false, min: 999, end: '2026-11-10' }]), [err, setErr] = useState('')
  return (
    <Admin at="offers" title="Offers">
      <div className="two">
        <section><h2 style={{ marginBottom: 8 }}>Coupons</h2><table className="cards num"><thead><tr><th>Code</th><th>Discount</th><th>Lowest order</th><th>Ends</th><th className="r">Active</th></tr></thead><tbody>{list.map(c => <tr key={c.code}><td><b>{c.code}</b></td><td>{c.off}%</td><td>{c.min ? inr(c.min) : 'Any'}</td><td>{c.end ? day(c.end) : 'No end'}</td><td className="r"><input type="checkbox" aria-label={`${c.code} active`} checked={c.on} onChange={() => setList(list.map(x => x === c ? { ...x, on: !x.on } : x))} /></td></tr>)}</tbody></table></section>
        <form className="card form" style={{ gap: 14 }} noValidate onSubmit={e => { e.preventDefault(); const f = e.currentTarget, d = new FormData(f), code = String(d.get('code')).trim().toUpperCase(), off = +String(d.get('off')); if (!/^[A-Z0-9]{3,16}$/.test(code)) return setErr('Use 3 to 16 letters or numbers.'); if (list.some(x => x.code === code)) return setErr('That code exists already.'); if (!(off >= 1 && off <= 90)) return setErr('Discount must be 1 to 90%.'); setErr(''); setList([{ code, off, on: true, min: Math.max(0, +String(d.get('min')) || 0), end: String(d.get('end')) }, ...list]); f.reset() }}><h2>New coupon</h2><div className="row"><label>Code<input name="code" autoCapitalize="characters" /></label><label>Discount, %<input name="off" inputMode="numeric" /></label></div><div className="row"><label>Lowest order, ₹<input name="min" inputMode="numeric" /></label><label>Ends on<input name="end" type="date" /></label></div>{err && <p className="err" role="alert">{err}</p>}<button className="btn press">Add coupon</button></form>
      </div>
      <section><h2 style={{ marginBottom: 8 }}>Bulk prices</h2><table className="num" style={{ maxWidth: 460 }}><thead><tr><th>From</th><th className="r">Discount on each piece</th></tr></thead><tbody>{settings.bulk.map(b => <tr key={b.from}><td>{b.from} pieces</td><td className="r"><b>{b.off}%</b></td></tr>)}</tbody></table></section>
    </Admin>
  )
}
