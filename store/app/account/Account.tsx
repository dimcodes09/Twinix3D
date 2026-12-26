'use client'
import { useRouter } from 'next/navigation'
import { useEffect, useState } from 'react'
import { EmailThenCode } from '@/components/CodeForm'
import { L } from '@/components/L'
import { Shell } from '@/components/Shell'
import { Shot } from '@/components/Shot'
import { Tile } from '@/components/Tile'
import { states } from '@/lib/contact'
import { called, lookOf, type OrderView } from '@/lib/orders'
import { product, themeOf, vars, wallThemes } from '@/lib/products'
import { day, demoOrders } from '@/lib/sample'
import { inr } from '@/lib/settings'
import { saved as device, setWish, useStore } from '@/lib/store'
import { checkCode, saveDetails, sendCode, signOut } from './actions'
import { joinWish } from './wish'

const tabs = ['orders', 'wishlist', 'requests', 'details'] as const, names = { orders: 'Orders', wishlist: 'Wishlist', requests: 'Custom requests', details: 'Your details' }
type Details = { name: string; phone: string; line: string; city: string; state: string; pin: string }
function DetailsForm({ me, details, onOut }: { me: string; details: Details; onOut: () => void }) {
  const [say, setSay] = useState<{ bad?: string; ok?: string }>({}), [busy, setBusy] = useState(false)
  async function save(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault(); if (busy) return
    const d = Object.fromEntries(new FormData(e.currentTarget)) as Details; setBusy(true)
    const bad = await saveDetails(d).catch(() => 'We could not reach the shop. Check your internet and try again.')
    setBusy(false); setSay(bad ? { bad } : { ok: 'Saved.' })
  }
  return (
    <form className="form" style={{ maxWidth: 620 }} noValidate onSubmit={save} onChange={() => setSay({})}>
      <label>Email<input value={me} readOnly /></label>
      <div className="row"><label>Full name<input name="name" autoComplete="name" maxLength={80} defaultValue={details.name} /></label><label>Mobile<input name="phone" type="tel" autoComplete="tel" defaultValue={details.phone} /></label></div>
      <label>House number and street<input name="line" autoComplete="street-address" maxLength={200} defaultValue={details.line} /></label>
      <div className="row"><label>City<input name="city" autoComplete="address-level2" maxLength={60} defaultValue={details.city} /></label><label>Pincode<input name="pin" inputMode="numeric" maxLength={6} autoComplete="postal-code" defaultValue={details.pin} /></label></div>
      <label>State<select name="state" autoComplete="address-level1" defaultValue={details.state}><option value="">Choose</option>{states.map(x => <option key={x}>{x}</option>)}</select></label>
      {say.bad && <p className="err" role="alert">{say.bad}</p>}
      <button className="btn press" aria-busy={busy}>{busy ? 'Saving' : 'Save'}</button><p role="status" style={{ fontWeight: 600 }}>{say.ok}</p>
      <button type="button" className="link" onClick={onOut}>Sign out</button>
      <p className="soft">Want us to delete your data? Ask on the <L className="link" href="/help#privacy">privacy page</L>.</p>
    </form>
  )
}
function Review({ name }: { name: string }) {
  const [open, setOpen] = useState(false), [stars, setStars] = useState(0), [done, setDone] = useState(false)
  if (done) return <p role="status"><b>Thank you.</b> Your review shows after we check it.</p>
  if (!open) return <button type="button" className="btn line press" onClick={() => setOpen(true)}>Write a review</button>
  return <form className="form" style={{ gap: 14 }} onSubmit={e => { e.preventDefault(); if (stars) setDone(true) }}><div className="stars" role="radiogroup" aria-label={`Rate ${name}`}>{[1, 2, 3, 4, 5].map(n => <button key={n} type="button" role="radio" aria-checked={stars === n} aria-label={`${n} of 5`} className={n <= stars ? 'on' : ''} onClick={() => setStars(n)}>★</button>)}</div><textarea aria-label="Your review" placeholder="How does it look at home?" /><button className="btn press" disabled={!stars}>Post review</button></form>
}
export function Account({ me, details, orders = [], saved: kept = [] }: { me: string; details?: Details; orders?: OrderView[]; saved?: string[] }) {
  const router = useRouter(), { wish } = useStore(), [tab, setTab] = useState<(typeof tabs)[number]>('orders')
  useEffect(() => { const f = () => { const h = location.hash.slice(1) as (typeof tabs)[number]; if (tabs.includes(h)) setTab(h) }; f(); addEventListener('hashchange', f); return () => removeEventListener('hashchange', f) }, [])
  // the account's list wins, except on the first visit after signing in: then both are joined
  useEffect(() => { const { wish, member } = device(); if (!me) { if (member) setWish(wish, false) } else if (member) setWish(kept, true); else joinWish(wish).then(l => { if (l) setWish(l, true) }).catch(() => {}) }, [me])
  const saved = wish.map(w => product(w)!), themes = wallThemes(saved)
  return (
    <Shell><div className="page">
      {!me && tab !== 'wishlist' ? <EmailThenCode title="Sign in" intro="New here? The same step makes your account. There is no password to remember. You do not need an account to buy." send={sendCode} check={async (m, c) => { const bad = await checkCode(m, c); if (!bad) router.refresh(); return bad }} /> : <>
        <h1>{me ? 'Your account' : 'Wishlist'}</h1>
        {me && <div className="tabs" role="group" aria-label="Account sections">{tabs.map(t => <button key={t} type="button" className="chip press" aria-pressed={t === tab} onClick={() => { setTab(t); history.replaceState(history.state, '', '#' + t) }}>{names[t]}</button>)}</div>}
        {tab === 'orders' && <ul className="stack">{[...orders, ...demoOrders].map(o => { const p = lookOf(o.lines[0]), extra = o.lines.length - 1; return (
          <li key={o.no} className="card order" style={vars(themeOf(p, o.lines[0].colour))}><Shot p={p} colour={o.lines[0].colour} />
            <div><h3>{o.lines[0].name}{extra > 0 && ` and ${extra} more`}</h3><p className="soft">{o.no}, {day(o.at)}, {inr(o.total)}{o.sample && ', sample'}</p><p style={{ marginTop: 8 }}><span className="status">{called[o.status]}</span></p></div>
            <div style={{ display: 'grid', gap: 8, ['--ink' as string]: '#1c1420', ['--on' as string]: '#fff' }}><L className="btn press" href={'/order#' + o.no}>Track</L>{o.status === 'delivered' && <Review name={p.name} />}</div></li>) })}</ul>}
        {tab === 'wishlist' && (saved.length ? <div className="tiles">{saved.map((p, i) => <Tile key={p.slug} p={p} theme={themes[i]} />)}</div> : <div className="empty"><h2>Nothing saved</h2><p>Tap the heart on anything you like.</p><L className="btn press" href="/shop">Go to the shop</L></div>)}
        {tab === 'requests' && <div className="card"><p><span className="status">Price ready</span></p><h3>Dog figurine from a photo</h3><p>RQ211, sample. One piece in Chai, about 10 cm. Ready in 8 days.</p><p className="price">{inr(1850)}</p><div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}><button type="button" className="btn press" disabled>Accept and pay</button><L className="btn line press" href="/help#contact">Ask a question</L></div><p className="soft">Paying is off in this preview.</p></div>}
        {tab === 'details' && details && <DetailsForm me={me} details={details} onOut={async () => { await signOut(); setWish([], false); router.refresh() }} />}
      </>}
    </div></Shell>
  )
}
