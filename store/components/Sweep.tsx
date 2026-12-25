'use client'
import { useRef } from 'react'
/* background that wipes upward when the theme changes */
export function Sweep({ bg }: { bg: string }) {
  const last = useRef({ now: bg, old: bg, n: 0 })
  if (last.current.now !== bg) last.current = { now: bg, old: last.current.now, n: last.current.n + 1 }
  const { old, n } = last.current
  return <><div className="field" style={{ background: old }} /><div key={n} className={n ? 'field sweep' : 'field'} style={{ background: bg }} /></>
}
/* the giant product name, letters rising one by one */
export const Word = ({ text, as: T = 'h1' }: { text: string; as?: 'h1' | 'div' }) => (
  <T className="word" style={{ '--fit': Math.min(34, 132 / Math.max(text.length, 3)) } as React.CSSProperties} aria-label={text}>
    <span key={text} aria-hidden="true">{[...text].map((c, i) => <i key={i} style={{ animationDelay: i * 45 + 'ms' }}>{c === ' ' ? '\u00a0' : c}</i>)}</span>
  </T>
)
