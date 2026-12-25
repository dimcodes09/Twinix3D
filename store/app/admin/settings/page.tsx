import { Staff } from '@/components/Staff'
import { need } from '@/lib/server/staff'
import { shopRules } from '@/lib/server/rules'
import { Settings } from './Settings'
export default async function Page() {
  const s = await need('settings')
  const [people, log, rules] = await Promise.all([
    s.db.from('staff').select('user_id, email, role, active').order('created_at'),
    s.db.from('audit_log').select('id, at, actor_email, action, target, detail').order('id', { ascending: false }).limit(15),
    shopRules(true),
  ])
  if (people.error || log.error) throw people.error ?? log.error
  return <Staff value={{ role: s.role, email: s.email }}><Settings me={s.id} people={people.data} log={log.data} rules={rules} /></Staff>
}
