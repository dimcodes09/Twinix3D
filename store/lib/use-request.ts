'use client'
import { useEffect, useRef, useState } from 'react'
import { seeRequest } from '@/app/request/actions'
import type { RqView } from './requests'
/* reads the request named in the address: #RQ1001.secret, or #RQ1001 for a signed-in customer. undefined = still looking, null = not found */
export function useRequest() {
  const [at, setAt] = useState<string>(), [r, setR] = useState<RqView | null>(), [down, setDown] = useState(false), [n, again] = useState(0), last = useRef(0)
  useEffect(() => { const f = () => { setR(undefined); setDown(false); setAt(location.hash.slice(1)); scrollTo({ top: 0, behavior: 'instant' }) }; f(); addEventListener('hashchange', f); return () => removeEventListener('hashchange', f) }, [])
  useEffect(() => {
    if (at === undefined) return; if (!at) return setR(null)
    const [no, key] = at.split('.'); let on = true; last.current = Date.now()
    seeRequest(no, key).then(x => { if (on) { setR(x); setDown(false) } }).catch(() => { if (on) setDown(true) }); return () => { on = false }
  }, [at, n])
  // an answer may have come while they were in another tab
  useEffect(() => { const f = () => { if (!document.hidden && last.current && Date.now() - last.current > 20_000) again(x => x + 1) }; document.addEventListener('visibilitychange', f); return () => document.removeEventListener('visibilitychange', f) }, [])
  return { r, at: at ?? '', down, retry: () => again(x => x + 1) }
}
