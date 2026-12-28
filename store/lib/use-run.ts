'use client'
import { useRef, useState } from 'react'
export const NET = 'We could not reach the shop. Check your internet and try again.'
/* One button, one action: nothing runs twice, and what went wrong is shown. The action answers with a problem in plain words, or nothing. */
export function useRun() {
  const [busy, setBusy] = useState(false), [err, setErr] = useState(''), [done, setDone] = useState(''), on = useRef(false)
  const run = async (f: () => Promise<string | undefined>, say = '') => { if (on.current) return false; on.current = true; setBusy(true); setErr(''); setDone(''); const bad = await f().catch(() => NET); on.current = false; setBusy(false); if (bad) setErr(bad); else setDone(say); return !bad }
  return { busy, err, done, run, setErr, setDone }
}
/* A number for a form, so pressing twice writes one line. By hand, because randomUUID is missing on a page without https, like the shop opened on a phone at home */
export const newKey = () => { const b = crypto.getRandomValues(new Uint8Array(16)); b[6] = b[6] & 15 | 64; b[8] = b[8] & 63 | 128; return [...b].map((x, i) => ([4, 6, 8, 10].includes(i) ? '-' : '') + x.toString(16).padStart(2, '0')).join('') }
/* "1,250.50" becomes 1250.5. Anything that is not a number becomes NaN */
export const toMoney = (v: string) => { const t = v.replace(/[₹,\s]/g, ''); return /^\d+(\.\d{1,2})?$/.test(t) ? +t : NaN }
