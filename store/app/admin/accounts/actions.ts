'use server'
import { revalidatePath, updateTag } from 'next/cache'
import type { Costs, Grp } from '@/lib/books'
import { plain } from '@/lib/contact'
import { okNo } from '@/lib/orders'
import { okId } from '@/lib/requests'
import { DOWN } from '@/lib/server/codes'
import { needToAct } from '@/lib/server/staff'
/* The database checks everything again and says what is wrong in one word */
const words: Record<string, string> = {
  bad_day: 'Choose a day in the last two years, up to today.', changed_elsewhere: 'This is written down already. The page is up to date now.', sold_out: 'There are not that many on the shelf. Check the number, or untick the shelf.', gone: 'This product has changed. Choose it again.',
  not_possible: 'This is crossed out already.', not_found: 'There is no order with this number.', other_values: 'This was written down a moment ago, with other numbers. Look under “Every entry”: cross it out there if it is wrong, then add it again.', not_allowed: 'Only an owner can do this.',
}
type Db = Awaited<ReturnType<typeof needToAct>>['db']
async function go(name: string, f: (db: Db) => PromiseLike<{ error: { message: string } | null }>, shop = false): Promise<string | undefined> {
  try {
    const { db } = await needToAct('accounts'), { error } = await f(db); revalidatePath('/admin', 'layout'); if (error) { if (words[error.message]) return words[error.message]; throw error } if (shop) updateTag('products')
  } catch (e) { console.error(name, e); return DOWN }
}
const text = (v: unknown, n: number) => plain(String(v ?? '')).replace(/\s+/g, ' ').trim().slice(0, n), okDay = (v: unknown) => typeof v === 'string' && /^\d{4}-\d\d-\d\d$/.test(v) && !isNaN(+new Date(v))
const okMoney = (v: unknown): v is number => typeof v === 'number' && v >= 0 && v <= 1e7, whole = (v: unknown, a: number, b: number) => Number.isInteger(v) && (v as number) >= a && (v as number) <= b, word = (v: unknown) => typeof v === 'string' && /^[a-z]{2,20}$/.test(v)

export type Spend = { key: string; day: string; grp: Grp; amount: number; say: string; mat?: string; colour?: string; grams?: number; no?: string; part?: 'sent' | 'back' | 'again'; n?: number }
export async function spend(p: Spend) {
  if (!okId(p?.key)) return DOWN; if (!okDay(p.day)) return words.bad_day
  if (!okMoney(p.amount)) return 'Check the amount.'
  const fil = p.grp === 'filament'; if (fil && !(word(p.mat) && word(p.colour) && whole(p.grams, 1, 1e6))) return 'Choose the material and colour, and say how many grams.'
  if (p.no !== undefined && !(okNo(p.no) && ['sent', 'back', 'again'].includes(p.part!) && whole(p.n, 0, 1000))) return words.not_found
  return go('spend', db => db.rpc('spend', { p: { key: p.key, day: p.day, grp: String(p.grp), amount: p.amount, say: text(p.say, 120), ...(fil && { mat: p.mat, colour: p.colour, grams: p.grams }), ...(p.no && { no: p.no, part: p.part, n: p.n }) } }))
}
export type Offline = { key: string; day: string; qty: number; total: number; how: 'cash' | 'upi' | 'bank'; say: string; slug?: string; colour?: string; size?: number; mat?: string; shelf?: boolean; title?: string; cost?: number }
export async function sellOffline(p: Offline) {
  if (!okId(p?.key)) return DOWN; if (!okDay(p.day)) return words.bad_day
  if (!okMoney(p.total)) return 'Check the amount.'
  if (!whole(p.qty, 1, 9999)) return 'How many did you sell?'
  if (!['cash', 'upi', 'bank'].includes(p.how)) return DOWN
  const base = { key: p.key, day: p.day, qty: p.qty, total: p.total, how: p.how, say: text(p.say, 120) }
  if (p.slug === undefined) { const title = text(p.title, 60); if (!title) return 'Say what you sold.'; if (!okMoney(p.cost)) return 'What did one piece cost you to make? 0 is fine.'; return go('sellOffline', db => db.rpc('sell_offline', { p: { ...base, title, cost: p.cost } })) }
  if (!/^[a-z0-9-]{1,80}$/.test(p.slug) || !word(p.colour) || !word(p.mat) || !whole(p.size, 0, 9)) return words.gone
  return go('sellOffline', db => db.rpc('sell_offline', { p: { ...base, slug: p.slug, colour: p.colour, size: p.size, mat: p.mat, shelf: p.shelf === true } }), true)
}
export async function crossOut(what: 'spend' | 'sale' | 'bank', id: number) { if (!whole(id, 1, 2 ** 53) || !['spend', 'sale', 'bank'].includes(what)) return DOWN; return go('crossOut', db => db.rpc('void_entry', { p_what: what, p_id: id }), what === 'sale') }
export async function arrived(nos: string[], day: string) { if (!Array.isArray(nos) || !nos.length || nos.length > 500 || !nos.every(okNo)) return 'Tick at least one order.'; if (!okDay(day)) return words.bad_day; return go('arrived', db => db.rpc('money_arrived', { p_nos: nos, p_day: day })) }
export async function fillCost(no: string, n: number, cost: number) { if (!okNo(no) || !whole(n, 1, 1000)) return words.not_found; if (!whole(cost, 0, 1e6)) return 'Use whole rupees.'; return go('fillCost', db => db.rpc('fill_cost', { p_no: no, p_n: n, p_cost: cost })) }
export async function saveCosts(c: Omit<Costs, 'sure'>) {
  if (!(okMoney(c?.gram) && c.gram <= 1000 && okMoney(c.hour) && c.hour <= 10000 && okMoney(c.pack) && c.pack <= 10000)) return 'Check the prices. They are in rupees.'; if (!okMoney(c.fee) || c.fee > 20) return 'The payment fee is a percentage from 0 to 20.'
  return go('saveCosts', db => db.from('running_costs').update({ gram: c.gram, hour: c.hour, pack: c.pack, fee: c.fee, sure: true }).eq('id', true))
}
