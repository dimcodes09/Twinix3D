'use client'
import { useEffect, useState } from 'react'
import { seeOrder } from '@/app/checkout/actions'
import { refOf } from '@/lib/orders'
import { finish, saved } from '@/lib/store'
import { L } from './L'
/* Someone paid and closed the browser before we could say thank you. Tell them now, so they do not order again. */
export function Unfinished() {
  const [done, setDone] = useState('')
  useEffect(() => {
    const { now } = saved(); if (!now?.no) return; let on = true
    seeOrder(now.no, now.key).then(o => { if (on && o && !['unpaid', 'expired'].includes(o.status)) { finish(now); setDone(refOf(o.no, now.key)) } }).catch(() => {})
    return () => { on = false }
  }, []) // once, when the page opens. eslint-disable-line
  return done ? <p className="note" role="status" style={{ marginBottom: 28 }}>Your last order went through. <L className="link" href={'/order#' + done}>See order {done.split('.')[0]}</L></p> : null
}
