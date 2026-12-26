import 'server-only'
import { createHmac } from 'node:crypto'
import { headers } from 'next/headers'
import { office } from './supabase'

/* Counts attempts in the database, so the limit holds across all servers. Emails and addresses are stored only as fingerprints. */
export async function allow(what: string, who: string, max: number, minutes: number) {
  const key = what + ':' + createHmac('sha256', process.env.SUPABASE_SECRET_KEY!).update(who).digest('hex').slice(0, 32)
  const { data, error } = await office().rpc('take_attempt', { p_key: key, p_max: max, p_seconds: minutes * 60 })
  if (error) throw error // if we cannot count, nobody gets in
  return data === true
}
/* one home has billions of long (IPv6) addresses, so only the first half counts */
const home = (ip: string) => { if (!ip.includes(':') || ip.includes('.')) return ip; const [a, b] = ip.toLowerCase().split('::'), x = a ? a.split(':') : [], y = b ? b.split(':') : []; return [...x, ...Array(b === undefined ? 0 : Math.max(0, 8 - x.length - y.length)).fill('0'), ...y].slice(0, 4).map(g => g.replace(/^0+(?=.)/, '')).join(':') }
export async function visitor() { const h = await headers(); return home(h.get('cf-connecting-ip') ?? h.get('x-forwarded-for')?.split(',')[0].trim() ?? 'unknown') }
