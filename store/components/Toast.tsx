'use client'
import { useEffect, useState } from 'react'
import { L } from './L'
/* n goes up each time something is added */
export function Toast({ n }: { n: number }) {
  const [show, setShow] = useState(false)
  useEffect(() => { if (!n) return; setShow(true); const t = setTimeout(() => setShow(false), 3200); return () => clearTimeout(t) }, [n])
  return <div role="status">{show && <div className="toast" key={n}>Added to your bag <L href="/bag">View bag</L></div>}</div>
}
