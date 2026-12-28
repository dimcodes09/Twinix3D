import { after } from 'next/server'
import { plain } from '@/lib/contact'
import { okId } from '@/lib/requests'
import { DOWN } from '@/lib/server/codes'
import { allow, visitor } from '@/lib/server/limit'
import { at, box, person, photosSoon, photoState } from '@/lib/server/photo3d'
import { makerOn, shared } from '@/lib/server/maker'
import { photo } from '@/lib/server/sniff'
import { office, writer } from '@/lib/server/supabase'
import { going, whyNot } from '@/lib/solid'
const say = (status: number, text: string) => new Response(text, { status, headers: { 'Cache-Control': 'no-store' } }), LIMIT = 8e6
const user = async () => { const db = await writer('shop'); return { db, user: (await db.auth.getUser()).data.user } }

/* Without id: may this visitor turn photos into 3D, and how far are theirs. With id: the pictures of their own model, or their own photo back. There is no way to ask for the model itself */
export async function GET(req: Request) {
  try {
    const q = new URL(req.url).searchParams, id = q.get('id'), me = await user()
    if (id === null) { const s = await photoState(me.user); if (s.models.some(going)) after(photosSoon); return Response.json(s, { headers: { 'Cache-Control': 'private, no-store' } }) }
    const what = q.get('what') === 'photo' ? 'photo' as const : 'look' as const; if (!me.user || !okId(id)) return say(404, 'Not found')
    const { data: m } = await me.db.from('photo_models').select('name, type').eq('id', id).eq('user_id', me.user.id).is('gone_at', null).in('status', what === 'look' ? ['ready'] : ['ready', 'waiting', 'making', 'drawing', 'failed']).maybeSingle(); if (!m) return say(404, 'Not found')
    const { data, error } = await office().storage.from(box).download(at(id, what)); if (error) return say(502, 'The pictures could not be opened. Try again.')
    return new Response(data.stream(), { headers: { 'Content-Type': data.type.startsWith('image/') ? data.type : 'application/octet-stream', 'Content-Length': String(data.size), 'Cache-Control': 'private, no-store', 'Content-Security-Policy': "default-src 'none'; sandbox" } })
  } catch (e) { console.error('photo state', e); return say(502, DOWN) }
}

/* Takes one photo from a signed-in customer who said yes to sending it out */
export async function PUT(req: Request) {
  const from = req.headers.get('origin'); if (!from || !URL.canParse(from) || new URL(from).host !== req.headers.get('host')) return say(403, 'Not allowed')
  const all = office(); let id = ''
  try {
    const me = (await user()).user; if (!me?.email) return say(401, 'Please sign in again.')
    if (req.headers.get('x-yes') !== '1') return say(400, 'Tick the box first, so we may send your photo to the 3D maker.')
    if (!makerOn) return say(409, whyNot.closed)
    const size = Number(req.headers.get('content-length')); if (!size) return say(400, 'That photo is empty.'); if (size > LIMIT) return say(413, 'That photo is too big.')
    const b = new Uint8Array(await req.arrayBuffer()), type = photo(b); if (!type) return say(415, 'That is not a photo we can use. Send JPG, PNG or WebP.'); 
    if (!await allow('photo3d-ip', await visitor(), 12, 24 * 60)) return say(429, whyNot.today) // many phones share one address, so this one is loose. The strict limits are in the database
    let name = ''; try { name = plain(decodeURIComponent(req.headers.get('x-name') ?? '')).replace(/[\\/\r\n]+/g, ' ').trim() } catch { /* not a name */ }
    const { data, error } = await all.rpc('add_photo', { p_user: me.id, p_person: person(me.email), p_shared: shared, p_name: [...name].slice(0, 100).join('') || 'photo', p_type: type })
    if (error && error.message in whyNot) return say(409, whyNot[error.message]); if (error) throw error; id = data
    const up = await all.storage.from(box).upload(at(id, 'photo'), b, { contentType: type }); if (up.error) throw up.error
    const ok = await all.rpc('photo_here', { p_id: id }); if (ok.error) throw ok.error
    after(photosSoon); return Response.json({ id }, { headers: { 'Cache-Control': 'no-store' } })
  } catch (e) { console.error('photo to 3D', e); if (id) { await all.storage.from(box).remove([at(id, 'photo')]).catch(() => {}); await all.rpc('drop_photo', { p_id: id }).then(() => {}, () => {}) } return say(502, DOWN) }
}
