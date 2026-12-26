import { Staff } from '@/components/Staff'
import { need } from '@/lib/server/staff'
import { Reviews, type Review } from './Reviews'
export default async function Page() {
  const s = await need('reviews'), of = () => s.db.from('reviews').select('id, name, stars, say, colour, status, why, reply, created_at, updated_at, products(slug, name)')
  const [wait, rest] = await Promise.all([of().eq('status', 'waiting').order('created_at').limit(300).returns<Review[]>(), of().neq('status', 'waiting').order('created_at', { ascending: false }).limit(300).returns<Review[]>()]) // the ones to check are never left out
  if (wait.error || rest.error) throw wait.error ?? rest.error
  return <Staff value={s.staff}><Reviews list={[...wait.data, ...rest.data]} /></Staff>
}
