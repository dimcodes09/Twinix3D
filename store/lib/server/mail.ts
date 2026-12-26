import 'server-only'
/* The only file that sends the shop's emails. The database writes down what has to be sent (see private.order_moved and private.write); this takes it from there. */
import { letter, rqLetter, type Kind, type RqKind } from '@/lib/mail'
import { refOf } from '@/lib/orders'
import { stockShelf } from '@/lib/products'
import { isPreview } from '@/lib/settings'
import { mailKey, orderBy, view } from './orders'
import { RQ, rqKey, rqView, type RqRow } from './requests'
import { shopRules } from './rules'
import { shelf } from './shelf'
import { office } from './supabase'

const { SUPABASE_URL: db = '', RESEND_API_KEY: key, RESEND_URL: other, MAIL_FROM: from } = process.env
const here = /^http:\/\/(localhost|127\.0\.0\.1):\d+$/, local = here.test(db)
const site = (process.env.SITE_URL ?? (local ? 'http://localhost:5190' : '')).replace(/\/$/, '')
/* With the database on this computer, everything lands in the test inbox (http://localhost:54324), never at a real address. RESEND_URL is a pretend Resend for our own tests. */
const toInbox = local && !other
export const mailOn = toInbox || !!(key && from && site && process.env.LINK_SECRET) // without the last one, no guest could open the links
function check() { if (other && !(here.test(other) && local)) throw Error('RESEND_URL is only for tests on one computer. Remove it.') }

type Job = { id: number; order_id: string | null; request_id: string | null; kind: Kind | RqKind; to_email: string; tries: number; again: number }
/* '' = sent. final: trying again would not help */
type Result = { problem: string; final: boolean }
async function post(to: string, m: { subject: string; html: string; text: string }, reply: string, once: string, first: boolean): Promise<Result> {
  const name = (await shopRules()).name.replace(/[<>"\\\r\n]/g, '')
  if (toInbox) {
    const r = await fetch(new URL('/api/v1/send', db.replace(/:\d+$/, ':54324')), { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ From: { Email: 'orders@example.test', Name: name }, To: [{ Email: to }], ...(reply && { ReplyTo: [{ Email: reply }] }), Subject: m.subject, HTML: m.html, Text: m.text, Headers: { 'X-Once': once } }), cache: 'no-store', signal: AbortSignal.timeout(10000) })
    return r.ok ? { problem: '', final: true } : { problem: `Test inbox: ${r.status}`, final: false }
  }
  const r = await fetch((other ?? 'https://api.resend.com') + '/emails', { method: 'POST', headers: { Authorization: 'Bearer ' + key, 'Content-Type': 'application/json', 'Idempotency-Key': once }, body: JSON.stringify({ from: from!.includes('<') ? from : `"${name}" <${from}>`, to: [to], ...(reply && { reply_to: reply }), subject: m.subject, html: m.html, text: m.text }), cache: 'no-store', signal: AbortSignal.timeout(10000) })
  if (r.ok) return { problem: '', final: true }
  const e = await r.json().catch(() => ({})) as { name?: string; message?: string }
  if (r.status === 409 && e.name === 'invalid_idempotent_request') return first ? { problem: 'The email service mixed this up with another email. Send it again.', final: true } : { problem: '', final: true } // on a later try: it did go out before, only the answer got lost
  return { problem: `${r.status} ${e.name ?? ''}: ${e.message ?? ''}`.replaceAll(to, 'this address'), final: r.status === 400 || r.status === 422 } // a wrong key or an unproven domain can be put right, so those are tried again
}
const forStaff = ['alert', 'look', 'quit', 'wants', 'ask', 'question']
async function write(j: Job) {
  const all = office(), rules = await shopRules(), shop = { ...rules, test: isPreview }
  if (j.request_id) {
    const { data, error } = await all.from('quote_requests').select(RQ).eq('id', j.request_id).returns<RqRow[]>().single(); if (error) throw error
    return rqLetter(j.kind as RqKind, rqView(data as RqRow), shop, { request: `${site}/request#${refOf(data.no, rqKey(data.no))}`, admin: `${site}/admin/requests#${data.no}` })
  }
  const { data: o, error } = await all.from('orders').select('no').eq('id', j.order_id).single(); if (error) throw error
  const flags = j.kind === 'look' ? await all.from('order_flags').select('say').eq('order_id', j.order_id).is('done_at', null).order('id') : { data: [], error: null }; if (flags.error) throw flags.error
  const ref = refOf(o.no, mailKey(o.no)); return letter(j.kind as Kind, view((await orderBy(o.no))!), shop, { order: `${site}/order#${ref}`, invoice: `${site}/invoice#${ref}`, admin: `${site}/admin/orders?q=${o.no}` }, flags.data!.map(f => f.say))
}
async function one(j: Job) {
  let r: Result
  try {
    r = await post(j.to_email, await write(j), forStaff.includes(j.kind) ? '' : (await shopRules()).email, `${j.kind}-${j.order_id ?? j.request_id}-${j.id}-${j.again}`, j.tries === 1)
  } catch (e) { r = { problem: (e instanceof Error ? String(e) : (e as { message?: string })?.message ?? String(e)).replaceAll(j.to_email, 'this address'), final: false } }
  if (r.problem) console.error('mail', j.id, j.kind, r.problem)
  const { error } = await office().rpc('email_done', { p_id: j.id, p_again: j.again, p_problem: r.problem, p_final: r.final }); if (error) throw error
  return !r.problem
}
/* Sends what is waiting. Safe to call at any time and from many places at once: the database hands every email to one of them only. */
export async function sendMail(max = 20) {
  check(); if (!mailOn) return { sent: 0, failed: 0 }
  stockShelf(await shelf()) // for the colours a product wears
  let sent = 0, failed = 0
  while (sent + failed < max) {
    const { data, error } = await office().rpc('claim_emails', { p_max: 5 }); if (error) throw error; if (!data.length) break
    for (const ok of await Promise.allSettled((data as Job[]).map(one))) if (ok.status === 'fulfilled' && ok.value) sent++; else failed++
  }
  return { sent, failed }
}
export const mailSoon = () => sendMail().then(() => {}, e => console.error('sendMail', String(e)))
