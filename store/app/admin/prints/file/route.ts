import { needToAct } from '@/lib/server/staff'
import { office } from '@/lib/server/supabase'
const say = (status: number, text: string) => new Response(text, { status, headers: { 'Cache-Control': 'no-store' } })
/* The 3D file of a job in the queue, for whoever prints it. The database says which files belong to which open job */
export async function GET(req: Request) {
  const { db } = await needToAct('prints').catch(() => ({ db: null })); if (!db) return say(403, 'Please sign in again.')
  const q = new URL(req.url).searchParams, job = Number(q.get('job')), n = Number(q.get('n') ?? 0); if (!Number.isSafeInteger(job) || job < 1 || !Number.isSafeInteger(n) || n < 0) return say(404, 'Not found')
  const { data: l, error } = await db.rpc('print_files', { p_job: job }); if (error) { console.error('print file', error); return say(502, 'The file could not be opened. Try again.') }
  const f = (l as { bucket: string; path: string; name: string }[])[n]; if (!f) return say(404, 'This job is not open any more, or its file is gone.')
  const d = await office().storage.from(f.bucket).download(f.path).asStream(); if (d.error) return say(502, 'The file could not be opened. Try again.')
  return new Response(d.data, { headers: { 'Content-Type': 'application/octet-stream', 'Content-Disposition': `attachment; filename*=UTF-8''${encodeURIComponent(f.name)}`, 'Cache-Control': 'private, no-store' } })
}
