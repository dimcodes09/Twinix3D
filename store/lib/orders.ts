/* An order as the customer's pages show it. */
import type { MatId } from './materials'
import { anyProduct, type Product } from './products'

export type Status = 'unpaid' | 'expired' | 'new' | 'confirmed' | 'printing' | 'packed' | 'shipped' | 'delivered' | 'returned' | 'cancelled'
export type OrderLine = { slug: string; name: string; what: string; colour: string; size: number; sizeName: string; mat: MatId; price: number; qty: number }
export type OrderView = { no: string; at: string; status: Status; pay: 'online' | 'cod'; items: number; coupon: string | null; couponOff: number; prepaidOff: number; shipping: number; total: number; days: number; name: string; place: string; paid: boolean; holdUntil: string | null; lines: OrderLine[]; sample?: boolean }
export const stepOf = (s: Status) => Math.max(0, ['confirmed', 'printing', 'packed', 'shipped', 'delivered'].indexOf(s))
export const called: Record<Status, string> = { unpaid: 'Not paid yet', expired: 'Not paid', new: 'To confirm', confirmed: 'Confirmed', printing: 'Printing', packed: 'Packed', shipped: 'Shipped', delivered: 'Delivered', returned: 'Returned', cancelled: 'Cancelled' }
/* the product for its picture and theme, also when it has left the shop since */
export const lookOf = (l: Pick<OrderLine, 'slug' | 'name' | 'what' | 'colour'>): Pick<Product, 'name' | 'what' | 'colour' | 'shot' | 'photos' | 'plant' | 'light' | 'theme'> => anyProduct(l.slug) ?? { name: l.name, what: l.what, colour: l.colour, shot: null, photos: [], plant: false, light: false, theme: null }
/* links look like /order#TX2001.secret, so the secret never reaches a server log */
export const refOf = (no: string, key?: string) => no + (key ? '.' + key : '')
export const okNo = (s: unknown): s is string => typeof s === 'string' && /^TX\d{3,9}$/.test(s)
export const okKey = (s: unknown): s is string => typeof s === 'string' && /^[0-9a-f]{32}$/.test(s)
export type Coupon = { code: string; off: number; min: number }
