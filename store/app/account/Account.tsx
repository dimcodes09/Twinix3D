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
import { lastDay, pieces, rqCalled, type RqView } from '@/lib/requests'
import { day } from '@/lib/sample'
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
export function Account({ me, details, orders = [], requests = [], saved: kept = [] }: { me: string; details?: Details; orders?: OrderView[]; requests?: RqView[]; saved?: string[] }) {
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
        {tab === 'orders' && !orders.length && <div className="empty"><h2>No orders yet</h2><p>Orders you make while signed in show up here. Ordered as a guest? <L className="link" href="/order">Find it by its number</L>.</p><L className="btn press" href="/shop">Go to the shop</L></div>}
        {tab === 'orders' && orders.length > 0 && <ul className="stack">{orders.map(o => { const p = lookOf(o.lines[0]), extra = o.lines.length - 1; return (
          <li key={o.no} className="card order" style={vars(themeOf(p, o.lines[0].colour))}><Shot p={p} colour={o.lines[0].colour} />
            <div><h3>{o.lines[0].name}{extra > 0 && ` and ${extra} more`}</h3><p className="soft">{o.no}, {day(o.at)}, {inr(o.total)}</p><p style={{ marginTop: 8 }}><span className="status">{called[o.status]}</span></p></div>
            <div style={{ display: 'grid', gap: 8, ['--ink' as string]: '#1c1420', ['--on' as string]: '#fff' }}><L className="btn press" href={'/order#' + o.no}>Track</L>{o.invoice && <L className="btn line press" href={'/invoice#' + o.no}>Invoice</L>}{o.status === 'delivered' && o.lines.some(l => !l.gone && !o.reviews?.some(r => r.slug === l.slug)) && <L className="link" style={{ textAlign: 'center' }} href={'/order#' + o.no}>Write a review</L>}</div></li>) })}</ul>}
        {tab === 'wishlist' && (saved.length ? <div className="tiles">{saved.map((p, i) => <Tile key={p.slug} p={p} theme={themes[i]} />)}</div> : <div className="empty"><h2>Nothing saved</h2><p>Tap the heart on anything you like.</p><L className="btn press" href="/shop">Go to the shop</L></div>)}
        {tab === 'requests' && !requests.length && <div className="empty"><h2>No requests yet</h2><p>Send us a 3D file or a photo and we answer with a price. Asked as a guest? <L className="link" href="/request">Get the link again</L>.</p><L className="btn press" href="/custom">Make your own</L></div>}
        {tab === 'requests' && requests.length > 0 && <ul className="stack">{requests.map(r => { const c = r.quote?.colour ?? r.colour, p = lookOf({ slug: r.slug, name: r.title, what: 'Your request', colour: c }), q = r.status === 'quoted' && !r.over && r.quote; return (
          <li key={r.no} className="card order" style={vars(themeOf(p, c))}><Shot p={p} colour={c} />
            <div><h3>{r.title}</h3><p className="soft">{r.no}, {day(r.at)}, {pieces(r.qty)}</p><p style={{ marginTop: 8 }}><span className="status">{r.turn === 'customer' && r.status !== 'quoted' ? 'We wrote back' : rqCalled(r)}</span>{q && <b className="num" style={{ marginLeft: 10 }}>{inr(q.total)}, until {lastDay(q.ends)}</b>}</p></div>
            <div style={{ display: 'grid', gap: 8, ['--ink' as string]: '#1c1420', ['--on' as string]: '#fff' }}><L className={'btn press' + (q ? '' : ' line')} href={'/request#' + r.no}>{q ? 'See the price' : 'Open'}</L></div></li>) })}</ul>}
        {tab === 'details' && details && <DetailsForm me={me} details={details} onOut={async () => { await signOut(); setWish([], false); router.refresh() }} />}
      </>}
    </div></Shell>
  )
}
