'use client'
import { useEffect, useRef, useState } from 'react'
import { sendRequest, type Asked } from '@/app/request/actions'
import { dayRule, gstinRule, nameRule, pinRule } from '@/components/Address'
import { Drop } from '@/components/Drop'
import { Hush, useBack, Wrong } from '@/components/Form'
import { useGo } from '@/components/L'
import { Robot, type RobotApi } from '@/components/Robot'
import { Shell } from '@/components/Shell'
import { Shot } from '@/components/Shot'
import { Spools } from '@/components/Spools'
import { Sweep } from '@/components/Sweep'
import { firstProblem, okEmail, okPhone } from '@/lib/contact'
import { fillIn, NET } from '@/lib/fill-in'
import { give } from '@/lib/handoff'
import { material } from '@/lib/materials'
import { product, products, themeOf, vars } from '@/lib/products'
import { inr, onlyIn, settings } from '@/lib/settings'
import { keepAsk, priceOf, secret } from '@/lib/store'

export function Bulk() {
  const [slug, setSlug] = useState(() => (product('ashta') ?? products()[0])?.slug ?? 'own'), [c, setC] = useState(() => product(slug)?.colour ?? 'rani'), [size, setSize] = useState(0), [mat, setMat] = useState<string>(() => product(slug)?.mats[0].id ?? 'pla'), [qty, setQty] = useState('50')
  const [err, setErr] = useState(''), [before, setBefore] = useState(''), [sending, setSending] = useState(false), button = useBack(sending), key = useRef(''), lock = useRef(false), robot = useRef<RobotApi>(null), form = useRef<HTMLFormElement>(null), go = useGo(), home = onlyIn(settings)
  const choose = (s: string) => { const x = product(s); setSlug(s); setErr(''); if (x) { setC(x.colour); setSize(0); setMat(x.mats[0].id) } }
  useEffect(() => { const s = location.hash.slice(1); if (product(s)) choose(s); fillIn(form.current) }, [])
  const p = product(slug), n = +qty || 0, tier = [...settings.bulk].reverse().find(b => n >= b.from), t = themeOf(p ?? {}, c), one = p ? priceOf(p, { size, mat }) : 0, each = Math.round(one * (1 - (tier?.off ?? 0) / 100))
  async function send(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault(); if (lock.current) return; const f = e.currentTarget
    if (!p) return go('/custom#' + qty)
    const bad = firstProblem(f, { qty: [v => +v >= 20, 'Bulk orders start at 20 pieces.'], by: dayRule(f), pin: pinRule(f, home), name: nameRule(f), phone: [okPhone, 'Add a 10-digit mobile number.'], email: [okEmail, 'Check your email address.'], gstin: gstinRule })
    setErr(bad); setBefore(''); if (bad) return
    lock.current = true; setSending(true); key.current ||= secret()
    const d = new FormData(f), v = (k: string) => String(d.get(k) ?? '')
    const r = await sendRequest({ key: key.current, files: [], slug: p.slug, title: p.name, colour: c, exact: '', mat, size, sizeName: '', robot: await robot.current?.token() ?? '', scale: 100, grams: null, qty: n, by: v('by'), notes: v('notes'), name: v('name'), phone: v('phone'), email: v('email'), pin: v('pin'), company: v('company'), gstin: v('gstin') }).catch((): Asked => ({ error: NET }))
    if (r.no) { keepAsk(r.no, key.current); const at = `/request#${r.no}.${key.current}`; if (!r.changed) return go(at); setBefore(at) } else setErr(r.error ?? NET)
    lock.current = false; setSending(false)
  }
  return (
    <Shell over tint={vars(t)}>
      <div className="tool" style={vars(t)}>
        <div className="show">
          <Sweep bg={t.bg} />
          {p ? <><div className="crowd" aria-hidden="true">{Array.from({ length: 9 }, (_, i) => <Shot key={i} p={p} colour={c} eager />)}</div>
            <div className="tiers">{settings.bulk.map(b => <p key={b.from} className={tier === b ? 'on' : ''}><b>{b.off}% off</b>{b.from}+ pieces</p>)}</div></> : <Drop onFiles={async f => { await give(f); go('/custom#' + (n || 20)) }} title="Drop your design here" small="A 3D file, a photo or a sketch" />}
        </div>
        <Hush say={sending ? 'Sending' : ''} /><Robot what="request" ref={robot} />
        <form className="form" ref={form} onSubmit={send} onChange={() => err && setErr('')} noValidate inert={sending}>
          <div><h1>Bulk orders</h1><p className="soft" style={{ marginTop: 14 }}>For gifts, events, shops and machine parts.</p></div>
          <div className="row"><label>What do you need?<select value={slug} onChange={e => choose(e.target.value)}>{products().map(x => <option key={x.slug} value={x.slug}>{x.name}, {x.what.toLowerCase()}</option>)}<option value="own">My own design</option></select></label><label>How many pieces?<input name="qty" inputMode="numeric" value={qty} onChange={e => setQty(e.target.value.replace(/\D/g, '').slice(0, 5))} /></label></div>
          {!p && <><p>Send us the file or a photo on the next page. The price per piece drops from 20 pieces there too.</p><button className="btn press">Add your design</button></>}
          <div className="inner" hidden={!p}>{/* hidden and not gone, so what they typed is still there when they come back */}
            {p && (p.sizes.length > 1 || p.mats.length > 1) && <div className="row">{p.sizes.length > 1 && <label>Size<select value={size} onChange={e => setSize(+e.target.value)}>{p.sizes.map((s, i) => <option key={s.name} value={i}>{s.name}, {s.mm / 10} cm</option>)}</select></label>}{p.mats.length > 1 && <label>Material<select value={mat} onChange={e => setMat(e.target.value)}>{p.mats.map(m => <option key={m.id} value={m.id}>{material(m.id).name}</option>)}</select></label>}</div>}
            <Spools value={c} onChange={setC} legend="Main colour" />
            {p && n >= 20 && <div className="when"><p className="price" style={{ fontSize: 32 }}>{inr(each * n)}</p><p>{n.toLocaleString('en-IN')} × {inr(each)} each, instead of {inr(one)}. This is an estimate. Your quote has the final price {settings.gstin ? 'with GST and delivery' : 'with delivery'}.</p></div>}
            <label>Requirements<textarea name="notes" maxLength={2000} placeholder="Logo, mixed colours, packing" /></label>
            <div className="row"><label>Needed by<input name="by" type="date" /></label><label>Delivery pincode<input name="pin" inputMode="numeric" maxLength={6} autoComplete="postal-code" /></label></div>
            <div className="row"><label>Your name<input name="name" autoComplete="name" maxLength={80} /></label><label>Company<input name="company" autoComplete="organization" maxLength={100} placeholder="Only if it is for one" /></label></div>
            <div className="row"><label>Mobile<input name="phone" type="tel" autoComplete="tel" /></label><label>Email<input name="email" type="email" autoComplete="email" autoCapitalize="none" maxLength={254} /></label></div>
            {settings.gstin && <label>GSTIN<input name="gstin" autoCapitalize="characters" maxLength={15} placeholder="Only if you need a business invoice" /></label>}
            {before && <p className="note" role="alert">Your first press did reach us, so we did not make a second request. What you changed since is not in it: <a className="link" href={before}>open {before.slice(9).split('.')[0]}</a> and write it there.</p>}
            <Wrong say={err} />
            <button className="btn press" ref={button} aria-busy={sending}>{sending ? 'Sending' : 'Ask for a quote'}</button>
            <small>{home && `For now we deliver inside ${home} only. `}We reply with a price and a date. A sample photo first is no problem, just ask. You pay only if you like the price.</small>
          </div>
        </form>
      </div>
    </Shell>
  )
}
