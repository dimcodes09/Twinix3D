import type { Metadata } from 'next'
import { who } from '@/lib/server/supabase'
import { Account } from './Account'
export const metadata: Metadata = { title: 'Your account' }
export default async function Page() {
  const s = await who('shop', '/account'); if (!s) return <Account me="" />
  const [p, a] = await Promise.all([s.db.from('profiles').select('name, phone').maybeSingle(), s.db.from('addresses').select('line, city, state, pin').eq('is_default', true).maybeSingle()])
  if (p.error || a.error) throw p.error ?? a.error
  return <Account me={s.user.email!} details={{ name: '', phone: '', line: '', city: '', state: '', pin: '', ...p.data, ...a.data }} />
}
