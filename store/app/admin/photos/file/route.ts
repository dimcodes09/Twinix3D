import { okId } from '@/lib/requests'
import { at, box } from '@/lib/server/photo3d'
import { readGlb, toStl } from '@/lib/server/solid'
import { needToAct } from '@/lib/server/staff'
const say = (status: number, text: string) => new Response(text, { status, headers: { 'Cache-Control': 'no-store' } })
/* The photo, the pictures or the print file (what=stl) of a model made from a photo. Owner only: checked here, and again by the storage rules */
export async function GET(req: Request) {
  const { db } = await needToAct('photos').catch(() => ({ db: null })); if (!db) return say(403, 'Please sign in again.')
  const q = new URL(req.url).searchParams, id = q.get('id'), what = q.get('what'), mm = Number(q.get('mm') ?? 100); if (!okId(id) || !['photo', 'look', 'stl'].includes(what!) || !(mm >= 20 && mm <= 400)) return say(404, 'Not found')
  const { data, error } = await db.storage.from(box).download(at(id, what === 'stl' ? 'model.glb' : what as 'photo' | 'look')); if (error) return say(404, 'This file is not here any more.')
  const head = { 'Cache-Control': 'private, no-store', 'Content-Security-Policy': "default-src 'none'; sandbox" }
  if (what !== 'stl') return new Response(data.stream(), { headers: { ...head, 'Content-Type': data.type.startsWith('image/') ? data.type : 'application/octet-stream', 'Content-Length': String(data.size) } })
  const b = toStl(readGlb(new Uint8Array(await data.arrayBuffer())), mm)
  return new Response(new Uint8Array(b), { headers: { ...head, 'Content-Type': 'application/octet-stream', 'Content-Length': String(b.length), 'Content-Disposition': `attachment; filename="from-photo-${id.slice(0, 6)}-${mm}mm.stl"` } })
}
