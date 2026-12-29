import 'server-only'
import { createHmac } from 'node:crypto'
import { office } from './supabase'
export { visitor } from './address'

/* Counts attempts in the database, so the limit holds across all servers. Emails and addresses are stored only as fingerprints. */
const print = (s: string) => createHmac('sha256', process.env.SUPABASE_SECRET_KEY!).update(s).digest('hex').slice(0, 32)
async function count(what: string, who: string, max: number, minutes: number) {
  const { data, error } = await office().rpc('take_attempt', { p_key: what + ':' + print(who), p_max: max, p_seconds: minutes * 60 })
  if (error) throw error // if we cannot count, nobody gets in
  return data === true
}
/* An IPv6 address is cheap: one person can get 65,000 of the blocks that count as one home. So the bigger block they all lie in counts too, 20 times looser, because a mobile network can put many phones into one */
export async function allow(what: string, who: string, max: number, minutes: number) {
  return await count(what, who, max, minutes) && (!/^[0-9a-f]+(:[0-9a-f]+){3}$/.test(who) || await count(what + '-net', who.split(':').slice(0, 3).join(':'), max * 20, minutes))
}
