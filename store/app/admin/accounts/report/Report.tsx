'use client'
import { PrintIt } from '@/components/Paper'
import { minus, money, plus, supplies, sumOf, wayName, type Books, type Kind, type Way } from '@/lib/books'
import { isPreview, rupees, settings } from '@/lib/settings'
import { dateOf, monthName } from '@/lib/when'
/* One month on paper, for a file, a bank or an accountant. The same numbers as on the Accounts page. */
export function Report({ b, now }: { b: Books; now: string }) {
  const m = b.month.slice(0, 7), going = now.startsWith(m), lines = (l: [Kind, string][]) => l.filter(([k]) => b.sums[k]).map(([k, n]) => <tr key={k}><td>{n}</td><td>{money(b.sums[k]!)}</td></tr>), bought = supplies.filter(([k]) => b.sums[k]), ways = (['online', 'cod', 'shop'] as Way[]).filter(w => b.ways[w]), typed = b.lines.filter(l => l.src === 'spend' && !l.void)
  return (<>
    <article className="paper report">
      {isPreview && <p className="note">Practice numbers. The shop is not open yet.</p>}
      <header><div><p className="logo">{settings.mark}</p><p>{settings.legalName && <><b>{settings.legalName}</b><br /></>}<span style={{ whiteSpace: 'pre-line' }}>{settings.address}</span>{settings.state && <><br />{settings.state}</>}{settings.gstin && <><br />GSTIN {settings.gstin}</>}</p></div><div><h1>Monthly report</h1><p><b>{monthName(m)}</b>{going && <><br />Up to {dateOf(now + 'T00:00:00+05:30')}</>}</p></div></header>
      <table className="num sums2"><thead><tr><th>Sales</th><th>Amount</th></tr></thead><tbody>{lines(plus)}</tbody><tfoot><tr className="mid"><td>Sales, {b.orders} {b.orders === 1 ? 'order' : 'orders'}</td><td>{money(b.sales)}</td></tr></tfoot></table>
      <table className="num sums2"><thead><tr><th>What came off</th><th>Amount</th></tr></thead><tbody>{lines(minus)}</tbody><tfoot><tr className="mid"><td>Costs</td><td>{money(sumOf([b.profit, -b.sales]))}</td></tr><tr className="big"><td>{b.profit < 0 ? 'Loss' : 'Profit'}</td><td>{rupees(Math.abs(b.profit))}</td></tr></tfoot></table>
      {ways.length > 0 && <table className="num"><thead><tr><th>How it was sold</th><th>Orders</th><th>Sales</th><th>Left over</th></tr></thead><tbody>{ways.map(w => <tr key={w}><td><b>{wayName[w]}</b></td><td data-l="Orders">{b.ways[w]!.orders}</td><td data-l="Sales">{money(b.ways[w]!.sales)}</td><td data-l="Left over">{money(b.ways[w]!.profit)}</td></tr>)}</tbody></table>}
      {b.best.length > 0 && <table className="num"><thead><tr><th>Best sellers</th><th>Sold</th><th>Sales</th><th>After making</th></tr></thead><tbody>{b.best.map(x => <tr key={x.slug + x.name}><td><b>{x.name}</b>{x.what && `, ${x.what.toLowerCase()}`}</td><td data-l="Sold">{x.qty}</td><td data-l="Sales">{money(x.net)}</td><td data-l="After making">{money(x.left)}</td></tr>)}</tbody></table>}
      {bought.length > 0 && <table className="num sums2"><thead><tr><th>Bought for printing</th><th>Amount</th></tr></thead><tbody>{bought.map(([k, n]) => <tr key={k}><td>{n}</td><td>{rupees(-b.sums[k]!)}</td></tr>)}</tbody></table>}
      {b.gaps.length > 0 && <p className="note">{b.gaps.length} {b.gaps.length === 1 ? 'cost is' : 'costs are'} still missing, so the real profit is lower.</p>}
      <p className="soft">An order counts on the day it was packed and its invoice was made. Money that went back counts on the day of its credit note. {bought.length > 0 && 'Filament, electricity and boxes are part of making and packing, so they are listed but not taken off twice. '}{!b.costs.sure && 'Making, packing and payment fees use starting guesses. '}{typed.length > 0 && `${typed.length} ${typed.length === 1 ? 'expense was' : 'expenses were'} added by hand.`}</p>
    </article>
    <PrintIt back={'/admin/accounts?m=' + m} say="Back to Accounts" />
  </>)
}
