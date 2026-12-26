/* Sample shop data for the preview. One order list feeds every admin page, so all totals agree. Replaced by real orders in step 5. */
import { colours } from './colours'
import { starters } from './starters'
import { settings } from './settings'
import type { OrderView } from './orders'

export const TODAY = '2026-12-25'
export const stages = ['Confirmed', 'Printing', 'Packed', 'Shipped', 'Delivered'] as const
const product = (slug: string) => starters.find(p => p.slug === slug)
export type Sale = { id: string; day: string; slug: string; colour: string; size: number; qty: number; who: string; city: string; pay: 'Online' | 'COD' | 'Offline'; status: (typeof stages)[number] | 'Returned' | 'Cancelled'; off: number }

let seed = 20261225
const R = () => (seed = (seed * 16807) % 2147483647) / 2147483647
const pick = <T,>(a: readonly T[]) => a[Math.floor(R() * a.length)]
const who = ['Asha P.', 'Rohan M.', 'Meera S.', 'Kabir J.', 'Tara N.', 'Dev R.', 'Isha K.', 'Farhan A.', 'Nikita B.', 'Joel D.', 'Pooja V.', 'Samar G.', 'Leela C.', 'Arjun T.', 'Zoya H.', 'Vikram L.']
const city = ['Pune', 'Mumbai', 'Bengaluru', 'Delhi', 'Hyderabad', 'Chennai', 'Kolkata', 'Jaipur', 'Kochi', 'Indore', 'Nagpur', 'Ahmedabad']
const favourites = ['gaja', 'gaja', 'gaja', 'ashta', 'ashta', 'ashta', 'chand', 'chand', 'billi', 'billi', 'gamla', 'gamla', 'lehar', 'jaali', 'diya', 'heera', 'phool']

export const sales: Sale[] = []
for (let d = 54; d >= 0; d--) {
  const day = new Date(Date.UTC(2026, 11, 25) - d * 864e5).toISOString().slice(0, 10), n = Math.floor(R() * (d < 20 ? 4 : 3)) + (d % 7 === 5 ? 1 : 0)
  for (let k = 0; k < n; k++) {
    const p = product(pick(favourites))!, r = R()
    const status = d > 8 ? (r < .05 ? 'Returned' : r < .08 ? 'Cancelled' : 'Delivered') : d > 5 ? 'Shipped' : d > 3 ? 'Packed' : d > 1 ? 'Printing' : 'Confirmed'
    const pay = r > .93 ? 'Offline' : r > .62 ? 'COD' : 'Online'
    sales.push({ id: 'TX' + (940 + sales.length), day, slug: p.slug, colour: R() < .5 ? p.colour : pick(colours).id, size: R() < .8 ? 0 : p.sizes.length - 1, qty: R() < .85 ? 1 : 2, who: pick(who), city: pick(city), pay, status, off: pay === 'Online' ? settings.prepaidOff : 0 })
  }
}
sales.reverse() // newest first

const GST = 18, GRAM = 1.1, HOUR = 6, PACK = 25, COURIER = 41, FEE = 2.36 // sample rates
/* the profit rule from the plan, for one order */
export function moneyOf(s: Sale) {
  const p = product(s.slug)!, size = p.sizes[s.size], grow = (size.mm / p.sizes[0].mm) ** 2, dead = s.status === 'Cancelled', back = s.status === 'Returned'
  const price = dead ? 0 : (p.price + size.add) * s.qty, off = Math.round(price * s.off / 100), paid = price - off, gst = Math.round(back ? 0 : paid * GST / (100 + GST))
  const making = dead ? 0 : Math.round((p.grams * GRAM + p.hours * HOUR) * grow * s.qty), pack = dead ? 0 : PACK, ship = dead || s.pay === 'Offline' ? 0 : COURIER * (back ? 2 : 1), fee = s.pay === 'Online' && !dead ? Math.round(paid * FEE) / 100 : 0, refund = back ? paid : 0
  return { price, off, paid, gst, making, pack, ship, fee, refund, profit: paid - gst - making - pack - ship - fee - refund }
}
export type Entry = { day: string; what: string; kind: 'Sale' | 'Expense'; group: string; amount: number }
export const expenses: Entry[] = [
  { day: '2026-12-22', what: 'New nozzles, 0.4 mm, pack of 5', kind: 'Expense', group: 'Maintenance', amount: 640 }, { day: '2026-12-18', what: 'Two failed prints', kind: 'Expense', group: 'Failed prints', amount: 310 },
  { day: '2026-12-12', what: 'Instagram ads', kind: 'Expense', group: 'Ads', amount: 1500 }, { day: '2026-12-05', what: 'Website and database', kind: 'Expense', group: 'Software', amount: 740 }, { day: '2026-12-03', what: 'Build plate glue', kind: 'Expense', group: 'Maintenance', amount: 220 },
  { day: '2026-11-20', what: 'Instagram ads', kind: 'Expense', group: 'Ads', amount: 1200 }, { day: '2026-11-11', what: 'Failed print', kind: 'Expense', group: 'Failed prints', amount: 160 }, { day: '2026-11-05', what: 'Website and database', kind: 'Expense', group: 'Software', amount: 740 },
]
export function report(month: string, extra: Entry[] = []) {
  const s = sales.filter(x => x.day.startsWith(month)), sum = (k: keyof ReturnType<typeof moneyOf>) => s.reduce((a, x) => a + moneyOf(x)[k], 0), e = [...extra, ...expenses].filter(x => x.day.startsWith(month))
  const offline = e.filter(x => x.kind === 'Sale').reduce((a, x) => a + x.amount, 0), other = e.filter(x => x.kind === 'Expense').reduce((a, x) => a + x.amount, 0)
  const row = { orders: s.filter(x => x.status !== 'Cancelled').length, sales: sum('price') + offline, off: sum('off'), refund: sum('refund'), gst: sum('gst') + Math.round(offline * GST / (100 + GST)), making: sum('making'), pack: sum('pack'), ship: sum('ship'), fee: sum('fee'), other }
  return { ...row, profit: row.sales - row.off - row.refund - row.gst - row.making - row.pack - row.ship - row.fee - row.other }
}
export const best = (month: string) => starters.map(p => ({ p, n: sales.filter(s => s.slug === p.slug && s.day.startsWith(month) && s.status !== 'Cancelled').reduce((a, s) => a + s.qty, 0) })).sort((a, b) => b.n - a.n)

export const spools = colours.map((c, i) => ({ ...c, left: [820, 1640, 2300, 410, 960, 140, 1210, 700, 1900, 530, 1100, 90, 1480, 640, 780, 1000, 260, 890, 1300, 570, 2650, 750, 980, 3100, 450, 620, 1700, 380][i] }))
export const LOW = 300 // grams

export const requests = [
  { id: 'RQ214', day: '2026-12-25', who: 'Meera S.', kind: 'Custom', what: 'Wall bracket for a router', file: 'router_bracket.stl', size: '142 × 60 × 38 mm', grams: 65, qty: 1, colour: 'koyla', mat: 'PETG', note: 'Holes must be exactly 5 mm.', status: 'New' },
  { id: 'RQ213', day: '2026-12-24', who: 'Kabir J.', kind: 'Bulk', what: 'Ashta for a school fair', file: '', size: '70 mm tall', grams: 78, qty: 60, colour: 'aasmaan', mat: 'PLA', note: 'Mixed blues are fine. Needed by 14 January.', status: 'New' },
  { id: 'RQ211', day: '2026-12-22', who: 'Tara N.', kind: 'Custom', what: 'My dog as a figurine', file: 'photo_simba.jpg', size: 'About 100 mm', grams: 90, qty: 1, colour: 'chai', mat: 'PLA', note: 'From a photo. Please show me the 3D shape first.', status: 'Quoted' },
  { id: 'RQ208', day: '2026-12-19', who: 'Farhan A.', kind: 'Bulk', what: 'Name stands with a logo', file: 'stand_v3.3mf', size: '180 × 40 × 60 mm', grams: 48, qty: 25, colour: 'doodh', mat: 'PLA', note: 'Logo in Neel.', status: 'Accepted' },
]
/* one finished and one running order, so the customer pages have something to show */
const demo = (no: string, at: string, status: OrderView['status'], shipping: number, lines: [string, string, number][]): OrderView => {
  const l = lines.map(([slug, colour, size]) => { const p = product(slug)!; return { slug, name: p.name, what: p.what, colour, size, sizeName: p.sizes[size].name, mat: 'pla' as const, price: p.price + p.sizes[size].add, qty: 1 } }), items = l.reduce((s, x) => s + x.price, 0), prepaidOff = Math.round(items * settings.prepaidOff / 100)
  return { no, at, status, pay: 'online', items, coupon: null, couponOff: 0, prepaidOff, shipping, total: items - prepaidOff + shipping, days: 3, name: 'Sample customer', place: 'Pune 411001', paid: true, holdUntil: null, lines: l, sample: true }
}
export const demoOrders: OrderView[] = [
  demo('TX1038', '2026-12-23T09:20:00.000Z', 'printing', 0, [['ashta', 'firozi', 1], ['heera', 'raat', 0]]),
  demo('TX0991', '2026-12-08T12:05:00.000Z', 'delivered', 0, [['chand', 'doodh', 0]]),
]
/* a day in India: an order made at 1 am is not from the day before */
export const day = (iso: string) => new Date(iso.length > 10 ? iso : iso + 'T00:00:00+05:30').toLocaleDateString('en-IN', { day: 'numeric', month: 'short', timeZone: 'Asia/Kolkata' })
