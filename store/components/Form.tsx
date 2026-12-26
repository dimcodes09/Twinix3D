'use client'
import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
/* What is wrong, right under the field it is about: on a phone the button is far below. If it is about no field, it stays where it is written */
export function Wrong({ say }: { say: string }) {
  const [at, setAt] = useState<Element | null>(null), box = useRef<HTMLElement>(null)
  useLayoutEffect(() => { const f = document.querySelector('form [data-wrong]'); setAt(say ? f?.closest('label') ?? null : null); if (!say && f) { f.removeAttribute('data-wrong'); f.removeAttribute('aria-invalid') } }, [say])
  useEffect(() => { if (at) box.current?.scrollIntoView({ block: 'nearest', behavior: 'instant' }) }, [at, say])
  if (!say) return null
  return at ? createPortal(<span className="err" role="alert" ref={box}>{say}</span>, at) : <p className="err" role="alert">{say}</p>
}
/* A form that is being sent cannot be used, so the keyboard loses its place. This puts it back on the button when the sending did not work */
export function useBack(busy: boolean) {
  const button = useRef<HTMLButtonElement>(null), was = useRef(false)
  useEffect(() => { if (was.current && !busy) button.current?.focus({ preventScroll: true }); was.current = busy }, [busy])
  return button
}
/* for screen readers: what is going on, without a number that changes all the time */
export const Hush = ({ say }: { say: string }) => <p className="vh" role="status">{say.replace(/, \d+%$/, '')}</p>
/* Closing something takes two presses, and the keyboard lands on the harmless one */
export function Close({ ask, keep, line, onClose }: { ask: string; keep: string; line?: boolean; onClose: () => Promise<{ error?: string }> }) {
  const [sure, setSure] = useState(false), [busy, setBusy] = useState(false), [err, setErr] = useState(''), back = useRef(false), look = line ? 'btn line press' : 'link'
  if (!sure) return <button type="button" className={look} autoFocus={back.current} onClick={() => { back.current = true; setSure(true) }}>{ask}</button>
  return <><button type="button" className={look} aria-busy={busy} onClick={async () => { if (busy) return; setBusy(true); setErr(''); const x = await onClose(); setBusy(false); setErr(x.error ?? '') }}>{busy ? 'Closing it' : 'Yes, close it'}</button><button type="button" className="link" autoFocus onClick={() => { setErr(''); setSure(false) }}>{keep}</button>{err && <p className="err" role="alert">{err}</p>}</>
}
