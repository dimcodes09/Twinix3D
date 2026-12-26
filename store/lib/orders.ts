/* An order as the customer's pages show it. */
import type { MatId } from './materials'
import { anyProduct, type Product } from './products'

export type Status = 'unpaid' | 'expired' | 'new' | 'confirmed' | 'printing' | 'packed' | 'shipped' | 'delivered' | 'returned' | 'cancelled'
export type OrderLine = { slug: string; name: string; what: string; colour: string; size: number; sizeName: string; mat: MatId; price: number; qty: number; gone?: boolean } // gone: the shop has deleted this product since
/* asked: the request it came from. Its price was agreed in a quote */
export type OrderView = { no: string; at: string; status: Status; pay: 'online' | 'cod'; items: number; coupon: string | null; couponOff: number; prepaidOff: number; shipping: number; total: number; days: number; name: string; place: string; paid: boolean; holdUntil: string | null; lines: OrderLine[]; sample?: boolean; steps?: { status: Status; at: string }[]; courier?: string | null; tracking?: string | null; invoice?: string | null; asked?: string | null; reviews?: Said[] }
/* what this customer wrote about a piece in the order */
export type Said = { slug: string; stars: number; say: string; status: 'waiting' | 'shown' | 'hidden' }
export const stepOf = (s: Status) => Math.max(0, ['confirmed', 'printing', 'packed', 'shipped', 'delivered'].indexOf(s))
export const called: Record<Status, string> = { unpaid: 'Not paid yet', expired: 'Not paid', new: 'To confirm', confirmed: 'Confirmed', printing: 'Printing', packed: 'Packed', shipped: 'Shipped', delivered: 'Delivered', returned: 'Returned', cancelled: 'Cancelled' }
/* the product for its picture and theme, also when it has left the shop since */
export const lookOf = (l: Pick<OrderLine, 'slug' | 'name' | 'what' | 'colour'>): Pick<Product, 'name' | 'what' | 'colour' | 'shot' | 'photos' | 'plant' | 'light' | 'theme'> => anyProduct(l.slug) ?? { name: l.name, what: l.what, colour: l.colour, shot: null, photos: [], plant: false, light: false, theme: null }
/* links look like /order#TX2001.secret, so the secret never reaches a server log */
export const refOf = (no: string, key?: string) => no + (key ? '.' + key : '')
export const okNo = (s: unknown): s is string => typeof s === 'string' && /^TX\d{3,9}$/.test(s)
export const okKey = (s: unknown): s is string => typeof s === 'string' && /^[0-9a-f]{32}$/.test(s)
export type Coupon = { code: string; off: number; min: number }
/* An invoice as it was on the day it was made. Without a seller GSTIN it is a plain bill and shows no tax. */
export type Bill = {
  no: string; order: string; at: string; paid: 'online' | 'cod'; interstate: boolean; taxable: number; cgst: number; sgst: number; igst: number; total: number
  seller: { name: string; brand: string; address: string; state: string; gstin: string; email: string }; buyer: { name: string; line: string; city: string; state: string; pin: string; phone: string; gstin: string }
  lines: { name: string; what?: string; colour?: string; size?: string; mat?: MatId; hsn: string; rate: number; qty: number; price: number; off: number; taxable: number; tax: number; net: number }[]
}
