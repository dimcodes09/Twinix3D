import type { Metadata } from 'next'
import { payOn, practice } from '@/lib/server/razorpay'
import { who } from '@/lib/server/supabase'
import { hidden } from '@/lib/server/seo'
import { Checkout } from './Checkout'
export const metadata: Metadata = { title: 'Checkout', ...hidden }
export default async function Page() {
  const s = await who('shop', '/checkout'), [p, a] = s ? await Promise.all([s.db.from('profiles').select('name, phone').maybeSingle(), s.db.from('addresses').select('line, city, state, pin').eq('is_default', true).maybeSingle()]) : []
  return <Checkout online={payOn} practice={practice} me={{ email: s?.user.email ?? '', name: '', phone: '', line: '', city: '', state: '', pin: '', ...p?.data, ...a?.data }} />
}
