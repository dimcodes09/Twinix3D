import 'server-only'
import { createHmac } from 'node:crypto'
import type { PhotoState } from '@/lib/solid'
import { onCloudflare } from './address'
import { make, makerOn, NotMade, practice, shared } from './maker'
import { draw, pack, readGlb } from './solid'
import { office } from './supabase'

/* Photo to 3D. The model goes from the maker into private storage and is drawn there. A customer's browser only ever gets "look", the sheet of pictures.
   Nothing here gives "model" to anybody: the only two ways to it are the owner's page and the print queue. */
export const box = 'solids', at = (id: string, what: 'photo' | 'model.glb' | 'look') => `m/${id}/${what}`
/* asha.k+shop@gmail.com is asha.k@gmail.com is ashak@gmail.com */
export function person(email: string) {
  let [name, host] = email.toLowerCase().split('@'); name = name.split('+')[0]; if (host === 'googlemail.com') host = 'gmail.com'; if (host === 'gmail.com') name = name.replaceAll('.', '')
  return createHmac('sha256', process.env.SUPABASE_SECRET_KEY!).update(`person:${name}@${host}`).digest('hex')
}
export async function photoState(user: { id: string; email?: string } | null): Promise<PhotoState> {
  const { data, error } = await office().rpc('photo_state', { p_user: user?.id ?? null, p_person: user?.email ? person(user.email) : null, p_shared: shared }); if (error) throw error
  const no = makerOn ? data.no : 'closed'; return { open: no !== 'closed', me: !!user, practice, no, models: data.models }
}

/* Works through the queue, one after the other. May be called at any time and by anybody: the database gives each photo to one only */
export async function workPhotos() {
  if (!makerOn) return 0
  const all = office(), files = all.storage.from(box); let done = 0
  for (;;) {
    const { data: job, error } = await all.rpc('claim_photo'); if (error) throw error; if (!job) return done
    const { id, run, type } = job as { id: string; run: string; type: string }, step = async (p: object) => { const r = await all.rpc('photo_step', { p_id: id, p_run: run, p }); if (r.error) throw r.error; return r.data as boolean }
    const keep = async (what: 'model.glb' | 'look', body: Uint8Array, contentType: string) => { const r = await files.upload(at(id, what), body, { contentType, upsert: true, cacheControl: '0' }); if (r.error) throw r.error }
    try {
      const p = await files.download(at(id, 'photo')); if (p.error) throw p.error
      const glb = await make(new Blob([await p.data.arrayBuffer()], { type }), 'photo.' + type.split('/')[1]); if (!await step({ status: 'drawing' })) continue
      const s = readGlb(glb), look = await pack(draw(s))
      await keep('model.glb', glb, 'model/gltf-binary'); await keep('look', look.body, look.type)
      await step({ status: 'ready', box: s.box, vol: s.vol, area: s.area, tris: s.tris, parts: s.parts, holes: s.holes }); done++
    } catch (e) { console.error('photo to 3D', id, String(e)); const mine = e instanceof NotMade; await step({ status: 'failed', problem: mine || String(e).includes('model:') ? String((e as Error).message) : 'our side', again: mine ? e.again : true }) }
  }
}
/* Right after an answer. Cloudflare stops such work after 30 seconds, and a real photo takes longer: it would be lost halfway and cost the customer a try. There the timer does it, within a minute */
export const photosSoon = async () => { if (!onCloudflare || practice) await workPhotos().catch(e => console.error('workPhotos', e)) }

/* deletes what nobody needs any more: photo, model and pictures. The database says which */
export async function tidyPhotos(max: number) {
  const all = office(), { data, error } = await all.rpc('old_photos', { p_max: max }); if (error) throw error
  const ids = (data as { id: string }[]).map(m => m.id); if (!ids.length) return 0
  const r = await all.storage.from(box).remove(ids.flatMap(i => [at(i, 'photo'), at(i, 'model.glb'), at(i, 'look')])); if (r.error) throw r.error // they stay on the list and are tried again
  const e = await all.rpc('forget_photos', { p_ids: ids }); if (e.error) throw e.error
  return ids.length
}
