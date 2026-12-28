import type { Metadata } from 'next'
import { after } from 'next/server'
import { Staff } from '@/components/Staff'
import { makerOn, practice, shared } from '@/lib/server/maker'
import { photosSoon, tidyPhotos } from '@/lib/server/photo3d'
import { need } from '@/lib/server/staff'
import { Photos, type Row } from './Photos'
export const metadata: Metadata = { title: 'Photo to 3D' }
export default async function Page() {
  const s = await need('photos'), day = new Date(Date.now() - 24 * 36e5).toISOString()
  const [l, r, n] = await Promise.all([s.db.from('photo_models').select('id, email, status, name, tries, problem, box, vol, area, tris, parts, holes, tall, gone_at, created_at, quote_requests(no, title)').neq('status', 'new').order('created_at', { ascending: false }).limit(60).returns<Row[]>(), s.db.from('shop_settings').select('photo3d, photo3d_daily').single(), s.db.from('photo_models').select('tries').gte('created_at', day)])
  const bad = l.error ?? r.error ?? n.error; if (bad) throw bad
  after(photosSoon); after(() => tidyPhotos(20).catch(e => console.error('tidyPhotos', e)))
  return <Staff value={s.staff}><Photos list={l.data!} on={r.data!.photo3d} daily={r.data!.photo3d_daily} used={n.data!.reduce((x, m) => x + m.tries, 0)} maker={practice ? 'practice' : !makerOn ? 'none' : shared ? 'shared' : 'own'} /></Staff>
}
