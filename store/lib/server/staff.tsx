import 'server-only'
import { redirect } from 'next/navigation'
import { Staff, type Me } from '@/components/Staff'
import { homeOf, may, type Area, type Role } from '@/lib/roles'
import { who, writer } from './supabase'

/* Every admin page goes through here. The database decides the role: see private.staff_role(). */
export async function need(area: Area) {
  const s = await who('admin', '/admin' + (area && '/' + area)); if (!s) redirect('/admin/login')
  const [{ data }, todo] = await Promise.all([s.db.rpc('my_role'), s.db.rpc('admin_todo')]), role = data as Role | null
  if (!role) redirect('/admin/login')
  if (!may(role, area)) redirect(homeOf(role))
  const staff: Me = { role, email: s.user.email!, todo: todo.data ?? {} }
  return { db: s.db, id: s.user.id, email: s.user.email!, role, staff }
}
export async function gate(area: Area, page: React.ReactNode) {
  return <Staff value={(await need(area)).staff}>{page}</Staff>
}
/* Every admin action goes through here. An action can be called without opening its page, so it checks again. */
export async function needToAct(area: Area) {
  const db = await writer('admin'), { data: { user } } = await db.auth.getUser(), { data: role } = user ? await db.rpc('my_role') : { data: null }
  if (!user || !role || !may(role as Role, area)) throw Error('Not allowed')
  return { db, id: user.id, email: user.email!, role: role as Role }
}
