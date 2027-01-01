'use client'
import { useEffect, useRef, useState } from 'react'
import { confirmPayment } from '@/app/checkout/actions'
import { Address, addressRules, TryNote, type To } from '@/components/Address'
import { Close, Hush, useBack, Wrong } from '@/components/Form'
import { L, useGo } from '@/components/L'
import { chatWith } from '@/components/Wa'
import { Icon } from '@/components/Icon'
import { Shell } from '@/components/Shell'
import { Shot } from '@/components/Shot'
import { Sweep, Word } from '@/components/Sweep'
import { FileName, Thread, Write } from '@/components/Thread'
import { colour } from '@/lib/colours'
import { firstProblem } from '@/lib/contact'
import { material } from '@/lib/materials'
import { refOf } from '@/lib/orders'
import { payIn } from '@/lib/razorpay-window'
import { anyProduct, themeOf, vars } from '@/lib/products'
import { lastDay, pieces, type RqFile, type RqQuote, type RqView } from '@/lib/requests'
import { day } from '@/lib/when'
import { inr, onlyIn, settings } from '@/lib/settings'
import { forget, keepAsk, keepOrder, saved, secret, useStore } from '@/lib/store'
import { useRequest } from '@/lib/use-request'
import { acceptQuote, mailLink, myDetails, writeRequest } from './actions'

const NET = 'We could not reach the shop. Check your internet and press the button again. You cannot pay twice by mistake.'
/* files are private, so they are fetched with the secret from the link and not by their address */
async function fetchFile(no: string, key: string | undefined, f: RqFile) {
  const r = await fetch(`/request/files?no=${no}&id=${f.id}`, { headers: key ? { 'X-Key': key } : {} }); if (!r.ok) throw Error(await r.text()); return r.blob()
}
function Pic({ no, secret: key, f, className, alt = '' }: { no: string; secret?: string; f: RqFile; className?: string; alt?: string }) {
  const [url, setUrl] = useState('')
  useEffect(() => { let on = true, u = ''; fetchFile(no, key, f).then(b => { if (on) setUrl(u = URL.createObjectURL(b)) }).catch(() => {}); return () => { on = false; if (u) URL.revokeObjectURL(u) } }, [no, key, f.id])
  return url ? className ? <img className={className} src={url} alt={alt} /> : <a href={url} target="_blank" rel="noreferrer" aria-label={`Open ${f.name}`}><img src={url} alt={f.name} /></a> : className ? null : <span className="gap" />
}
function File1({ no, secret: key, f }: { no: string; secret?: string; f: RqFile }) {
  const [bad, setBad] = useState(false)
  if (f.kind !== 'model' && !f.gone) return <Pic no={no} secret={key} f={f} />
  return <><FileName f={f} onOpen={() => { setBad(false); fetchFile(no, key, f).then(b => { const a = document.createElement('a'), u = URL.createObjectURL(b); a.href = u; a.download = f.name; a.click(); setTimeout(() => URL.revokeObjectURL(u), 5000) }).catch(() => setBad(true)) }} />{bad && <small className="err" role="alert">It could not be opened. Check your internet and press it again.</small>}</>
}

/* the address and the payment. The same quote is always the same order, so pressing twice cannot pay twice */
function Accept({ no, secret: key, q, me, online, practice, onChange }: { no: string; secret?: string; q: RqQuote; me: To; online: boolean; practice: boolean; onChange: (why: string, typed: To) => void }) {
  const [err, setErr] = useState(''), [busy, setBusy] = useState(''), lock = useRef(false), box = useRef<HTMLFormElement>(null), button = useBack(!!busy), go = useGo(), home = onlyIn(settings)
  useEffect(() => box.current?.focus({ preventScroll: true }), []) // the button that opened it is gone
  async function pay(d: FormData) {
    const v = (k: string) => String(d.get(k) ?? ''), orderKey = secret(), to = { name: v('name'), line: v('address'), city: v('city'), state: v('state'), pin: v('pin'), gstin: v('gstin') }
    const r = await acceptQuote(no, key, q.id, orderKey, to)
    if (r.already) { go('/order#' + r.already); return true }
    if (r.look) { onChange(r.error ?? '', to); return }
    if (r.error || !r.pay || !r.no || !r.key) return setErr(r.error ?? NET)
    setBusy('Waiting for your payment')
    const done = await payIn(r.pay).catch(() => undefined)
    if (done === undefined) return setErr('The payment window could not open. Nothing was charged. Check your internet, or switch off an ad blocker for this page, then try again.')
    if (!done) return setErr('Not paid yet. The price still holds, so you can press Pay again.')
    setBusy('Checking your payment'); keepOrder(r.no, r.key)
    await confirmPayment(r.no, r.key, done.razorpay_payment_id, done.razorpay_signature).catch(() => false) // if it did not work, the order page keeps asking
    go('/order#' + refOf(r.no, r.key)); return true
  }
  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault(); if (lock.current) return
    const bad = firstProblem(e.currentTarget, addressRules(e.currentTarget, home)); setErr(bad); if (bad) return
    lock.current = true; setBusy('Opening the payment window')
    const left = await pay(new FormData(e.currentTarget)).catch(() => { setErr(NET) })
    if (!left) { lock.current = false; setBusy('') }
  }
  return (
    <><Hush say={busy} /><form className="form accept" ref={box} tabIndex={-1} aria-label="Accept and pay" onSubmit={submit} onChange={() => err && setErr('')} noValidate inert={!!busy}>
      <Address me={me} home={home} />
      {online ? <p className="soft">UPI, cards or net banking through Razorpay. Made for you, so it cannot be returned unless it is damaged or wrong. <L className="link" href="/help#returns">Returns</L></p> : <p className="note">Paying online is not switched on yet. Write to us below, and we find another way.</p>}
      <TryNote practice={practice} />
      <Wrong say={err} />
      <button className="btn full press" ref={button} disabled={!online} aria-busy={!!busy}>{busy || `Pay ${inr(q.total)}`}</button>
    </form></>
  )
}
function Find({ at }: { at: string }) {
  const { asks } = useStore(), [say, setSay] = useState<{ bad?: string; ok?: true }>({}), [busy, setBusy] = useState(false)
  return (
    <Shell><div className="page"><form className="form centre" noValidate onSubmit={async e => { e.preventDefault(); if (busy) return; const d = new FormData(e.currentTarget); setBusy(true); const bad = await mailLink(String(d.get('no')), String(d.get('email'))).catch(() => 'We could not reach the shop. Check your internet and try again.'); setBusy(false); setSay(bad ? { bad } : { ok: true }) }} onChange={() => setSay({})}>
      <h1>See your request</h1>{at.includes('.') && <p className="note">That link does not open a request here. Let us send you a new one.</p>}
      <p>Tell us its number and the email you asked with. We send you the link again.</p>
      <label>Request number<input name="no" placeholder="RQ1001" defaultValue={at.split('.')[0]} autoCapitalize="characters" autoComplete="off" /></label><label>Email<input name="email" type="email" autoCapitalize="none" autoComplete="email" /></label>
      {say.bad && <p className="err" role="alert">{say.bad}</p>}{say.ok && <p className="note" role="status">If the two belong together, the link is on its way. Look in your spam folder too.</p>}
      <button className="btn press" aria-busy={busy}>Send me the link</button>
      {asks.length > 0 && <p>Asked here: {asks.slice(0, 6).map((m, i) => <span key={m.no}>{i > 0 && ', '}<a className="link" href={'#' + refOf(m.no, m.key)}>{m.no}</a></span>)}. <button type="button" className="link" onClick={forget}>Forget them on this device</button></p>}
      <p className="soft">Nothing asked yet? Start on <L className="link" href="/custom">Make your own</L>.</p>
    </form></div></Shell>
  )
}

const heads = (r: RqView) => r.over ? ['This price has ended.', 'Its last day has passed. Ask for it again and we send you today\'s price.'] : r.status === 'new' ? r.turn === 'customer' ? ['We wrote back.', 'Read our message below and answer when you like.'] : r.quote || r.notesOf.length ? ['It is with us.', 'We have your message and write back with a price.'] : ['We have your request.', `We look at it and send your price to ${r.email}. You pay only if you like it.`]
  : r.status === 'quoted' ? ['Your price is ready.', ''] : r.status === 'ordered' ? ['It is ordered.', 'Thank you. You can follow it on your order page.'] : r.status === 'declined' ? ['We cannot make this one.', 'If we wrote you why, it is below. If something can change, ask again.'] : ['You said no to this one.', 'That is fine. If you change your mind, ask again.']

export function Request({ online, practice }: { online: boolean; practice: boolean }) {
  const { r, at, down, retry } = useRequest(), [open, setOpen] = useState(false), [news, setNews] = useState(''), [me, setMe] = useState<To | null>(null), go = useGo()
  const top = useRef<HTMLHeadingElement>(null), note = useRef<HTMLParagraphElement>(null), moved = useRef(false)
  useEffect(() => setOpen(false), [at, r?.quote?.id, r?.status])
  // they closed it or asked again: the page now says something else at the top
  useEffect(() => { if (moved.current && r) { moved.current = false; scrollTo({ top: 0, behavior: 'instant' }); top.current?.focus({ preventScroll: true }) } }, [r])
  useEffect(() => { if (news) { note.current?.scrollIntoView({ block: 'center', behavior: 'instant' }); note.current?.focus({ preventScroll: true }) } }, [news])
  useEffect(() => setNews(''), [at])
  useEffect(() => { const [no, key] = at.split('.'); if (r && key && r.no === no) keepAsk(no, key) }, [at, !!r]) // eslint-disable-line
  // the address of a signed-in customer is asked for once, when it is needed
  useEffect(() => { if (open && !me) { if (saved().member) myDetails().then(m => setMe(m ?? {})).catch(() => setMe({})); else setMe({}) } }, [open, me])
  if (down && !r) return <Shell><div className="page"><h1 className="vh">Your request</h1><div className="empty"><h2>We could not load your request</h2><p>Check your internet and try again.</p><button type="button" className="btn press" onClick={retry}>Try again</button></div></div></Shell>
  if (r === undefined) return <Shell><div className="page"><h1 className="vh">Your request</h1><p className="waiting" role="status">Getting your request</p></div></Shell>
  if (!r) return <Find key={at} at={at} />

  const key = at.split('.')[1] as string | undefined, q = r.quote, live = r.status === 'quoted' && !r.over && q, c = q?.colour ?? r.colour, p = r.slug ? anyProduct(r.slug) : undefined, t = themeOf(p ?? {}, c), [big, small] = heads(r)
  const look = r.files.find(f => f.kind === 'look' && !f.gone), photo = r.files.find(f => f.kind === 'photo' && !f.gone), sent = r.files.filter(f => f.kind !== 'look'), again = r.over || r.status === 'declined' || r.status === 'withdrawn'
  const act = async (what: 'say' | 'no' | 'again', words = '', files: string[] = [], k = '') => { const x = await writeRequest(r.no, key, what, words, files, k).catch((): { error?: string; files?: true } => ({ error: 'We could not reach the shop. Check your internet and try again.' })); if (!x.files) { setNews(''); moved.current = what !== 'say' && !x.error; retry() } return x }
  return (
    <Shell over tint={vars(t)}>
      <div className="track asked" style={{ ...vars(t), '--tint': t.bg, '--tint-ink': t.ink } as React.CSSProperties}>
        <div className="show"><Sweep bg={t.bg} />
          {look ? <><Word as="div" text={r.title} /><Pic no={r.no} secret={key} f={look} className="photo" alt={`Your model in ${colour(r.colour).name}`} /></> : photo ? <Pic no={r.no} secret={key} f={photo} className="photo" alt="The photo you sent" />
            : p && r.kind === 'bulk' ? <div className="crowd" aria-hidden="true">{Array.from({ length: 9 }, (_, i) => <Shot key={i} p={p} colour={c} eager />)}</div> : <div className="lone"><Shot p={{ name: r.title, what: 'Your request', colour: c, shot: null, photos: [], plant: false }} colour={c} eager /></div>}
        </div>
        <section>
          <h1 ref={top} tabIndex={-1}>{big}</h1>
          <p style={{ marginTop: 18 }}>Request <b>{r.no}</b>, {day(r.at)}. {small}</p>
          {r.status === 'ordered' && <p style={{ marginTop: 24 }}>{r.order ? <L className="btn press" href={'/order#' + r.order}>See your order</L> : null}</p>}
          {news && <p className="note" role="alert" ref={note} tabIndex={-1} style={{ marginTop: 18 }}>{news}</p>}
          {q && r.status === 'quoted' && <div className={'when offerbox' + (r.over ? ' old' : '')}>
            <p className="price">{inr(q.total)}</p>
            <dl className="num sums"><div><dt>{pieces(q.qty)} × {inr(q.each)}</dt><dd>{inr(q.qty * q.each)}</dd></div><div><dt>Delivery</dt><dd>{q.shipping ? inr(q.shipping) : 'Free'}</dd></div></dl>
            <p><b>{q.title}</b>, {colour(q.colour).name}, {material(q.mat).name}, {q.size}</p>
            <p>{r.over ? `This price held until ${lastDay(q.ends)}.` : <>Leaves us in {q.days === 1 ? '1 day' : `about ${q.days} days`} after you pay. This price holds until <b>{lastDay(q.ends)}</b>.{!settings.gstin && ' Nothing is added later.'}</>}</p>
          </div>}
          {live && !open && !online && settings.whatsapp && <p style={{ marginTop: 22 }}>Paying online opens soon. Accept on WhatsApp, and we agree how you pay.</p>}{live && !open && <div className="acts" style={{ marginTop: 22 }}>{!online && settings.whatsapp ? <a className="btn press" target="_blank" rel="noreferrer" href={chatWith(`Hi ${settings.name}, I accept your price for request ${r.no}: ${q.title}, ${pieces(q.qty)}, ${inr(q.total)} with delivery. How can I pay?`)}><Icon name="chat" />Accept on WhatsApp</a> : <button type="button" className="btn press" onClick={() => { setOpen(true); setNews('') }}>Accept and pay</button>}<Close key={q.id} line ask="No, thank you" keep="Keep it open" onClose={() => act('no')} /></div>}
          {live && open && me && <Accept no={r.no} secret={key} q={q} me={{ ...me, name: me.name || r.name, pin: me.pin || r.pin }} online={online} practice={practice} onChange={(why, typed) => { setMe(typed); setNews(why); setOpen(false); retry() }} />}
          {r.notesOf.length > 0 && <><h2 className="big" style={{ marginTop: 44 }}>Messages</h2><Thread list={r.notesOf} me="customer" show={f => <File1 no={r.no} secret={key} f={f} />} /></>}
          <div style={{ marginTop: 34 }}>{again ? <Write told="Sent. We write back by email." label="Anything we should know?" hint="Another size, a cheaper material, a later date" button="Ask again" onSend={(w, f, k) => act('again', w, f, k)} />
            : <Write line told="Sent. We write back by email." label={r.status === 'ordered' ? 'Write to us about it' : live ? 'A question about the price?' : 'Forgot something?'} hint={live ? 'Can it be smaller? Can I see a sample first?' : 'Write to us here, or add a file'} button="Send" onSend={(w, f, k) => act('say', w, f, k)}>{r.status === 'new' && <Close ask="Close this request" keep="Keep it" onClose={() => act('no')} />}</Write>}{/* the same place for both, so what they are writing stays when the price changes meanwhile */}</div>
          <details style={{ marginTop: 40 }}><summary>What you asked for</summary><ul className="facts">
            <li><b>{r.title}</b>, {pieces(r.qty)}</li><li>{colour(r.colour).name}{r.exact && `, to match "${r.exact}"`}, {r.mat === 'help' ? 'material: you choose for me' : material(r.mat).name}</li>{r.size && <li>{r.size}{r.scale !== 100 && ` (${r.scale}% of the file)`}</li>}{r.by && <li>Needed by {day(r.by)}</li>}<li>To pincode {r.pin}</li>{r.company && <li>For {r.company}</li>}{r.notes && <li className="said">{r.notes}</li>}
          </ul>{sent.length > 0 && <div className="files">{sent.map(f => <span key={f.id}><File1 no={r.no} secret={key} f={f} /></span>)}</div>}</details>
        </section>
      </div>
    </Shell>
  )
}
