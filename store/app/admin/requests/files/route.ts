import { okId } from '@/lib/requests'
import { fileOut } from '@/lib/server/body'
import { needToAct } from '@/lib/server/staff'
const say = (status: number, text: string) => new Response(text, { status, headers: { 'Cache-Control': 'no-store' } })
/* A file from a request, for the owner. Checked here, and again by the storage rules. Pictures are shown, everything else is only ever saved */
export async function GET(req: Request) {
  const { db } = await needToAct('requests').catch(() => ({ db: null })); if (!db) return say(403, 'Please sign in again.')
  const q = new URL(req.url).searchParams, id = q.get('id'); if (!okId(id)) return say(404, 'Not found')
  const { data: f } = await db.from('quote_files').select('name, type, size').eq('id', id).is('gone_at', null).maybeSingle(); if (!f) return say(404, 'This file is not here any more.')
  const { data, error } = await db.storage.from('requests').download('r/' + id).asStream(); if (error) return say(502, 'The file could not be opened. Try again.')
  return fileOut(data, { 'Content-Type': f.type, 'Content-Length': String(f.size), 'Content-Disposition': `${f.type.startsWith('image/') && !q.has('save') ? 'inline' : 'attachment'}; filename*=UTF-8''${encodeURIComponent(f.name)}`, 'Cache-Control': 'private, no-store' })
}
