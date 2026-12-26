'use server'
import { revalidatePath } from 'next/cache'
import { after } from 'next/server'
import { colours } from '@/lib/colours'
import { plain } from '@/lib/contact'
import { materials } from '@/lib/materials'
import { okKey } from '@/lib/orders'
import { MOST, okId, okRq, type RqStatus } from '@/lib/requests'
import { DOWN } from '@/lib/server/codes'
import { mailSoon } from '@/lib/server/mail'
import { hash } from '@/lib/server/orders'
import { needToAct } from '@/lib/server/staff'

export type Price = { title: string; colour: string; mat: string; size: string; qty: number; each: number; shipping: number; days: number; hold: number; say: string; cost: number | null }
type Told = { error?: string; files?: true }
const one = (v: unknown, n: number) => plain(String(v ?? '')).replace(/\s+/g, ' ').trim().slice(0, n)
const text = (v: unknown) => plain(String(v ?? '').replace(/\r\n?/g, '\n')).replace(/[^\S\n]+/g, ' ').replace(/\n{3,}/g, '\n\n').trim()
const whole = (v: unknown, a: number, b: number) => Number.isInteger(v) && (v as number) >= a && (v as number) <= b
const okFiles = (f: unknown, key: unknown) => Array.isArray(f) && f.length <= MOST && f.every(okId) && (!f.length || okKey(key))
const known: Record<string, Told> = {
  not_possible: { error: 'This request has changed since you opened the page. It is up to date now.' }, paying: { error: 'The customer is paying the current price at this moment. Try again in 20 minutes.' },
  newer: { error: 'The customer wrote again while you had this page open. Read it first, then press the button once more.' },
  files: { files: true, error: 'The files have to be sent once more. Press the button again.' }, too_many_files: { error: 'This request holds 40 files already.' }, empty: { error: 'Write something first.' }, not_allowed: { error: 'Only an owner can do this.' },
}
function done(error: { message: string } | null): Told { revalidatePath('/admin', 'layout'); if (!error) { after(mailSoon); return {} } if (known[error.message]) return known[error.message]; throw error }

/* from and seen: the status and the last message the owner saw. If the customer did something meanwhile, nothing is sent */
export async function sendPrice(no: string, from: RqStatus, seen: number, p: Price, files: string[], key: string): Promise<Told> {
  try {
    const { db } = await needToAct('requests'), q = { title: one(p.title, 41), size_name: one(p.size, 61), say: text(p.say) }; if (!okRq(no) || !whole(seen, 0, 2 ** 53) || !okFiles(files, key)) return { error: DOWN }
    if (q.title.length < 2 || q.title.length > 40) return { error: 'Say what it is in 2 to 40 letters. It is on the bill too.' }
    if (!q.size_name || q.size_name.length > 60) return { error: 'Add the size, so both sides mean the same.' }
    if (!colours.some(c => c.id === p.colour) || !materials.some(m => m.id === p.mat)) return { error: 'Choose a colour and a material.' }
    if (!whole(p.qty, 1, 99999)) return { error: 'How many pieces?' }
    if (!whole(p.each, 1, 1000000)) return { error: 'Add the price per piece in whole rupees.' }
    if (!whole(p.shipping, 0, 100000)) return { error: 'Add the delivery charge, or 0.' }
    if (p.qty * p.each + p.shipping > 1000000) return { error: 'One quote can be up to ₹10,00,000.' }
    if (!whole(p.days, 1, 120)) return { error: 'It can leave you in 1 to 120 days.' }
    if (!whole(p.hold, 1, 90)) return { error: 'The price can hold for 1 to 90 days.' }
    if (p.cost !== null && !whole(p.cost, 0, 1000000)) return { error: 'The making cost must be whole rupees.' }
    if (q.say.length > 1000) return { error: 'Keep the message under 1,000 letters.' }
    return done((await db.rpc('send_quote', { p: { no, from, seen, ...q, colour: p.colour, mat: p.mat, qty: p.qty, each: p.each, shipping: p.shipping, days: p.days, hold: p.hold, cost: p.cost, files, key_hash: files.length ? hash(key) : '' } })).error)
  } catch (e) { console.error('sendPrice', e); return { error: DOWN } }
}
/* answer: a message. decline: no, with the reason. done: nothing to answer */
export async function work(no: string, from: RqStatus, seen: number, act: 'answer' | 'decline' | 'done', words = '', files: string[] = [], key = ''): Promise<Told> {
  try {
    const { db } = await needToAct('requests'), say = text(words); if (!okRq(no) || !whole(seen, 0, 2 ** 53) || !['answer', 'decline', 'done'].includes(act) || !okFiles(files, key)) return { error: DOWN }
    if (say.length > 1000) return { error: 'Keep the message under 1,000 letters.' }
    if (act === 'decline' && !say) return { error: 'Write the reason first. The customer reads it.' }
    return done((await db.rpc('work_request', { p_no: no, p_from: from, p_seen: seen, p_do: act, p_say: say, p_key_hash: files.length ? hash(key) : '', p_files: files })).error)
  } catch (e) { console.error('work', e); return { error: DOWN } }
}
export async function mailAgain(id: number): Promise<Told> {
  try {
    const { db } = await needToAct('requests'), { error } = await db.rpc('send_again', { p_id: id }); if (error && error.message !== 'not_possible') throw error
    await mailSoon(); revalidatePath('/admin/requests'); return {}
  } catch (e) { console.error('mailAgain', e); return { error: DOWN } }
}
