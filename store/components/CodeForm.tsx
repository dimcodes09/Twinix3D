'use client'
import { useEffect, useRef, useState } from 'react'
import { okEmail } from '@/lib/contact'
import { Robot, type RobotApi } from './Robot'

type Say = Promise<string | undefined> // a problem to show, or nothing when it worked
/* The box for emailed codes (8 digits) and authenticator codes (6). Submits by itself on the last digit. */
export function CodeBox({ label, onCode, children, button = 'Sign in', digits = 6 }: { digits?: 6 | 8; label: string; onCode: (code: string) => Say; children?: React.ReactNode; button?: string }) {
  const [code, setCode] = useState(''), [err, setErr] = useState(''), [busy, setBusy] = useState(false), box = useRef<HTMLInputElement>(null)
  async function go(c: string) {
    if (busy) return
    if (c.length !== digits) { setErr(`The code has ${digits} digits.`); box.current?.focus(); return }
    setBusy(true); setErr('')
    const bad = await onCode(c).catch(() => 'We could not reach the shop. Check your internet and try again.')
    if (bad) { setBusy(false); setErr(bad); setCode(''); box.current?.focus() }
  }
  return <form className="form" noValidate onSubmit={e => { e.preventDefault(); go(code) }}>
    <label>{label}<input ref={box} className="code num" autoFocus inputMode="numeric" autoComplete="one-time-code" value={code} readOnly={busy} aria-invalid={!!err} onChange={e => { const c = e.target.value.replace(/\D/g, '').slice(0, digits); setCode(c); if (err) setErr(''); if (c.length === digits && code.length < digits) go(c) }} /></label>
    {err && <p className="err" role="alert">{err}</p>}
    <button className="btn press" aria-busy={busy}>{busy ? 'Checking' : button}</button>
    {children}
  </form>
}

export function EmailThenCode({ title, intro, send, check, sentNote }: { title: string; intro: string; send: (email: string, robot?: string) => Say; check: (email: string, code: string) => Say; sentNote?: string }) {
  const [mail, setMail] = useState(''), [sent, setSent] = useState(''), [err, setErr] = useState(''), [busy, setBusy] = useState(false), [left, setLeft] = useState(0), [again, setAgain] = useState(''), robot = useRef<RobotApi>(null), [had, setHad] = useState(false) // had: they have a code already, so none was sent
  useEffect(() => { if (left < 1) return; const t = setTimeout(() => setLeft(left - 1), 1000); return () => clearTimeout(t) }, [left])
  async function ask(to: string) {
    setBusy(true); const bad = await (async () => send(to, await robot.current?.token() ?? ''))().catch(() => 'We could not reach the shop. Check your internet and try again.'); setBusy(false)
    if (!bad) { setSent(to); setHad(false); setLeft(60) }
    return bad ?? ''
  }
  if (sent) return (
    <div className="form centre"><h1>Check your email</h1>
      <p className="soft">{had ? <>Type the newest code we sent to <b>{sent}</b>.</> : sentNote ?? <>We sent an 8-digit code to <b>{sent}</b>. It works for 10 minutes.</>}</p>
      <CodeBox digits={8} label="8-digit code" onCode={c => check(sent, c)}>
        <p className="soft">Nothing there? Look in spam. {left > 0 ? <span className="num">You can ask again in {left} s.</span> : <button type="button" className="link" disabled={busy} onClick={async () => setAgain(await ask(sent) || 'New code sent. The old one no longer works.')}>Send a new code</button>}</p>
        <p className="soft" role="status">{again}</p>
        <button type="button" className="link" onClick={() => { setSent(''); setAgain('') }}>Use another email</button>
      </CodeBox><Robot what="code" ref={robot} />
    </div>
  )
  return (
    <form className="form centre" noValidate onSubmit={async e => { e.preventDefault(); if (busy) return; if (!okEmail(mail)) return setErr('Check your email address.'); setErr(await ask(mail.trim().toLowerCase())) }}>
      <h1>{title}</h1><p className="soft">{intro}</p>
      <label>Email<input type="email" autoComplete="email" autoCapitalize="none" autoCorrect="off" spellCheck={false} value={mail} aria-invalid={!!err} onChange={e => { setMail(e.target.value); setErr('') }} /></label>
      {err && <p className="err" role="alert">{err}</p>}
      <button className="btn press" aria-busy={busy}>{busy ? 'Sending' : 'Send me a code'}</button><Robot what="code" ref={robot} />
      <button type="button" className="link" onClick={() => { if (!okEmail(mail)) return setErr('First your email, then the code.'); setErr(''); setHad(true); setSent(mail.trim().toLowerCase()) }}>I already have a code</button>
    </form>
  )
}
