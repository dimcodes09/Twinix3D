'use server'
import { updateTag } from 'next/cache'
import { after } from 'next/server'
import type { Pay } from '@/app/checkout/actions'
import { colours } from '@/lib/colours'
import { dayWrong, filled, okEmail, okGstin, okName, okPhone, okPin, pinIn, plain, states, tidyName, tidyPhone } from '@/lib/contact'
import { materials } from '@/lib/materials'
import { okKey } from '@/lib/orders'
import { MOST, okId, okRq, type RqView } from '@/lib/requests'
import { LARGE, SMALL } from '@/lib/solid'
import { DOWN, tidy } from '@/lib/server/codes'
import { allow, visitor } from '@/lib/server/limit'
import { mailSoon } from '@/lib/server/mail'
import { hash, mailKey, settle } from '@/lib/server/orders'
import { keyId, newOrder, payOn, script } from '@/lib/server/razorpay'
import { orderOf, rqView, theirRequest, type RqRow } from '@/lib/server/requests'
import { person, ROBOT } from '@/lib/server/robot'
import { shopRules } from '@/lib/server/rules'
import { office, writer } from '@/lib/server/supabase'
import { isPreview, onlyIn } from '@/lib/settings'

const NAME = 'Write your name without @, < or long numbers.', SLOW = 'That is a lot of tries. Please wait a while and try again.', GONE = 'Open this page again from the link in our email, then try once more.'
const t = (v: unknown, n: number) => plain(String(v ?? '')).replace(/\s+/g, ' ').trim().slice(0, n)
/* longer text keeps its lines */
const text = (v: unknown, n: number) => plain(String(v ?? '').replace(/\r\n?/g, '\n')).replace(/[^\S\n]+/g, ' ').replace(/\n{3,}/g, '\n\n').trim().slice(0, n)
const whole = (v: unknown, a: number, b: number) => Number.isInteger(v) && (v as number) >= a && (v as number) <= b
const ids = (v: unknown): string[] | null => Array.isArray(v) && v.length <= MOST + 1 && v.every(okId) ? v : null

/* slug: a shop product in bulk, with size as its number. Otherwise title and sizeName describe the file. solid: their model made from a photo, tall: its longest side in mm */
export type Ask = { key: string; robot?: string; files: string[]; slug: string; title: string; colour: string; exact: string; mat: string; size: number; sizeName: string; scale: number; grams: number | null; qty: number; by: string; notes: string; solid?: string; tall?: number } & Record<'name' | 'phone' | 'email' | 'pin' | 'company' | 'gstin', string>
/* files: they have to be sent once more. solid: their 3D model is gone. changed: an earlier press did arrive, with other words in it */
export type Asked = { error?: string; files?: true; solid?: true; no?: string; changed?: boolean }
export async function sendRequest(a: Ask): Promise<Asked> {
  try {
    const files = ids(a.files), slug = String(a.slug ?? ''), by = String(a.by ?? '')
    const who = { name: t(tidyName(String(a.name ?? '')), 80), phone: tidyPhone(t(a.phone, 20)), email: tidy(a.email), pin: t(a.pin, 6), company: t(a.company, 100), gstin: t(a.gstin, 15).toUpperCase() }
    if (!okKey(a.key) || !files || !colours.some(c => c.id === a.colour) || !(a.mat === 'help' && !slug || materials.some(m => m.id === a.mat)) || !whole(a.size, 0, 5) || !whole(a.scale, 10, 1000) || (a.grams !== null && !whole(a.grams, 0, 100000)) || !/^[a-z0-9-]{0,60}$/.test(slug) || (a.solid !== undefined && (!okId(a.solid) || !!slug || !whole(a.tall, SMALL, LARGE)))) return { error: DOWN }
    if (!slug && !files.length) return { error: 'Add a 3D file or a photo first.' }
    if (!whole(a.qty, 1, 99999)) return { error: 'How many do you need?' }
    if (slug && a.qty < 20) return { error: 'Bulk orders start at 20 pieces.' }
    if (dayWrong(by)) return { error: dayWrong(by) }
    if (!okName(who.name)) return { error: filled(who.name) ? NAME : 'Add your name.' }
    if (!okPhone(who.phone)) return { error: 'Add a 10-digit mobile number.' }
    if (!okEmail(who.email)) return { error: 'Check your email address.' }
    if (!okPin(who.pin)) return { error: 'A pincode has 6 digits, like 411001.' }
    if (who.gstin && !okGstin(who.gstin)) return { error: 'Check your GSTIN. It has 15 letters and numbers. Leave it empty if you do not need it.' }
    const home = onlyIn(await shopRules()); if (home && !pinIn(who.pin, home)) return { error: `This pincode is not in ${home}. For now we deliver inside ${home} only.` }
    if (!await allow('ask-ip', await visitor(), 30, 60)) return { error: SLOW }
    if (!await person(a.robot, 'request')) return { error: ROBOT }
    if (!await allow('ask', who.email, 10, 60)) return { error: SLOW }
    const what = { slug, title: t(String(a.title ?? '').replace(/[.@<>:/\\]+/g, ' '), 40) || 'Your print', colour: a.colour, exact: t(a.exact, 80), mat: a.mat, size: a.size, size_name: slug ? '' : t(a.sizeName, 60), scale: a.scale, grams: a.grams, qty: a.qty, needed_by: by || null, notes: text(a.notes, 2000), ...(a.solid && { solid: a.solid, tall: a.tall }) }
    const { data: { user } } = await (await writer('shop')).auth.getUser()
    const gone = { solid: true as const, error: 'Your 3D model is not here any more. Press the button again to send the photo as it is.' }; if (a.solid && !user) return gone // signed out meanwhile
    const { data, error } = await office().rpc('add_request', { p: { ...what, ...who, files, key_hash: hash(a.key), request: hash(JSON.stringify([what, who, files])), user_id: user?.id ?? null } })
    if (error?.message === 'files') return { files: true, error: 'Your files have to be sent once more. Press the button again.' }
    if (error?.message === 'solid') return gone
    if (error?.message === 'gone') { updateTag('products'); return { error: 'This piece just changed in the shop. Load the page again to see it as it is now.' } }
    if (error?.message === 'too_many') return { error: 'We still have 5 requests from this mobile or email to answer. Please wait for our price first.' }
    if (error) throw error
    after(mailSoon); return data
  } catch (e) { console.error('sendRequest', e); return { error: DOWN } }
}

/* no key: the signed-in customer's own request */
export async function seeRequest(no: string, key?: string): Promise<RqView | null> {
  try {
    let r = await theirRequest(no, key); if (!r) return null
    // paid, but nobody told us yet
    if (r.status !== 'ordered') {
      const { data, error } = await office().from('orders').select('rz_order').eq('asked', r.no).is('paid_at', null).not('rz_order', 'is', null).order('created_at', { ascending: false }).limit(1); if (error) throw error
      if (data[0] && await allow('settle', no, 30, 30) && await settle(data[0].rz_order).catch(e => { console.error('settle', String(e)); return 0 })) r = (await theirRequest(no, key))!
    }
    return { ...rqView(r), order: r.status === 'ordered' ? await orderOf(r.no) : undefined }
  } catch (e) { console.error('seeRequest', e); throw Error('down') }
}
/* say: a message. no: no, thank you. again: please price it once more */
export async function writeRequest(no: string, key: string | undefined, act: 'say' | 'no' | 'again', words: string, files: string[], filesKey: string): Promise<{ error?: string; files?: true }> {
  try {
    const say = text(words, 1001), f = ids(files); if (!f || !['say', 'no', 'again'].includes(act) || (f.length && !okKey(filesKey))) return { error: DOWN }
    if (act === 'say' && !say && !f.length) return { error: 'Write something first.' }
    if (say.length > 1000) return { error: 'That is a bit long. Keep it under 1,000 letters.' }
    if (!await allow('write-ip', await visitor(), 40, 60)) return { error: SLOW }
    const r = await theirRequest<Pick<RqRow, 'id'>>(no, key, 'id'); if (!r) return { error: GONE }
    if (!await allow('write', no, 20, 60)) return { error: SLOW }
    const { error } = await office().rpc('customer_request', { p_id: r.id, p_do: act, p_say: say, p_key_hash: f.length ? hash(filesKey) : '', p_files: f })
    if (error?.message === 'files') return { files: true, error: 'Your files have to be sent once more. Press the button again.' }
    if (error?.message === 'not_possible') return { error: 'Something changed since you opened this page. It is up to date now.' }
    if (error?.message === 'too_many' || error?.message === 'too_many_files') return { error: 'There is a lot in this request already. Please call or message us instead.' }
    if (error) throw error
    after(mailSoon); return {}
  } catch (e) { console.error('writeRequest', e); return { error: DOWN } }
}
/* Sends the link again, only to the address the request was made with. It never says whether the two belong together */
export async function mailLink(no: string, email: string): Promise<string | undefined> {
  try {
    const k = String(no).trim().toUpperCase(), m = tidy(email); if (!okRq(k)) return 'The number starts with RQ, like RQ1001.'
    if (!okEmail(m)) return 'Check your email address.'
    if (!await allow('link-ip', await visitor(), 20, 60) || !await allow('link', k + ' ' + m, 4, 60)) return SLOW
    const { error } = await office().rpc('send_link', { p_no: k, p_email: m }); if (error) throw error
    after(mailSoon)
  } catch (e) { console.error('mailLink', e); return DOWN }
}

export type To = Record<'name' | 'line' | 'city' | 'state' | 'pin' | 'gstin', string>
/* already: it is paid, this is the order. look: the page is out of date, load it again */
export type Accepted = { error?: string; look?: true; already?: string; no?: string; key?: string; pay?: Pay }
/* The customer takes the price. orderKey: the secret for the link of the order this becomes. The price comes from the database, never from here */
export async function acceptQuote(no: string, key: string | undefined, quote: string, orderKey: string, a: To): Promise<Accepted> {
  try {
    const to = { name: t(tidyName(String(a?.name ?? '')), 80), line: t(a?.line, 200), city: t(a?.city, 60), state: t(a?.state, 60), pin: t(a?.pin, 6), gstin: t(a?.gstin, 15).toUpperCase() }
    if (!okId(quote) || !okKey(orderKey)) return { error: DOWN }
    if (!okName(to.name)) return { error: filled(to.name) ? NAME : 'Add your full name.' }
    if (!okPin(to.pin)) return { error: 'A pincode has 6 digits, like 411001.' }
    if (to.line.length < 5) return { error: 'Add your house number and street.' }
    if (!filled(to.city)) return { error: 'Add your city.' }
    if (!states.includes(to.state)) return { error: 'Choose your state.' }
    if (to.gstin && !okGstin(to.gstin)) return { error: 'Check your GSTIN. It has 15 letters and numbers. Leave it empty if you do not need it.' }
    const rules = await shopRules(), home = onlyIn(rules), away = (h: string) => { updateTag('rules'); return { error: `For now we deliver inside ${h} only.` } }; if (!isPreview && !rules.state) return { error: 'The shop is not open for orders yet.' }
    if (home && to.state !== home) return away(home)
    if (home && !pinIn(to.pin, home)) return { error: `This pincode is not in ${home}. For now we deliver inside ${home} only.` }
    if (!payOn) return { error: 'Paying online is not switched on yet. Write to us below, and we find another way.' }
    if (!await allow('order-ip', await visitor(), 30, 60)) return { error: SLOW }
    const r = await theirRequest<Pick<RqRow, 'id' | 'email' | 'phone'>>(no, key, 'id, email, phone'); if (!r) return { error: GONE }
    if (!await allow('accept', no, 15, 60)) return { error: SLOW } // counted after the key was right, or a stranger could use up somebody's tries
    const { data: { user } } = await (await writer('shop')).auth.getUser(), all = office()
    const { data: o, error } = await all.rpc('accept_quote', { p: { request: r.id, quote, key_hash: hash(orderKey), user_id: user?.id ?? null, ...to } })
    if (error?.message === 'replaced') return { look: true, error: 'This price is not the newest one any more. You see the newest now.' }
    if (error?.message === 'too_late') return { look: true, error: 'The last day of this price has passed. Ask for it again, it takes one press.' }
    if (error?.message === 'other_state') return away((await shopRules(true)).state)
    if (error) throw error
    if (o.already) return { already: await orderOf(no) }
    let rz: string = o.rz_order
    if (rz && await settle(rz)) return { already: await orderOf(no) } // paid on another try, and we only hear it now
    if (!rz) try {
      rz = (await newOrder(o.no, o.total)).id
      const { data: mine, error: e2 } = await all.from('orders').update({ rz_order: rz }).eq('id', o.id).is('rz_order', null).select('no'); if (e2) throw e2
      if (!mine.length) { const { data: x, error: e3 } = await all.from('orders').select('rz_order').eq('id', o.id).single(); if (e3) throw e3; rz = x.rz_order } // a second click got there first
    } catch (e) { console.error('newOrder', e); await all.rpc('drop_order', { p_id: o.id }); return { error: 'Online payment is not answering. Nothing was charged. Try again in a minute.' } }
    return { no: o.no, key: mailKey(o.no) || orderKey, pay: { // the link that stays right, also when they press Pay in two tabs
      key: keyId, order_id: rz, amount: o.total * 100, currency: 'INR', name: rules.name, description: `Order ${o.no}, from ${no}`, timeout: o.seconds - 120, script, prefill: { name: to.name, email: r.email, contact: '+91' + r.phone } } }
  } catch (e) { console.error('acceptQuote', e); return { error: DOWN } }
}
/* fills in what a signed-in customer has saved. Guests get nothing */
export async function myDetails(): Promise<Record<'name' | 'phone' | 'email' | 'line' | 'city' | 'state' | 'pin', string> | null> {
  try {
    const db = await writer('shop'), { data: { user } } = await db.auth.getUser(); if (!user) return null
    const [p, a] = await Promise.all([db.from('profiles').select('name, phone').maybeSingle(), db.from('addresses').select('line, city, state, pin').eq('is_default', true).maybeSingle()])
    return { email: user.email ?? '', name: '', phone: '', line: '', city: '', state: '', pin: '', ...p.data, ...a.data }
  } catch (e) { console.error('myDetails', e); return null }
}
