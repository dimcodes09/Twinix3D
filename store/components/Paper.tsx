'use client'
import { colour } from '@/lib/colours'
import { stateCode } from '@/lib/contact'
import { material } from '@/lib/materials'
import type { Bill } from '@/lib/orders'
import { inr, inr2, isPreview } from '@/lib/settings'
import { L } from './L'
const ut = ['Andaman and Nicobar Islands', 'Chandigarh', 'Dadra and Nagar Haveli and Daman and Diu', 'Ladakh', 'Lakshadweep'] // their half of the tax is called UTGST
const place = (s: string) => stateCode[s] ? `${s} (${stateCode[s]})` : s
/* An invoice, on screen and on paper. It shows only what was written down when it was made. */
export function Paper({ b }: { b: Bill }) {
  const s = b.seller, to = b.buyer, tax = !!s.gstin, off = b.lines.some(l => l.off > 0), day = new Date(b.at).toLocaleDateString('en-IN', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'Asia/Kolkata' })
  const sums: [string, number][] = tax ? [['Before GST', b.taxable], ...(b.interstate ? [['IGST', b.igst]] : [['CGST', b.cgst], [ut.includes(s.state) ? 'UTGST' : 'SGST', b.sgst]]) as [string, number][]] : []
  const half = ut.includes(s.state) ? 'UTGST' : 'SGST', kind = b.interstate ? 'IGST' : 'CGST + ' + half, pct = (n: number) => b.interstate ? `${n}%` : `${n / 2}% + ${n / 2}%`
  const span = 3 + (tax ? 3 : 0) + (off ? 1 : 0)
  return (
    <article className="paper">
      {isPreview && <p className="note">Test invoice. This shop is not open yet, so nothing was sold.</p>}
      <header><div><p className="logo">{s.brand}</p><p><b>{s.name}</b><br /><span style={{ whiteSpace: 'pre-line' }}>{s.address}</span><br />{place(s.state)}{tax && <><br />GSTIN {s.gstin}</>}{s.email && <><br />{s.email}</>}</p></div>
        <div><h1>{tax ? 'Tax invoice' : 'Invoice'}</h1><p>Number <b>{b.no}</b><br />{day}<br />Order {b.order}<br />{b.paid === 'cod' ? 'Cash on delivery' : 'Paid online'}</p></div></header>
      <p><b>Billed and delivered to</b><br />{to.name}<br />{to.line}<br />{to.city}, {place(to.state)} {to.pin}<br />{to.phone}{to.gstin && <><br />GSTIN {to.gstin}</>}</p>
      <table className="num"><thead><tr><th>Item</th>{tax && <th>HSN</th>}<th>Qty</th><th>Price</th>{off && <th>Discount</th>}{tax && <><th>Before GST</th><th>{kind}</th></>}<th>Amount</th></tr></thead>
        <tbody>{b.lines.map((l, i) => <tr key={i}><td><b>{l.name}</b>{l.what && `, ${l.what.toLowerCase()}`}{l.colour && l.mat && <small>{colour(l.colour).name}, {l.size!.toLowerCase()}, {material(l.mat).name}</small>}</td>{tax && <td data-l="HSN">{l.hsn}</td>}<td data-l="Qty">{l.mat ? `${l.qty} ${l.qty === 1 ? 'pc' : 'pcs'}` : ''}</td><td data-l="Price">{inr(l.price)}</td>{off && <td data-l="Discount">{l.off ? '−' + inr2(l.off) : ''}</td>}{tax && <><td data-l="Before GST">{inr2(l.taxable)}</td><td data-l={`${kind}, ${pct(l.rate)}`}>{inr2(l.tax)}<small className="pct">{pct(l.rate)}</small></td></>}<td data-l="Amount">{inr2(l.net)}</td></tr>)}</tbody>
        <tfoot>{sums.map(([n, v]) => <tr key={n}><td colSpan={span}>{n}</td><td>{inr2(v)}</td></tr>)}<tr className="big"><td colSpan={span}>Total</td><td>{inr(b.total)}</td></tr></tfoot></table>
      <p className="soft">{tax && `Prices include GST. Place of supply: ${place(to.state)}. Reverse charge: no. `}Made by computer, so it needs no signature.</p>
    </article>
  )
}
export const PrintIt = ({ back }: { back: string }) => <div className="noprint printrow"><button type="button" className="btn press" onClick={() => print()}>Print or save as PDF</button><L className="btn line press" href={back}>Back to the order</L></div>
