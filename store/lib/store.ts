'use client'
/* Bag, wishlist and test orders. Kept in this browser only until orders move to the database in step 4. */
import { useSyncExternalStore } from 'react'
import type { MatId } from './materials'
import { anyProduct, product, readyQty, type Pick, type Product } from './products'
import { settings } from './settings'

export type Line = { slug: string; colour: string; size: number; mat: MatId; qty: number }
export type Order = { id: string; at: string; lines: Line[]; total: number; pay: 'online' | 'cod'; name: string; place: string; step: number }
type State = { bag: Line[]; wish: string[]; orders: Order[]; coupon: string }
const EMPTY: State = { bag: [], wish: [], orders: [], coupon: '' }, KEY = 'twinix-1'

let state = EMPTY, ready = false
const subs = new Set<() => void>()
function read(): State {
  try {
    const s = { ...EMPTY, ...JSON.parse(localStorage.getItem(KEY) || '{}') } as State
    const fix = (l: Line) => ({ ...l, mat: l.mat ?? 'pla' }) // bags from before there were materials
    const known = (l: Line, p = product(l.slug)) => !!p?.sizes[l.size] && p.mats.some(m => m.id === l.mat) && l.qty > 0
    return { ...s, bag: s.bag.map(fix).filter(l => known(l)), wish: s.wish.filter(w => product(w)), orders: s.orders.map(o => ({ ...o, lines: o.lines.map(fix) })).filter(o => o.lines.every(l => known(l, anyProduct(l.slug)))) }
  } catch { return EMPTY }
}
const emit = () => subs.forEach(f => f())
function save(next: State) { state = next; try { localStorage.setItem(KEY, JSON.stringify(next)) } catch { /* private mode: keep it for this visit */ } emit() }
function subscribe(f: () => void) {
  subs.add(f)
  if (!ready) { ready = true; state = read(); queueMicrotask(emit); addEventListener('storage', e => { if (e.key === KEY) { state = read(); emit() } }) }
  return () => { subs.delete(f) }
}
export const useStore = () => useSyncExternalStore(subscribe, () => state, () => EMPTY)

const same = (a: Line, b: Line) => a.slug === b.slug && a.colour === b.colour && a.size === b.size && a.mat === b.mat
export const MAX = 19 // 20 and up is a bulk order
export function add(l: Line) {
  const had = state.bag.find(x => same(x, l)), top = most(product(l.slug)!, l); if ((had?.qty ?? 0) >= top) return false
  save({ ...state, bag: had ? state.bag.map(x => x === had ? { ...x, qty: Math.min(top, x.qty + l.qty) } : x) : [...state.bag, { ...l, qty: Math.min(top, l.qty) }] })
  return true
}
export const setQty = (l: Line, qty: number) => save({ ...state, bag: qty < 1 ? state.bag.filter(x => !same(x, l)) : state.bag.map(x => same(x, l) ? { ...x, qty: Math.min(MAX, qty) } : x) })
export const toggleWish = (slug: string) => save({ ...state, wish: state.wish.includes(slug) ? state.wish.filter(s => s !== slug) : [slug, ...state.wish] })
export const setCoupon = (coupon: string) => save({ ...state, coupon })
export function place(o: Omit<Order, 'id' | 'at' | 'step' | 'lines'>) {
  const id = 'TX' + (1042 + state.orders.length)
  save({ ...state, bag: [], coupon: '', orders: [{ ...o, id, at: new Date().toISOString(), lines: state.bag, step: 0 }, ...state.orders] })
  return id
}

export const priceOf = (p: Product, w: { size: number; mat: string }) => p.price + p.sizes[w.size].add + (p.mats.find(m => m.id === w.mat)?.add ?? 0)
/* pieces we only sell from the shelf cannot go past what is there */
export const most = (p: Product, w: Pick) => p.toOrder ? MAX : Math.min(MAX, readyQty(p, w))
export function totals(bag: Line[], coupon: string, pay: 'online' | 'cod') {
  const items = bag.reduce((s, l) => s + priceOf(product(l.slug)!, l) * l.qty, 0)
  const off = Math.round(items * (settings.coupons[coupon] ?? 0) / 100)
  const prepaid = pay === 'online' ? Math.round((items - off) * settings.prepaidOff / 100) : 0
  const ship = items === 0 || items - off >= settings.freeShippingFrom ? 0 : settings.shipping
  return { items, off, prepaid, ship, total: items - off - prepaid + ship, count: bag.reduce((s, l) => s + l.qty, 0) }
}
export const readyIn = (bag: Line[]) => Math.max(0, ...bag.map(l => { const p = product(l.slug)!; return readyQty(p, l) >= l.qty ? 1 : Math.max(p.days, 3) }))
