'use client'
import { useEffect, useState } from 'react'
import { seeOrder } from '@/app/checkout/actions'
import type { OrderView } from './orders'
import { demoOrders } from './sample'
import { isPreview } from './settings'
/* reads the order named in the address: #TX2001.secret, or #TX2001 for a signed-in customer. undefined = still looking, null = not found */
export function useOrder() {
  const [at, setAt] = useState<string>(), [o, setO] = useState<OrderView | null>(), [down, setDown] = useState(false), [n, again] = useState(0)
  useEffect(() => { const f = () => { setO(undefined); setDown(false); setAt(location.hash.slice(1)); scrollTo({ top: 0, behavior: 'instant' }) }; f(); // a # link does not start at the top by itself
    addEventListener('hashchange', f); return () => removeEventListener('hashchange', f) }, [])
  useEffect(() => {
    if (at === undefined) return; if (!at) return setO(x => x ?? null) // found by number and email: it stays when they come back to the tab
    const [no, key] = at.split('.'), demo = isPreview && demoOrders.find(x => x.no === at); if (demo) return setO(demo)
    let on = true; seeOrder(no, key).then(x => { if (on) { setO(x); setDown(false) } }).catch(() => { if (on) setDown(true) }); return () => { on = false }
  }, [at, n])
  // back on this tab after a while: the order may have moved on
  useEffect(() => { let left = 0; const f = () => { if (document.hidden) left = Date.now(); else if (left && Date.now() - left > 30_000) again(x => x + 1) }; document.addEventListener('visibilitychange', f); return () => document.removeEventListener('visibilitychange', f) }, [])
  return { o, at: at ?? '', down, show: setO, retry: () => again(x => x + 1) }
}
