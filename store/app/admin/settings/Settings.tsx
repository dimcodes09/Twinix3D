'use client'
import { useRef, useState } from 'react'
import { Admin } from '@/components/Admin'
import { roles, type Role } from '@/lib/roles'
import { states } from '@/lib/contact'
import { settings, type Rules } from '@/lib/settings'
import { addPerson, changePerson, resetAuthenticator, saveBusiness, saveRules } from './actions'
import { timeOf } from '@/lib/when'

type Person = { user_id: string; email: string; role: Role; active: boolean }
type Entry = { id: number; at: string; actor_email: string | null; action: string; target: string; detail: Record<string, [unknown, unknown]> }
const net = () => 'We could not reach the shop. Check your internet and try again.'
const words: Record<string, string> = { name: 'shop name', whatsapp: 'WhatsApp number', free_shipping_from: 'free delivery from', shipping: 'delivery charge', cod_limit: 'cash on delivery limit', prepaid_off: 'online discount', photo3d: 'photo to 3D for customers', photo3d_daily: 'photos to 3D a day', role: 'access', active: 'switched on', email: 'email', off: 'discount, %', min_order: 'lowest order', ends_on: 'last day', max_uses: 'uses in all', once_each: 'once per customer', legal_name: 'business name', address: 'address', state: 'state', gstin: 'GSTIN', hsn: 'HSN code', gst_rate: 'GST rate, %', status: 'stage', tracking: 'tracking number', courier: 'courier', review: 'review', reason: 'reason', reply: 'reply' }
const show = (v: unknown) => v === true ? 'yes' : v === false ? 'no' : v === '' || v == null ? 'empty' : String(v)
const when = (t: string) => timeOf(t, true)

export function Settings({ me, people, log, rules }: { me: string; people: Person[]; log: Entry[]; rules: Rules }) {
  return (
    <Admin at="settings" title="Settings" note="Changes here are live in the shop at once">
      <div className="two">
        <div style={{ display: 'grid', gap: 44 }}><RulesForm rules={rules} /><BusinessForm rules={rules} /></div>
        <People me={me} people={people} />
      </div>
      <section><h2 style={{ marginBottom: 8 }}>Latest changes and sign-ins</h2>
        <table className="cards num"><thead><tr><th>What</th><th>Who</th><th className="r">When</th></tr></thead><tbody>{log.map(l => <tr key={l.id}><td><b>{l.action[0].toUpperCase() + l.action.slice(1)}</b>{l.target && l.target !== l.actor_email && `, ${l.target}`}{Object.entries(l.detail).filter(([k]) => k !== 'email').map(([k, [a, b]]) => <small key={k}>{words[k] ?? k}: {l.action.endsWith('added') ? show(b) : `${show(a)} to ${show(b)}`}</small>)}</td><td>{l.actor_email ?? 'Setup on the computer'}</td><td className="r">{when(l.at)}</td></tr>)}</tbody></table>
        <p className="soft" style={{ marginTop: 12 }}>This log cannot be edited or deleted, not even by the owner.</p></section>
    </Admin>
  )
}
function RulesForm({ rules }: { rules: Rules }) {
  const [say, setSay] = useState<{ bad?: string; ok?: string }>({}), [busy, setBusy] = useState(false)
  const nums: [keyof Rules, string][] = [['freeShippingFrom', 'Free delivery from, ₹'], ['shipping', 'Delivery charge, ₹'], ['codLimit', 'Cash on delivery up to, ₹'], ['prepaidOff', 'Discount for paying online, %']]
  return (
    <form className="form" noValidate onChange={() => setSay({})} onSubmit={async e => {
      e.preventDefault(); if (busy) return
      const d = new FormData(e.currentTarget), n = (k: string) => { const v = String(d.get(k)).trim(); return /^\d+$/.test(v) ? Number(v) : NaN }; setBusy(true)
      const bad = await saveRules({ name: String(d.get('name')), whatsapp: String(d.get('whatsapp')), freeShippingFrom: n('freeShippingFrom'), shipping: n('shipping'), codLimit: n('codLimit'), prepaidOff: n('prepaidOff') }).catch(net)
      setBusy(false); setSay(bad ? { bad } : { ok: 'Saved. The shop uses this now.' })
    }}>
      <h2>Shop rules</h2>
      <label>Shop name<input name="name" defaultValue={rules.name} maxLength={40} /></label>
      <label>WhatsApp number<input name="whatsapp" type="tel" defaultValue={rules.whatsapp} placeholder="With country code, like 919876543210" /></label>
      <div className="row">{nums.map(([k, n]) => <label key={k}>{n}<input name={k} inputMode="numeric" defaultValue={rules[k]} /></label>)}</div>
      {say.bad && <p className="err" role="alert">{say.bad}</p>}
      <button className="btn press" aria-busy={busy} style={{ justifySelf: 'start' }}>{busy ? 'Saving' : 'Save'}</button><p role="status" style={{ fontWeight: 600 }}>{say.ok}</p>
    </form>
  )
}
function BusinessForm({ rules }: { rules: Rules }) {
  const [say, setSay] = useState<{ bad?: string; ok?: string }>({}), [busy, setBusy] = useState(false), [gstin, setGstin] = useState(rules.gstin), [state, setState] = useState(rules.state)
  return (
    <form className="form" id="business" noValidate onChange={() => setSay({})} onSubmit={async e => {
      e.preventDefault(); if (busy) return
      const d = new FormData(e.currentTarget), v = (k: string) => String(d.get(k) ?? ''); setBusy(true)
      const bad = await saveBusiness({ legalName: v('legalName'), address: v('address'), state: v('state'), email: v('email'), complaints: v('complaints'), gstin: v('gstin'), hsn: gstin ? v('hsn') : rules.hsn, gstRate: gstin ? (/^\d+$/.test(v('gstRate').trim()) ? Number(v('gstRate')) : NaN) : rules.gstRate }).catch(net)
      setBusy(false); setSay(bad ? { bad } : { ok: 'Saved. New invoices use this. Older ones stay as they were.' })
    }}>
      <div><h2>Your business</h2><p className="soft" style={{ marginTop: 6 }}>Printed on invoices and shown on the Help page. An order cannot be packed without the name, address and state.</p></div>
      <label>Business name, as registered<input name="legalName" defaultValue={rules.legalName} maxLength={100} autoComplete="organization" /></label>
      <label>Address with pincode<textarea name="address" defaultValue={rules.address} maxLength={240} style={{ minHeight: 84 }} /></label>
      <div className="row"><label>State<select name="state" value={state} onChange={e => setState(e.target.value)}><option value="">Choose</option>{states.map(x => <option key={x}>{x}</option>)}</select></label><label>Email for customers<input name="email" type="email" autoCapitalize="none" defaultValue={rules.email} maxLength={254} /></label></div>
      <label>Who answers complaints: name and role<input name="complaints" defaultValue={rules.complaints} maxLength={100} autoComplete="off" placeholder="Asha Rao, owner" /></label><p className="soft">Shown on the Help page. Online shops in India have to name a person, confirm a complaint within 48 hours and settle it within a month.</p>
      <label>GSTIN<input name="gstin" value={gstin} maxLength={15} autoCapitalize="characters" autoComplete="off" placeholder="Leave empty if you are not registered" onChange={e => setGstin(e.target.value)} /></label>
      {gstin ? <><div className="row"><label>GST rate, %<input name="gstRate" inputMode="numeric" defaultValue={rules.gstRate} /></label><label>HSN code<input name="hsn" inputMode="numeric" defaultValue={rules.hsn} maxLength={8} /></label></div><p className="soft">Used for every product that has no rate of its own. 18% and 3926 are for other plastic articles; toys and some others differ. Ask your CA, then set those on the product.</p></>
        : <p className="note">Without a GSTIN, invoices show no GST{state ? <>, and the shop delivers only inside <b>{state}</b></> : ', and once you choose a state the shop delivers only inside it'}. Selling goods to another state needs GST registration, however small the shop is. Ask your CA.</p>}
      {say.bad && <p className="err" role="alert">{say.bad}</p>}
      <button className="btn press" aria-busy={busy} style={{ justifySelf: 'start' }}>{busy ? 'Saving' : 'Save'}</button><p role="status" style={{ fontWeight: 600 }}>{say.ok}</p>
    </form>
  )
}
/* No email goes out by itself: the owner sends this the way they talk to that person anyway */
const inviteFor = (email: string, role: Role) => `Hi! You can now ${role === 'lister' ? 'add products to' : 'help run'} ${settings.name}.

1. Open ${location.origin}/admin
2. Sign in with ${email}. We email you a code.
3. The first time, you also connect an authenticator app, like Google Authenticator. It is free and takes a minute.${role === 'lister' ? '\n4. Press "Add a product". A photo or a 3D file, a name and a price are enough. I check it before it goes in the shop.' : ''}`
function Invite({ text }: { text: string }) {
  const [say, setSay] = useState(''), box = useRef<HTMLTextAreaElement>(null)
  return (
    <div className="invite"><label>Message for them<textarea ref={box} readOnly value={text} rows={11} /></label>
      <div className="pair"><button type="button" className="btn press" onClick={() => navigator.clipboard.writeText(text).then(() => setSay('Copied.'), () => { box.current?.select(); setSay('Marked. Copy it from here.') })}>Copy</button><a className="btn line press" href={'https://wa.me/?text=' + encodeURIComponent(text)} target="_blank" rel="noreferrer">Send on WhatsApp</a></div>
      <p role="status" style={{ fontWeight: 600 }}>{say}</p>
      {/^(localhost|127\.)/.test(location.hostname) && <p className="note">This shop runs only on this computer for now. The link works for others once the shop is online.</p>}</div>
  )
}
function People({ me, people }: { me: string; people: Person[] }) {
  const [err, setErr] = useState(''), [ok, setOk] = useState(''), [busy, setBusy] = useState(false), [sure, setSure] = useState(''), [invite, setInvite] = useState(''), [role, setRole] = useState<Role>('lister')
  async function run(f: () => Promise<string | undefined>, done = '') { if (busy) return false; setBusy(true); setErr(''); setOk(''); const bad = await f().catch(net); setBusy(false); setSure(''); if (bad) setErr(bad); else setOk(done); return !bad }
  return (
    <section className="card people"><h2>People with access</h2>
      <ul>{people.map(p => <li key={p.user_id} className={p.active ? '' : 'off'}>
        <div><b>{p.email}</b><small>{p.user_id === me ? 'You' : p.active ? roles[p.role].can : 'Switched off'}</small></div>
        {p.user_id !== me && <div className="acts"><select aria-label={`Access for ${p.email}`} value={p.role} disabled={busy} onChange={e => run(() => changePerson(p.user_id, { role: e.target.value as Role }), 'Access changed.')}>{Object.entries(roles).map(([k, r]) => <option key={k} value={k}>{r.name}</option>)}</select>
          <button type="button" className="link" disabled={busy} onClick={() => run(() => changePerson(p.user_id, { active: !p.active }), p.active ? 'Switched off. They are signed out now.' : 'Switched on.')}>{p.active ? 'Switch off' : 'Switch on'}</button>
          <button type="button" className="link" disabled={busy} onClick={() => sure === p.user_id ? run(() => resetAuthenticator(p.user_id), 'Reset. They set up a new one at their next sign-in.') : setSure(p.user_id)}>{sure === p.user_id ? 'Sure? Reset it' : 'Lost phone'}</button></div>}
      </li>)}</ul>
      <form className="form" noValidate onSubmit={async e => { e.preventDefault(); const f = e.currentTarget, d = new FormData(f), email = String(d.get('email')).trim().toLowerCase(); setInvite(''); if (await run(() => addPerson(email, role), 'Added. Send them this message, then they can start:')) { f.reset(); setInvite(inviteFor(email, role)) } }}>
        <label>Give someone access<input name="email" type="email" autoCapitalize="none" autoComplete="off" placeholder="Their email" /></label>
        <label>They are<select name="role" value={role} onChange={e => setRole(e.target.value as Role)}>{Object.entries(roles).map(([k, r]) => <option key={k} value={k}>{r.name}</option>)}</select><small className="soft">{role === 'owner' ? 'Can do everything, also see money and customers.' : `${roles[role].can}.`}</small></label>
        {err && <p className="err" role="alert">{err}</p>}
        <button className="btn press" aria-busy={busy}>Add</button><p role="status" style={{ fontWeight: 600 }}>{ok}</p>
      </form>
      {invite && <Invite text={invite} />}
    </section>
  )
}
