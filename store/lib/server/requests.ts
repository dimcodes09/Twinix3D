import 'server-only'
import { createHmac, timingSafeEqual } from 'node:crypto'
import { okKey, refOf } from '@/lib/orders'
import { okRq, type RqFile, type RqNote, type RqQuote, type RqStatus, type RqView } from '@/lib/requests'
import { hash, mailKey } from './orders'
import { office, writer } from './supabase'

export const RQ = 'id, no, user_id, kind, status, turn, email, phone, name, company, gstin, pin, slug, title, colour, exact, mat, size_name, scale, grams, qty, needed_by, notes, created_at, updated_at, quotes(id, n, status, title, colour, mat, size_name, qty, each, shipping, total, days, ends_at), quote_messages(id, by, say, quote_id, created_at), quote_files(id, message_id, name, kind, size, gone_at)'
type Q = Omit<RqQuote, 'size' | 'ends'> & { size_name: string; ends_at: string }
export type RqRow = {
  id: string; no: string; user_id: string | null; kind: RqView['kind']; status: RqStatus; turn: RqView['turn']; email: string; phone: string; name: string; company: string; gstin: string; pin: string; slug: string; title: string; colour: string; exact: string; mat: RqView['mat']; size_name: string; scale: number; grams: number | null; qty: number; needed_by: string | null; notes: string; created_at: string; updated_at: string
  quotes: Q[]; quote_messages: { id: number; by: RqNote['by']; say: string; quote_id: string | null; created_at: string }[]; quote_files: { id: string; message_id: number | null; name: string; kind: RqFile['kind']; size: number; gone_at: string | null }[]
}
export function rqView(r: RqRow): RqView {
  const files = [...r.quote_files].sort((a, b) => ['look', 'model', 'photo'].indexOf(a.kind) - ['look', 'model', 'photo'].indexOf(b.kind) || a.name.localeCompare(b.name)), file = ({ id, name, kind, size, gone_at }: (typeof files)[number]): RqFile => ({ id, name, kind, size, gone: !!gone_at })
  const quote = ({ size_name, ends_at, ...q }: Q): RqQuote => ({ ...q, size: size_name, ends: ends_at }), open = r.quotes.find(q => q.status === 'open')
  return {
    no: r.no, at: r.created_at, status: r.status, over: r.status === 'quoted' && !(open && +new Date(open.ends_at) > Date.now()), turn: r.turn, kind: r.kind, title: r.title, slug: r.slug, colour: r.colour, exact: r.exact, mat: r.mat, size: r.size_name, scale: r.scale, grams: r.grams, qty: r.qty, by: r.needed_by, notes: r.notes,
    name: r.name, email: r.email, phone: r.phone, company: r.company, gstin: r.gstin, pin: r.pin, files: files.filter(f => !f.message_id).map(file), quote: open ? quote(open) : null,
    notesOf: [...r.quote_messages].sort((a, b) => a.id - b.id).map(m => { const q = r.quotes.find(q => q.id === m.quote_id); return { id: m.id, by: m.by, say: m.say, at: m.created_at, files: files.filter(f => f.message_id === m.id).map(file), ...(q && { quote: quote(q) }) } }),
  }
}
/* the secret in links we send by email, like mailKey for orders */
export const rqKey = (no: string) => process.env.LINK_SECRET ? createHmac('sha256', process.env.LINK_SECRET).update('request:' + no).digest('hex').slice(0, 32) : ''
/* The request a visitor may open: with the key from its link, or as the signed-in customer who made it. what: only the columns that are needed */
export async function theirRequest<T = RqRow>(no: string, key?: string, what = RQ): Promise<T | null> {
  if (!okRq(no) || (key && !okKey(key))) return null
  if (key) {
    const k = rqKey(no), q = office().from('quote_requests').select(what).eq('no', no), { data, error } = await (k && timingSafeEqual(Buffer.from(k), Buffer.from(key)) ? q : q.eq('key_hash', hash(key))).returns<T[]>().maybeSingle(); if (error) throw error
    return data as T | null
  }
  const db = await writer('shop'), { data: { user } } = await db.auth.getUser(); if (!user) return null
  const { data, error } = await db.from('quote_requests').select(what).eq('no', no).eq('user_id', user.id).returns<T[]>().maybeSingle(); if (error) throw error
  return data as T | null
}
/* the paid order a request became, as a link for the same person */
export async function orderOf(no: string) {
  const { data, error } = await office().from('orders').select('no').eq('asked', no).not('paid_at', 'is', null).neq('status', 'cancelled').order('paid_at').limit(1); if (error) throw error
  return data[0] && refOf(data[0].no, mailKey(data[0].no))
}
/* deletes files whose time is up. The database says which */
export async function tidyUploads(max: number) {
  const all = office(), { data, error } = await all.rpc('old_files', { p_max: max }); if (error) throw error
  const ids = (data as { id: string }[]).map(f => f.id); if (!ids.length) return 0
  const r = await all.storage.from('requests').remove(ids.map(i => 'r/' + i)); if (r.error) throw r.error // they stay on the list and are tried again
  const e = await all.rpc('forget_files', { p_ids: ids }); if (e.error) throw e.error
  return ids.length
}
