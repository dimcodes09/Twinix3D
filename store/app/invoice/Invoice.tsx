'use client'
import { L } from '@/components/L'
import { Shell } from '@/components/Shell'
import { colour } from '@/lib/colours'
import { material } from '@/lib/materials'
import { day } from '@/lib/sample'
import { inr, isPreview, settings } from '@/lib/settings'
import { useOrder } from '@/lib/use-order'
export function Invoice() {
  const { o, at, down, retry } = useOrder()
  if (!o) return <Shell><div className="page">{down ? <div className="empty"><h2>We could not load your invoice</h2><button type="button" className="btn press" onClick={retry}>Try again</button></div> : o === null ? <div className="empty"><h2>No invoice here</h2><p>Open it from your order.</p><L className="btn press" href="/order">Track an order</L></div> : <><h1 className="vh">Invoice</h1><p className="waiting" role="status">Getting your invoice</p></>}</div></Shell>
  const gst = Math.round(o.total * 18 / 118), rows: [string, number][] = [[`Coupon ${o.coupon}`, -o.couponOff], ['Discount for paying online', -o.prepaidOff], ['Delivery', o.shipping]]
  return (
    <Shell><div className="page invoice">
      <header><div><span className="logo">{settings.mark}</span><p>[Business address]<br />GSTIN [added after registration]</p></div><div><h1>Invoice</h1><p>{o.no}, {day(o.at)} {o.at.slice(0, 4)}</p></div></header>
      <p><b>Billed to</b><br />{o.name}<br />{o.place}</p>
      <table className="num"><thead><tr><th>Item</th><th>Qty</th><th>Price</th><th>Amount</th></tr></thead><tbody>{o.lines.map((l, i) => <tr key={i}><td>{l.name}, {l.what.toLowerCase()}<br /><span className="soft">{colour(l.colour).name}, {l.sizeName.toLowerCase()}, {material(l.mat).name}</span></td><td>{l.qty}</td><td>{inr(l.price)}</td><td>{inr(l.price * l.qty)}</td></tr>)}</tbody>
        <tfoot>{rows.filter(r => r[1]).map(([n, v]) => <tr key={n}><td colSpan={3}>{n}</td><td>{v < 0 ? '−' : ''}{inr(Math.abs(v))}</td></tr>)}<tr className="big"><td colSpan={3}>Total</td><td>{inr(o.total)}</td></tr><tr><td colSpan={3}>GST included, at 18%</td><td>{inr(gst)}</td></tr></tfoot></table>
      <p className="soft">Sample invoice. The GST rate and HSN code are confirmed by your CA before launch.</p>
      <div className="noprint" style={{ display: 'flex', gap: 10 }}>{!isPreview && <button type="button" className="btn press" onClick={() => print()}>Print or save as PDF</button>}<L className="btn line press" href={'/order#' + at}>Back to order</L></div>
    </div></Shell>
  )
}
