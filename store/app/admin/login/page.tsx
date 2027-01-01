import type { Metadata } from 'next'
import { redirect } from 'next/navigation'
import { homeOf, type Role } from '@/lib/roles'
import { who } from '@/lib/server/supabase'
import { StaffLogin } from './StaffLogin'
export const metadata: Metadata = { title: 'Sign in' }
export default async function Page() {
  const s = await who('admin', '/admin/login'), role = s && (await s.db.rpc('my_role')).data; if (role) redirect(homeOf(role as Role))
  return <StaffLogin />
}
