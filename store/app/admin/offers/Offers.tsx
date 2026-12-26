'use client'
import { useState } from 'react'
import { Admin } from '@/components/Admin'
import { day } from '@/lib/sample'
import { inr, settings } from '@/lib/settings'
import { addCoupon, switchCoupon } from './actions'
export type Coupon = { code: string; off: number; min: number; ends: string | null; max: number | null; once: boolean; active: boolean; uses: number }
const net = () => 'We could not reach the shop. Check your internet and try again.'
export function Offers({ list }: { list: Coupon[] }) {
  const [err, setErr] = useState(''), [ok, setOk] = useState(''), [busy, setBusy] = useState('')
  async function run(what: string, f: () => Promise<string | undefined>, done: string) { if (busy) return false; setBusy(what); setErr(''); setOk(''); const bad = await f().catch(net); setBusy(''); if (bad) setErr(bad); else setOk(done); return !bad }
  return (
    <Admin at="offers" title="Offers" note="Coupons here work in the shop at once">
      <div className="two">
        <section><h2 style={{ marginBottom: 8 }}>Coupons</h2>{list.length ? <table className="cards num"><thead><tr><th>Code</th><th>Discount</th><th>Rules</th><th>Uses</th><th className="r">Active</th></tr></thead><tbody>{list.map(c => <tr key={c.code}><td><b>{c.code}</b></td><td>{c.off}% off</td><td>{[c.min > 0 && `From ${inr(c.min)}`, c.once && 'Once per customer', c.ends && `Until ${day(c.ends)}`].filter(Boolean).join(', ') || 'None'}</td><td>{c.uses}{c.max ? ` of ${c.max}` : ''} used</td><td className="r"><input type="checkbox" aria-label={`${c.code} active`} checked={c.active} disabled={!!busy} onChange={() => run(c.code, () => switchCoupon(c.code, !c.active), `${c.code} is ${c.active ? 'off' : 'on'}.`)} /></td></tr>)}</tbody></table> : <p>No coupons yet.</p>}</section>
        <form className="card form" style={{ gap: 14 }} noValidate onChange={() => { setErr(''); setOk('') }} onSubmit={async e => { e.preventDefault(); const f = e.currentTarget, d = new FormData(f), n = (k: string) => { const v = String(d.get(k)).trim(); return /^\d+$/.test(v) ? Number(v) : v ? NaN : null }, code = String(d.get('code')).trim().toUpperCase(); if (await run('new', () => addCoupon({ code, off: n('off') ?? NaN, min: n('min') ?? 0, ends: String(d.get('ends')), max: n('max'), once: d.get('once') === 'on' }), `${code} works in the shop now.`)) f.reset() }}><h2>New coupon</h2><div className="row"><label>Code<input name="code" maxLength={16} autoCapitalize="characters" autoComplete="off" /></label><label>Discount, %<input name="off" inputMode="numeric" maxLength={2} /></label></div><div className="row"><label>Lowest order, ₹<input name="min" inputMode="numeric" placeholder="Any" /></label><label>Uses in all<input name="max" inputMode="numeric" placeholder="No limit" /></label></div><label>Last day<input name="ends" type="date" /></label><label className="tick"><input type="checkbox" name="once" /><span>Only once per customer, by email and mobile</span></label>{err && <p className="err" role="alert">{err}</p>}<button className="btn press" aria-busy={busy === 'new'}>Add coupon</button><p role="status" style={{ fontWeight: 600 }}>{ok}</p></form>
      </div>
      <section><h2 style={{ marginBottom: 8 }}>Bulk prices</h2><table className="num" style={{ maxWidth: 460 }}><thead><tr><th>From</th><th className="r">Discount on each piece</th></tr></thead><tbody>{settings.bulk.map(b => <tr key={b.from}><td>{b.from} pieces</td><td className="r"><b>{b.off}%</b></td></tr>)}</tbody></table></section>
    </Admin>
  )
}
