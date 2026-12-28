import { rupees } from './settings'
/* What accounts() in the database answers for one month. Every page and the printed report read only this, so they cannot disagree. */
export type Kind = 'pieces' | 'delivery' | 'off' | 'back' | 'gst' | 'making' | 'again' | 'wasted' | 'packing' | 'courier' | 'fee' | Grp
export type Grp = 'filament' | 'power' | 'boxes' | 'courier' | 'repair' | 'ads' | 'software' | 'rent' | 'other'
export type Way = 'online' | 'cod' | 'shop'
export type Line = { day: string; kind: Kind | 'sale'; way: Way | null; amount: number; counts: boolean; ref: string; say: string; src: '' | 'spend' | 'sale'; id: number | null; void: boolean }
export type Gap = { kind: 'sent' | 'back' | 'again' | 'making'; no: string; n: number; say: string; since: string }
export type Costs = { gram: number; hour: number; pack: number; fee: number; sure: boolean }
export type Best = { slug: string; name: string; what: string; colour: string; here: boolean; qty: number; net: number; left: number }
export type Books = {
  month: string; sums: Partial<Record<Kind, number>>; sales: number; profit: number; orders: number; ways: Partial<Record<Way, { orders: number; sales: number; profit: number }>>; days: Record<string, number>; best: Best[]
  months: { m: string; sales: number; profit: number }[]; lines: Line[]; way: { no: string; way: Way; amount: number; since: string }[]; arrived: { id: number; no: string; way: Way; amount: number; day: string }[]; gaps: Gap[]; costs: Costs; hint: { hour: number | null; pack: number | null; gram: number }
}
/* what a gram and an hour cost, for guessing a making cost */
export type Rates = { hour: number; pla: number; petg: number; resin: number }

export const wayName: Record<Way, string> = { online: 'Online', cod: 'Cash on delivery', shop: 'Offline' }
export const plus: [Kind, string][] = [['pieces', 'Pieces sold'], ['delivery', 'Delivery, paid by customers'], ['off', 'Discounts'], ['back', 'Refunds and refused orders']]
export const minus: [Kind, string][] = [['gst', 'GST to pay'], ['making', 'Making the pieces'], ['again', 'New pieces for broken ones'], ['wasted', 'Wasted filament'], ['packing', 'Packing'], ['courier', 'Courier'], ['fee', 'Payment fees'], ['repair', 'Repairs and parts'], ['ads', 'Ads'], ['software', 'Website and software'], ['rent', 'Rent'], ['other', 'Other']]
/* already part of what a piece cost to make, so they are not taken off a second time */
export const supplies: [Grp, string][] = [['filament', 'Filament'], ['power', 'Electricity'], ['boxes', 'Boxes and tape']]
export const kindName = Object.fromEntries([...plus, ...minus, ...supplies, ['sale', 'Sale']]) as Record<Line['kind'], string>
/* what can be typed in, and what happens with it */
export const groups: [Grp, string, string][] = [
  ['filament', 'Filament', 'Goes on your filament shelf. The price counts when a piece is printed, so it is not taken off your profit twice.'],
  ['power', 'Electricity', 'Shown under “Bought for printing”. It is already in the making cost of every piece.'],
  ['boxes', 'Boxes and tape', 'Shown under “Bought for printing”. It is already in the packing cost of every order.'],
  ['courier', 'Courier', 'Only what is not on a parcel yet. Parcels booked with Shiprocket are written down by themselves.'],
  ['repair', 'Repairs and parts', 'Nozzles, plates, glue, a new belt.'], ['ads', 'Ads', 'Instagram, flyers, a stall at a market.'], ['software', 'Website and software', 'Hosting, the web address, apps you pay for.'], ['rent', 'Rent', ''], ['other', 'Other', 'Anything else the business paid for.'],
]
export const money = (n: number) => (n < -.004 ? '−' : '') + rupees(Math.abs(n))
export const sumOf = (l: number[]) => Math.round(l.reduce((s, x) => s + x, 0) * 100) / 100
/* the 12 months up to this one, with the empty ones too */
export function year(b: Pick<Books, 'month' | 'months'>) {
  const [y, m] = b.month.split('-').map(Number), have = new Map(b.months.map(x => [x.m, x]))
  return Array.from({ length: 12 }, (_, i) => { const d = new Date(Date.UTC(y, m - 12 + i, 1)).toISOString().slice(0, 7); return have.get(d) ?? { m: d, sales: 0, profit: 0 } })
}
export const okMonth = (v: unknown, now: string): v is string => typeof v === 'string' && /^20\d\d-(0[1-9]|1[0-2])$/.test(v) && v <= now
