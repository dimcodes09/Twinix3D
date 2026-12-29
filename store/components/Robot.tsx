'use client'
import { useEffect, useImperativeHandle, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
/* The robot check before a form is sent. Nearly everybody sees nothing. If Cloudflare is not sure, one box to tick appears at the bottom of the screen. Without a key in the settings there is no check. */
const key = process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY, src = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit'
type Api = { render(el: HTMLElement, o: object): string; execute(el: HTMLElement): void; reset(id: string): void; remove(id: string): void }
const api = () => (window as { turnstile?: Api }).turnstile
let loading: Promise<void> | null = null
const load = () => api() ? Promise.resolve() : loading ??= new Promise((ok, no) => { const s = document.createElement('script'); s.src = src; s.async = true; s.onload = () => ok(); s.onerror = () => { loading = null; s.remove(); no(Error('blocked')) }; document.head.append(s) })
export type RobotApi = { token(): Promise<string> }
/* what: which form, letters only. The token is '' when the check did not work; the server then says what to do */
export function Robot({ what, ref }: { what: string; ref: React.Ref<RobotApi> }) {
  const [here, setHere] = useState(false), [ask, setAsk] = useState(false), box = useRef<HTMLDivElement>(null), id = useRef(''), done = useRef<(t: string) => void>(() => {})
  useEffect(() => { if (!key) return; setHere(true); const early = () => { load().catch(() => {}) }; addEventListener('focusin', early, { once: true }); return () => { removeEventListener('focusin', early); if (id.current) api()?.remove(id.current) } }, [])
  useImperativeHandle(ref, () => ({ token: async () => {
    if (!key) return ''
    try { await load() } catch { return '' }
    const t = api(), el = box.current; if (!t || !el) return ''
    return new Promise<string>(ok => {
      const late = setTimeout(() => done.current(''), 90e3); done.current = x => { clearTimeout(late); setAsk(false); done.current = () => {}; ok(x) }
      if (id.current) t.reset(id.current)
      else id.current = t.render(el, { sitekey: key, action: what, appearance: 'interaction-only', execution: 'execute', size: 'flexible', theme: 'light', callback: (x: string) => done.current(x), 'error-callback': () => { done.current(''); return true }, 'before-interactive-callback': () => setAsk(true), 'after-interactive-callback': () => setAsk(false), 'timeout-callback': () => done.current('') })
      t.execute(el)
    })
  } }), [what])
  return here ? createPortal(<div className={'robot' + (ask ? ' on' : '')}><p role="status">{ask && 'One quick check, then we go on.'}</p><div ref={box} /></div>, document.body) : null
}
