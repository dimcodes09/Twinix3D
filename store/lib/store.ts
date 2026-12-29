'use client'
/* Bag, wishlist and the links to this visitor's orders. Kept in this browser; the orders themselves are in the database. */
import { useSyncExternalStore } from 'react'
import { saveWish } from '@/app/account/wish'
import type { MatId } from './materials'
import { okKey, okNo, type Coupon } from './orders'
import { okRq } from './requests'
import { product, readyQty, type Pick, type Product } from './products'
import { settings } from './settings'

export type Line = { slug: string; colour: string; size: number; mat: MatId; qty: number }
/* a checkout that has begun: its secret, and what it was for. no is there once the shop gave it a number */
export type Try = { key: string; no?: string; lines?: Line[] }
export type Mine = { no: string; key: string; at: string }
type State = { bag: Line[]; wish: string[]; orders: Mine[]; asks: Mine[]; coupon: Coupon | null; now: Try | null; member: boolean } // member: the wishlist is also kept in their account
const EMPTY: State = { bag: [], wish: [], orders: [], asks: [], coupon: null, now: null, member: false }, KEY = 'twinix-1'

let state = EMPTY, ready = false
const subs = new Set<() => void>()
function read(): State {
  try {
    const s = { ...EMPTY, ...JSON.parse(localStorage.getItem(KEY) || '{}') } as State
    const fix = (l: Line) => ({ ...l, mat: l.mat ?? 'pla' }) // bags from before there were materials
    const known = (l: Line, p = product(l.slug)) => !!p?.sizes[l.size] && p.mats.some(m => m.id === l.mat) && l.qty > 0
    return { ...s, bag: s.bag.map(fix).filter(l => known(l)), wish: s.wish.filter(w => product(w)), now: okKey(s.now?.key) ? s.now : null, orders: s.orders.filter(o => okNo(o.no) && okKey(o.key)), asks: s.asks.filter(o => okRq(o.no) && okKey(o.key)), coupon: typeof s.coupon === 'object' ? s.coupon : null } // samples from the preview go
  } catch { return EMPTY }
}
const emit = () => subs.forEach(f => f())
function save(next: State) { state = next; try { localStorage.setItem(KEY, JSON.stringify(next)) } catch { /* private mode: keep it for this visit */ } emit() }
function subscribe(f: () => void) {
  subs.add(f)
  if (!ready) { ready = true; state = read(); queueMicrotask(emit); addEventListener('storage', e => { if (e.key === KEY) { state = read(); emit() } }) }
  return () => { subs.delete(f) }
}
/* for effects that run once when a page opens: useStore still shows an empty bag at that moment */
export const saved = () => state
export const useStore = () => useSyncExternalStore(subscribe, () => state, () => EMPTY)

const same = (a: Line, b: Line) => a.slug === b.slug && a.colour === b.colour && a.size === b.size && a.mat === b.mat
export const MAX = 19 // 20 and up is a bulk order
export function add(l: Line) {
  const had = state.bag.find(x => same(x, l)), top = most(product(l.slug)!, l); if ((had?.qty ?? 0) >= top) return false
  save({ ...state, bag: had ? state.bag.map(x => x === had ? { ...x, qty: Math.min(top, x.qty + l.qty) } : x) : [...state.bag, { ...l, qty: Math.min(top, l.qty) }] })
  return true
}
export const setQty = (l: Line, qty: number) => save({ ...state, bag: qty < 1 ? state.bag.filter(x => !same(x, l)) : state.bag.map(x => same(x, l) ? { ...x, qty: Math.min(MAX, qty) } : x) })
export function toggleWish(slug: string) {
  const on = !state.wish.includes(slug); save({ ...state, wish: on ? [slug, ...state.wish] : state.wish.filter(s => s !== slug) })
  if (state.member) saveWish(slug, on).then(ok => { if (!ok) save({ ...state, member: false }) }).catch(() => save({ ...state, member: false })) // joined again on the next account visit
}
export const setWish = (wish: string[], member: boolean) => save({ ...state, wish: wish.filter(w => product(w)), member })
/* signing out, or "forget": the links to orders and requests open them without a password, so they go from this device too */
export const forget = () => save({ ...state, orders: [], asks: [], now: null, wish: state.member ? [] : state.wish, member: false })
export const setCoupon = (coupon: Coupon | null) => save({ ...state, coupon })
export const secret = () => [...crypto.getRandomValues(new Uint8Array(16))].map(b => b.toString(16).padStart(2, '0')).join('')
/* the same secret is used until the order goes through, so pressing twice can never order twice */
export function begin(fresh = false): Try { if (!state.now || fresh) save({ ...state, now: { key: secret() } }); return state.now! }
export const numbered = (t: Try) => save({ ...state, now: t })
/* the order went through: remember its link, and empty the bag of what was in it */
export function finish(t: Try) {
  // no lines: an old order turned up while starting a new one, so the bag stays and the new try is dropped
  const lines = t.lines ?? state.bag, over = state.now?.key === t.key || !lines.length
  save({ ...state, bag: state.bag.filter(l => !lines.some(x => same(x, l) && x.qty === l.qty)), coupon: null, now: over ? null : state.now, orders: [{ no: t.no!, key: t.key, at: new Date().toISOString() }, ...state.orders.filter(o => o.no !== t.no)].slice(0, 30) })
}

/* the links to requests sent from here, and to orders that came from one. The bag has nothing to do with those */
const first = (l: Mine[], no: string, key: string) => [{ no, key, at: new Date().toISOString() }, ...l.filter(o => o.no !== no)].slice(0, 30)
export const keepAsk = (no: string, key: string) => save({ ...state, asks: first(state.asks, no, key) })
export const keepOrder = (no: string, key: string) => save({ ...state, orders: first(state.orders, no, key) })

export const priceOf = (p: Product, w: { size: number; mat: string }) => p.price + p.sizes[w.size].add + (p.mats.find(m => m.id === w.mat)?.add ?? 0)
/* pieces we only sell from the shelf cannot go past what is there */
export const most = (p: Product, w: Pick) => p.toOrder ? MAX : Math.min(MAX, readyQty(p, w))
export function totals(bag: Line[], coupon: Coupon | null, pay: 'online' | 'cod') {
  const items = bag.reduce((s, l) => s + priceOf(product(l.slug)!, l) * l.qty, 0)
  const off = coupon && items >= coupon.min ? Math.round(items * coupon.off / 100) : 0
  const prepaid = pay === 'online' ? Math.round((items - off) * settings.prepaidOff / 100) : 0
  const ship = items === 0 || items - off >= settings.freeShippingFrom ? 0 : settings.shipping
  return { items, off, prepaid, ship, total: items - off - prepaid + ship, count: bag.reduce((s, l) => s + l.qty, 0) }
}
export const readyIn = (bag: Line[]) => Math.max(0, ...bag.map(l => { const p = product(l.slug)!; return readyQty(p, l) >= l.qty ? 1 : Math.max(p.days, 3) }))
