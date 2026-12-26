'use client'
import { useEffect, useState } from 'react'
import { L } from '@/components/L'
import { Shell } from '@/components/Shell'
import { Shot } from '@/components/Shot'
import { Spools } from '@/components/Spools'
import { Sweep } from '@/components/Sweep'
import { filled, firstProblem, okEmail, okPhone } from '@/lib/contact'
import { product, products, themeOf, vars } from '@/lib/products'
import { inr, settings } from '@/lib/settings'

export function Bulk() {
  const [slug, setSlug] = useState(() => (product('ashta') ?? products()[0])?.slug ?? 'own'), [c, setC] = useState(() => product(slug)?.colour ?? 'rani'), [qty, setQty] = useState('50'), [err, setErr] = useState(''), [sent, setSent] = useState(false)
  useEffect(() => { const p = product(location.hash.slice(1)); if (p) { setSlug(p.slug); setC(p.colour) } }, [])
  const p = product(slug), n = +qty || 0, tier = [...settings.bulk].reverse().find(b => n >= b.from), t = themeOf(p ?? {}, c), each = p ? Math.round(p.price * (1 - (tier?.off ?? 0) / 100)) : 0
  function send(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const bad = firstProblem(e.currentTarget, { qty: [v => +v >= 20, 'Bulk orders start at 20 pieces.'], name: [filled, 'Add your name.'], phone: [okPhone, 'Add a 10-digit mobile number.'], email: [okEmail, 'Check your email address.'], gstin: [v => !v.trim() || /^\d{2}[A-Z]{5}\d{4}[A-Z][A-Z\d]Z[A-Z\d]$/i.test(v.trim()), 'A GSTIN has 15 characters, like 27ABCDE1234F1Z5.'] })
    setErr(bad); if (!bad) { setSent(true); scrollTo({ top: 0, behavior: 'smooth' }) }
  }
  return (
    <Shell over tint={vars(t)}>
      <div className="tool" style={vars(t)}>
        <div className="show">
          <Sweep bg={t.bg} />
          {p ? <div className="crowd" aria-hidden="true">{Array.from({ length: 9 }, (_, i) => <Shot key={i} p={p} colour={c} eager />)}</div> : <p className="crowdnote">Send us your file after we reply, or start on <L className="link" href="/custom">Make your own</L>.</p>}
          <div className="tiers">{settings.bulk.map(b => <p key={b.from} className={tier === b ? 'on' : ''}><b>{b.off}% off</b>{b.from}+ pieces</p>)}</div>
        </div>
        {sent ? <div className="form" role="status"><h1>Request received.</h1><p>We reply with a price, a delivery date and a sample photo before you pay anything.</p><p className="note">This is a preview, so nothing was sent.</p><div><button type="button" className="btn press" onClick={() => setSent(false)}>Ask for another</button></div></div> : (
          <form className="form" onSubmit={send} noValidate>
            <div><h1>Bulk orders</h1><p className="soft" style={{ marginTop: 14 }}>For gifts, events, shops and machine parts.</p></div>
            <div className="row"><label>What do you need?<select value={slug} onChange={e => { setSlug(e.target.value); const x = product(e.target.value); if (x) setC(x.colour) }}>{products().map(x => <option key={x.slug} value={x.slug}>{x.name}, {x.what.toLowerCase()}</option>)}<option value="own">My own design</option></select></label><label>How many pieces?<input name="qty" inputMode="numeric" value={qty} onChange={e => setQty(e.target.value.replace(/\D/g, '').slice(0, 5))} /></label></div>
            <Spools value={c} onChange={setC} legend="Main colour" />
            {p && n >= 20 && <div className="when"><p className="price" style={{ fontSize: 32 }}>{inr(each * n)}</p><p>{n} × {inr(each)} each, instead of {inr(p.price)}. This is an estimate. Your quote has the final price with GST and delivery.</p></div>}
            <label>Requirements<textarea name="notes" placeholder="Logo, mixed colours, packing, date you need it by" /></label>
            <div className="row"><label>Your name<input name="name" autoComplete="name" /></label><label>Company<input name="company" autoComplete="organization" /></label></div>
            <div className="row"><label>Mobile<input name="phone" type="tel" autoComplete="tel" /></label><label>Email<input name="email" type="email" autoComplete="email" autoCapitalize="none" /></label></div>
            <label>GSTIN<input name="gstin" autoCapitalize="characters" maxLength={15} placeholder="Only if you need a business invoice" /></label>
            {err && <p className="err" role="alert">{err}</p>}
            <button className="btn press" style={{ '--ink': '#1c1420', '--on': '#fff' } as React.CSSProperties}>Ask for a quote</button>
          </form>
        )}
      </div>
    </Shell>
  )
}
