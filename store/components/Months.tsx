'use client'
import { useEffect, useRef, useState } from 'react'
import { money } from '@/lib/books'
import { inr } from '@/lib/settings'
import { monthName } from '@/lib/when'
type Row = { m: string; sales: number; profit: number }
const both = [['sales', 'Sales'], ['profit', 'Profit']] as const, short = (m: string) => monthName(m).slice(0, 3)
/* Two bars a month on one scale: sales, and what was left of them. A loss hangs below the line. Values on hover, focus or tap, and in the table. */
export function Months({ data }: { data: Row[] }) {
  const box = useRef<HTMLDivElement>(null), [w, setW] = useState(900), [on, setOn] = useState<number | null>(null)
  useEffect(() => { const o = new ResizeObserver(e => setW(e[0].contentRect.width)); o.observe(box.current!); return () => o.disconnect() }, [])
  const H = 250, top = 12, foot = H - 28, left = 62, step = (w - left) / data.length, bw = Math.min(22, (step - 8) / 2)
  // round steps, so the lines stand at numbers people use
  const hi = Math.max(...data.map(d => Math.max(d.sales, d.profit)), 0), lo = Math.min(...data.map(d => Math.min(d.sales, d.profit)), 0), raw = Math.max(hi - lo, 100) / 4, ten = 10 ** Math.floor(Math.log10(raw)), unit = [1, 2, 5, 10].map(k => k * ten).find(k => k >= raw)!, max = Math.ceil(hi / unit) * unit || unit, min = Math.floor(lo / unit) * unit, y = (v: number) => foot - (v - min) / (max - min) * (foot - top), zero = y(0)
  const bar = (x: number, v: number) => { const h = Math.abs(y(v) - zero), r = Math.min(4, h, bw / 2), s = v < 0 ? 1 : -1; return `M${x} ${zero}v${s * (h - r)}q0 ${s * r} ${r} ${s * r}h${bw - 2 * r}q${r} 0 ${r} ${-s * r}v${-s * (h - r)}z` }
  return (
    <div className="chart months" ref={box}>
      <div className="legend">{both.map(([k, n]) => <span key={k}><i className={k} />{n}</span>)}</div>
      <div style={{ position: 'relative' }}><svg role="group" aria-label="Sales and profit by month" style={{ height: H }} onPointerLeave={() => setOn(null)}>
        {Array.from({ length: Math.round((max - min) / unit) + 1 }, (_, i) => min + i * unit).map(v => <g key={v} aria-hidden="true"><line x1={left} x2={w} y1={y(v)} y2={y(v)} stroke={v ? '#e2dde6' : '#a59cab'} /><text x={0} y={y(v) + 4}>{v < 0 ? '−' : ''}{inr(Math.abs(v))}</text></g>)}
        {data.map((d, i) => { const x = left + i * step, a = x + step / 2 - bw - 1; return (
          <g key={d.m} tabIndex={0} aria-label={`${monthName(d.m)}: sales ${money(d.sales)}, profit ${money(d.profit)}`} className={on === i ? 'on' : ''} onPointerEnter={() => setOn(i)} onPointerDown={() => setOn(i)} onFocus={() => setOn(i)} onBlur={() => setOn(null)}>
            <rect x={x} y={top} width={step} height={foot - top} rx={8} />
            {Math.abs(y(d.sales) - zero) > .5 && <path className="sales" d={bar(a, d.sales)} />}{Math.abs(y(d.profit) - zero) > .5 && <path className="profit" d={bar(a + bw + 2, d.profit)} />}
            {(w > 560 || (data.length - 1 - i) % 2 === 0) && <text x={x + step / 2} y={H - 6} textAnchor="middle">{short(d.m)}</text>}
          </g>) })}
      </svg>
      {on !== null && <div className="tip" style={{ left: Math.min(w - 92, Math.max(92, left + (on + .5) * step)) }}>{monthName(data[on].m)}{both.map(([k, n]) => <span key={k}><i className={k} />{n} <b>{money(data[on][k])}</b></span>)}</div>}</div>
      <details><summary>Show as a table</summary><table className="num"><thead><tr><th>Month</th><th className="r">Sales</th><th className="r">Profit</th></tr></thead><tbody>{data.map(d => <tr key={d.m}><td>{monthName(d.m)}</td><td className="r">{money(d.sales)}</td><td className="r">{money(d.profit)}</td></tr>)}</tbody></table></details>
    </div>
  )
}
