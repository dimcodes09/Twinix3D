'use client'
import { useEffect, useState } from 'react'
import { seeBill } from '@/app/order/actions'
import { L } from '@/components/L'
import { CreditPaper, Paper, PrintIt } from '@/components/Paper'
import { Shell } from '@/components/Shell'
import type { Bill, Credit } from '@/lib/orders'
/* bill: null = the order is there, but not packed yet. got null = no such order for this visitor */
export function Invoice() {
  const [at, setAt] = useState<string>(), [got, setGot] = useState<{ bill: Bill | null; credits: Credit[] } | null>(), [down, setDown] = useState(false), [n, again] = useState(0)
  useEffect(() => { const f = () => { setGot(undefined); setAt(location.hash.slice(1)); scrollTo({ top: 0, behavior: 'instant' }) }; f(); addEventListener('hashchange', f); return () => removeEventListener('hashchange', f) }, [])
  useEffect(() => { if (at === undefined) return; setDown(false); let on = true; const [no, key] = at.split('.'); seeBill(no, key).then(x => { if (on) setGot(x) }, () => { if (on) setDown(true) }); return () => { on = false } }, [at, n])
  // the name a saved PDF gets
  useEffect(() => { if (got?.bill) document.title = `Invoice ${got.bill.no.replaceAll('/', '-')}` }, [got])
  if (got?.bill) return <Shell><div className="page"><Paper b={got.bill} />{got.credits.map(c => <CreditPaper key={c.no} c={c} b={got.bill!} />)}<PrintIt back={'/order#' + at} /></div></Shell>
  return <Shell><div className="page"><h1 className="vh">Invoice</h1>{down ? <div className="empty"><h2>We could not load your invoice</h2><p>Check your internet and try again.</p><button type="button" className="btn press" onClick={() => again(n + 1)}>Try again</button></div>
    : got === undefined ? <p className="waiting" role="status">Getting your invoice</p>
    : got === null ? <div className="empty"><h2>No invoice here</h2><p>Open it from your order, or from the link in our email.</p><L className="btn press" href="/order">Track an order</L></div>
    : <div className="empty"><h2>Not made yet</h2><p>We make the invoice when we pack your order. You find it here then, and in the email that says it is on its way.</p><L className="btn press" href={'/order#' + at}>Back to the order</L></div>}</div></Shell>
}
