import { after } from 'next/server'
import { Staff } from '@/components/Staff'
import { mailOn, mailSoon } from '@/lib/server/mail'
import { RQ, rqView, tidyUploads, type RqRow } from '@/lib/server/requests'
import type { Rates } from '@/lib/books'
import { need } from '@/lib/server/staff'
import { Requests, type Asked } from './Requests'
const WHAT = RQ + ', costs:quotes(id, quote_costs(cost)), emails(id, kind, status, sent_at, problem), photo_models(id, tall, tris, parts, holes, gone_at)'
type Row = RqRow & { costs: { id: string; quote_costs: { cost: number } | null }[]; emails: Asked['emails']; photo_models: Asked['solid'] }
export default async function Page({ searchParams }: { searchParams: Promise<{ q?: string | string[] }> }) {
  const q = String((await searchParams).q ?? '').replace(/[^\p{L}\p{M}\d@.+ -]/gu, '').trim().slice(0, 60), find = q && ['no', 'name', 'company', 'title', 'phone', 'email'].map(c => `${c}.ilike."%${q}%"`).join(',')
  const s = await need('requests'), of = () => { const x = s.db.from('quote_requests').select(WHAT); return find ? x.or(find) : x }
  // what waits for an answer is never left out, however old
  const [open, past, rates] = await Promise.all([of().eq('turn', 'shop').order('created_at', { ascending: false }).limit(300).returns<Row[]>(), of().or('turn.is.null,turn.eq.customer').order('created_at', { ascending: false }).limit(200).returns<Row[]>(), s.db.rpc('cost_rates')])
  if (open.error || past.error || rates.error) throw open.error ?? past.error ?? rates.error
  const all = [...open.data, ...past.data].sort((a, b) => b.created_at.localeCompare(a.created_at))
  const o = all.length ? await s.db.from('orders').select('no, asked, paid_at, status, hold_until').in('asked', all.map(r => r.no)) : { data: [], error: null }; if (o.error) throw o.error
  const list = all.map((r): Asked => { const mine = o.data.filter(x => x.asked === r.no); return { ...rqView(r), costs: Object.fromEntries(r.costs.flatMap(c => c.quote_costs ? [[c.id, c.quote_costs.cost]] : [])), emails: r.emails, solid: r.photo_models, orderNo: mine.find(x => x.paid_at)?.no ?? null, paying: mine.some(x => x.status === 'unpaid' && x.hold_until && +new Date(x.hold_until) > Date.now()) } })
  after(mailSoon); after(() => tidyUploads(20).catch(e => console.error('tidyUploads', e)))
  return <Staff value={s.staff}><Requests key={q} list={list} rates={rates.data as Rates} start={q} more={past.data.length === 200} mailOn={mailOn} /></Staff>
}
