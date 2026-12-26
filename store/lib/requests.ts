/* A custom or bulk request, as the customer's page and the admin show it. */
import type { MatId } from './materials'

export type RqStatus = 'new' | 'quoted' | 'ordered' | 'declined' | 'withdrawn'
export type RqFile = { id: string; name: string; kind: 'model' | 'photo' | 'look'; size: number; gone: boolean }
export type RqQuote = { id: string; n: number; status: 'open' | 'replaced' | 'withdrawn' | 'accepted'; title: string; colour: string; mat: MatId; size: string; qty: number; each: number; shipping: number; total: number; days: number; ends: string }
export type RqNote = { id: number; by: 'customer' | 'shop'; say: string; at: string; files: RqFile[]; quote?: RqQuote }
/* over: a price was sent, and its last day has passed. order: the link to the order it became */
export type RqView = {
  no: string; at: string; status: RqStatus; over: boolean; turn: 'shop' | 'customer' | null; kind: 'custom' | 'bulk'; title: string; slug: string; colour: string; exact: string; mat: MatId | 'help'; size: string; scale: number; grams: number | null; qty: number; by: string | null; notes: string
  name: string; email: string; phone: string; company: string; gstin: string; pin: string; files: RqFile[]; notesOf: RqNote[]; quote: RqQuote | null; order?: string
}
export const okRq = (s: unknown): s is string => typeof s === 'string' && /^RQ\d{3,9}$/.test(s)
export const okId = (s: unknown): s is string => typeof s === 'string' && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(s)
export const MOST = 5 // files at once
/* what a customer reads about the state of their request */
export const rqCalled = (r: Pick<RqView, 'status' | 'over'>) => r.over ? 'Price has ended' : { new: 'Waiting for our price', quoted: 'Price ready', ordered: 'Ordered', declined: 'We cannot make it', withdrawn: 'You said no' }[r.status]
export const pieces = (n: number) => `${n.toLocaleString('en-IN')} piece${n === 1 ? '' : 's'}`
export const megs = (b: number) => b < 1e5 ? `${Math.max(1, Math.round(b / 1e3))} KB` : `${(b / 1e6).toFixed(b < 1e7 ? 1 : 0)} MB`
/* the last day a price holds. It ends at midnight, so the day is the one before */
export const lastDay = (ends: string) => new Date(+new Date(ends) - 1000).toLocaleDateString('en-IN', { day: 'numeric', month: 'long', timeZone: 'Asia/Kolkata' })
