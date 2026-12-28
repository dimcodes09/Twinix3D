/* Two sample orders, so the order page has something to show before the first real one. */
import { starters } from './starters'
import { settings } from './settings'
import type { OrderView } from './orders'

export const stages = ['Confirmed', 'Printing', 'Packed', 'Shipped', 'Delivered'] as const
const product = (slug: string) => starters.find(p => p.slug === slug)

/* one finished and one running order, so the customer pages have something to show */
const demo = (no: string, at: string, status: OrderView['status'], shipping: number, lines: [string, string, number][]): OrderView => {
  const l = lines.map(([slug, colour, size]) => { const p = product(slug)!; return { slug, name: p.name, what: p.what, colour, size, sizeName: p.sizes[size].name, mat: 'pla' as const, price: p.price + p.sizes[size].add, qty: 1 } }), items = l.reduce((s, x) => s + x.price, 0), prepaidOff = Math.round(items * settings.prepaidOff / 100)
  return { no, at, status, pay: 'online', items, coupon: null, couponOff: 0, prepaidOff, shipping, total: items - prepaidOff + shipping, days: 3, name: 'Sample customer', place: 'Pune 411001', paid: true, holdUntil: null, lines: l, sample: true }
}
export const demoOrders: OrderView[] = [
  demo('TX1038', '2026-12-23T09:20:00.000Z', 'printing', 0, [['ashta', 'firozi', 1], ['heera', 'raat', 0]]),
  demo('TX0991', '2026-12-08T12:05:00.000Z', 'delivered', 0, [['chand', 'doodh', 0]]),
]
