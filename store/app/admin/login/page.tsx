import type { Metadata } from 'next'
import { redirect } from 'next/navigation'
import { homeOf, type Role } from '@/lib/roles'
import { office, who } from '@/lib/server/supabase'
import { StaffLogin } from './StaffLogin'
export const metadata: Metadata = { title: 'Sign in' }
export default async function Page() {
  const s = await who('admin', '/admin/login'); if (!s) return <StaffLogin stage="email" />
  const { data: role } = await s.db.rpc('my_role'); if (role) redirect(homeOf(role as Role))
  const { data: staff } = await office().from('staff').select('user_id').eq('user_id', s.user.id).eq('active', true).maybeSingle()
  return <StaffLogin stage={!staff ? 'email' : s.user.factors?.some(f => f.status === 'verified') ? 'code' : 'setup'} email={s.user.email} />
}
