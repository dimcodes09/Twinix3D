'use client'
import { useEffect, useRef, useState } from 'react'
import { okEmail } from '@/lib/contact'

type Say = Promise<string | undefined> // a problem to show, or nothing when it worked
/* The 6-digit box used for emailed codes and authenticator codes. Submits by itself on the sixth digit. */
export function CodeBox({ label, onCode, children, button = 'Sign in' }: { label: string; onCode: (code: string) => Say; children?: React.ReactNode; button?: string }) {
  const [code, setCode] = useState(''), [err, setErr] = useState(''), [busy, setBusy] = useState(false), box = useRef<HTMLInputElement>(null)
  async function go(c: string) {
    if (busy) return
    if (!/^\d{6}$/.test(c)) { setErr('The code has 6 digits.'); box.current?.focus(); return }
    setBusy(true); setErr('')
    const bad = await onCode(c).catch(() => 'We could not reach the shop. Check your internet and try again.')
    if (bad) { setBusy(false); setErr(bad); setCode(''); box.current?.focus() }
  }
  return <form className="form" noValidate onSubmit={e => { e.preventDefault(); go(code) }}>
    <label>{label}<input ref={box} className="code num" autoFocus inputMode="numeric" autoComplete="one-time-code" value={code} readOnly={busy} aria-invalid={!!err} onChange={e => { const c = e.target.value.replace(/\D/g, '').slice(0, 6); setCode(c); if (err) setErr(''); if (c.length === 6 && code.length < 6) go(c) }} /></label>
    {err && <p className="err" role="alert">{err}</p>}
    <button className="btn press" aria-busy={busy}>{busy ? 'Checking' : button}</button>
    {children}
  </form>
}

export function EmailThenCode({ title, intro, send, check, sentNote }: { title: string; intro: string; send: (email: string) => Say; check: (email: string, code: string) => Say; sentNote?: string }) {
  const [mail, setMail] = useState(''), [sent, setSent] = useState(''), [err, setErr] = useState(''), [busy, setBusy] = useState(false), [left, setLeft] = useState(0), [again, setAgain] = useState('')
  useEffect(() => { if (left < 1) return; const t = setTimeout(() => setLeft(left - 1), 1000); return () => clearTimeout(t) }, [left])
  async function ask(to: string) {
    setBusy(true); const bad = await send(to).catch(() => 'We could not reach the shop. Check your internet and try again.'); setBusy(false)
    if (!bad) { setSent(to); setLeft(60) }
    return bad ?? ''
  }
  if (sent) return (
    <div className="form centre"><h1>Check your email</h1>
      <p className="soft">{sentNote ?? <>We sent a 6-digit code to <b>{sent}</b>. It works for 10 minutes.</>}</p>
      <CodeBox label="6-digit code" onCode={c => check(sent, c)}>
        <p className="soft">Nothing there? Look in spam. {left > 0 ? <span className="num">You can ask again in {left} s.</span> : <button type="button" className="link" disabled={busy} onClick={async () => setAgain(await ask(sent) || 'New code sent. The old one no longer works.')}>Send a new code</button>}</p>
        <p className="soft" role="status">{again}</p>
        <button type="button" className="link" onClick={() => { setSent(''); setAgain('') }}>Use another email</button>
      </CodeBox>
    </div>
  )
  return (
    <form className="form centre" noValidate onSubmit={async e => { e.preventDefault(); if (busy) return; if (!okEmail(mail)) return setErr('Check your email address.'); setErr(await ask(mail.trim().toLowerCase())) }}>
      <h1>{title}</h1><p className="soft">{intro}</p>
      <label>Email<input type="email" autoComplete="email" autoCapitalize="none" autoCorrect="off" spellCheck={false} value={mail} aria-invalid={!!err} onChange={e => { setMail(e.target.value); setErr('') }} /></label>
      {err && <p className="err" role="alert">{err}</p>}
      <button className="btn press" aria-busy={busy}>{busy ? 'Sending' : 'Send me a code'}</button>
    </form>
  )
}
