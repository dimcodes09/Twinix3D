'use client'
import { useEffect, useRef, useState } from 'react'
import { inr } from '@/lib/settings'
/* one bar per day, one colour, value on hover or focus, and the same numbers as a table */
export function DayBars({ data, label }: { data: { x: string; y: number }[]; label: string }) {
  const box = useRef<HTMLDivElement>(null), [w, setW] = useState(720), [on, setOn] = useState<number | null>(null)
  useEffect(() => { const o = new ResizeObserver(e => setW(e[0].contentRect.width)); o.observe(box.current!); return () => o.disconnect() }, [])
  const H = 230, left = 52, base = H - 26, top = 12, most = Math.max(...data.map(d => d.y), 1), unit = 10 ** Math.floor(Math.log10(most)), max = Math.ceil(most / unit) * unit, step = (w - left) / data.length, bw = Math.min(24, step - 3), y = (v: number) => base - v / max * (base - top), every = w < 520 ? 7 : 4
  return (
    <div className="chart" ref={box}>
      <svg role="group" aria-label={label} onPointerLeave={() => setOn(null)}>
        {[0, .5, 1].map(k => <g key={k} aria-hidden="true"><line x1={left} x2={w} y1={y(max * k)} y2={y(max * k)} stroke="#e2dde6" /><text x={0} y={y(max * k) + 4}>{inr(max * k)}</text></g>)}
        {data.map((d, i) => { const x = left + i * step, h = base - y(d.y), r = Math.min(4, h); return (
          <g key={d.x} tabIndex={0} aria-label={`${d.x}, ${inr(d.y)}`} onPointerEnter={() => setOn(i)} onFocus={() => setOn(i)} onBlur={() => setOn(null)}>
            <rect x={x} y={top} width={step} height={base - top} fill="transparent" />
            {h > 0 && <path className="bar" d={`M${x + (step - bw) / 2} ${base}v${-(h - r)}q0 ${-r} ${r} ${-r}h${bw - 2 * r}q${r} 0 ${r} ${r}v${h - r}z`} />}
            {i % every === 0 && <text x={x + step / 2} y={H - 4} textAnchor="middle">{d.x}</text>}
          </g>) })}
      </svg>
      {on !== null && <div className="tip" style={{ left: Math.min(w - 70, Math.max(70, left + (on + .5) * step)) }}>{data[on].x}: {inr(data[on].y)}</div>}
      <details><summary>Show as a table</summary><table className="num"><thead><tr><th>Day</th><th className="r">Sales</th></tr></thead><tbody>{data.map(d => <tr key={d.x}><td>{d.x}</td><td className="r">{inr(d.y)}</td></tr>)}</tbody></table></details>
    </div>
  )
}
