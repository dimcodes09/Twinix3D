import { Staff } from '@/components/Staff'
import { need } from '@/lib/server/staff'
import { Prints, type Job, type Short } from './Prints'
const WHAT = 'id, order_no, return_id, slug, name, what, colour, size_name, mm, mat, asked, qty, made, last, status, void, printer_id, grams, hours, used, fails, due, done_at, updated_at'
export default async function Page() {
  const s = await need('prints'), jobs = () => s.db.from('print_jobs').select(WHAT)
  const [open, done, printers, files, fil] = await Promise.all([jobs().in('status', ['waiting', 'printing']).order('due').order('id').limit(500).returns<Job[]>(), jobs().eq('status', 'done').gt('done_at', new Date(Date.now() - 2 * 864e5).toISOString()).order('done_at', { ascending: false }).limit(60).returns<Job[]>(), s.db.from('printers').select('id, name, active').order('name'), s.db.rpc('print_files'), s.db.rpc('filament_now')])
  const bad = open.error ?? done.error ?? printers.error ?? files.error ?? fil.error; if (bad) throw bad
  const f = files.data as { job_id: number; name: string }[]
  return <Staff value={s.staff}><Prints jobs={[...open.data!, ...done.data!].map(j => ({ ...j, files: f.filter(x => x.job_id === j.id).map(x => x.name) }))} printers={printers.data!} short={(fil.data as (Short & { counted: boolean })[]).filter(x => x.counted && x.grams < x.need)} /></Staff>
}
