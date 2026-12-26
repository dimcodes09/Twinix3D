import { plain } from '@/lib/contact'
import { okKey } from '@/lib/orders'
import { okId } from '@/lib/requests'
import { DOWN } from '@/lib/server/codes'
import { allow, visitor } from '@/lib/server/limit'
import { hash } from '@/lib/server/orders'
import { theirRequest } from '@/lib/server/requests'
import { guard, peek, sniff } from '@/lib/server/sniff'
import { office } from '@/lib/server/supabase'
const say = (status: number, text: string) => new Response(text, { status, headers: { 'Cache-Control': 'no-store' } })
const LIMIT = 50 * 1024 * 1024

/* A browser only hears a no after it has sent the whole file. Without this it says the internet is gone */
const drain = async (b: ReadableStream<Uint8Array>) => { const r = b.getReader(); while (!(await r.read()).done); }

/* Takes one file for a request that is about to be sent. It belongs to nobody until the request with the same secret arrives, and is deleted after 3 hours if that never happens.
   The secret and the file's name travel in headers, so they reach no log. */
export async function PUT(req: Request) {
  const from = req.headers.get('origin'), key = req.headers.get('x-key'), look = req.headers.get('x-look') === '1', size = Number(req.headers.get('content-length')); let id = '', rest: ReadableStream<Uint8Array> | null = req.body
  const no = async (status: number, text: string) => { await drain(rest!).catch(() => {}); return say(status, text) }
  if (!from || !URL.canParse(from) || new URL(from).host !== req.headers.get('host') || !okKey(key)) return say(403, 'Not allowed')
  if (!req.body || !size) return say(400, 'That file is empty.'); if (size > LIMIT || (look && size > 3e6)) return say(413, 'That file is over 50 MB.')
  const all = office()
  try {
    const who = await visitor(); if (!await allow('upload-ip', who, 80, 60)) return no(429, 'That is a lot of files. Please wait a while and try again.')
    let name = ''; try { name = plain(decodeURIComponent(req.headers.get('x-name') ?? '')).replace(/[\\/\r\n]+/g, ' ').trim() } catch { /* not a name */ } const cut = [...name]; if (cut.length > 110) name = cut.slice(0, 70).join('') + '…' + cut.slice(-30).join(''); if (!name) return no(400, 'That file has no name.')
    const { first, all: body } = await peek(req.body, 65536), is = sniff(first, name, size); rest = body
    if (!is || (look && is.kind !== 'photo')) return no(415, `${name} is not a file we can use. Send STL, 3MF, OBJ, JPG, PNG or WebP.`)
    const { data, error } = await all.rpc('add_file', { p_key_hash: hash(key), p_name: name, p_kind: look ? 'look' : is.kind, p_type: is.type, p_size: size, p_visitor: hash(process.env.SUPABASE_SECRET_KEY + who) })
    if (error?.message === 'too_many_files' || error?.message === 'too_big') return no(413, error.message === 'too_big' ? 'Your files are over 150 MB together. Send the most important ones.' : 'That is too many files. Send the most important ones.')
    if (error?.message === 'too_much') return no(429, 'You sent a lot of files today. Try again tomorrow, or send us a link to them in a message.')
    if (error?.message === 'full') { console.error('upload: the space for new files is full'); return no(503, 'We are getting a lot of files right now. Please try again in an hour.') }
    if (error) throw error; id = data
    const up = await all.storage.from('requests').upload('r/' + id, body.pipeThrough(guard(LIMIT, is.must)), { contentType: is.type, duplex: 'half' }).catch(e => ({ error: e })); if (up.error) {
      await undo(id); const why = String(up.error?.cause ?? up.error) + String(up.error?.originalError?.cause ?? up.error?.originalError ?? '')
      if (is.must && !why.includes('too_big') && why.includes('wrong_file')) return say(415, `${name} is not a 3MF file. Export it again, or send an STL.`)
      throw up.error
    }
    const ok = await all.rpc('file_ready', { p_id: id }); if (ok.error) throw ok.error
    return Response.json({ id }, { headers: { 'Cache-Control': 'no-store' } })
  } catch (e) { console.error('upload', e); if (id) await undo(id); return say(502, DOWN) }
}
async function undo(id: string) { const all = office(); const r = await all.storage.from('requests').remove(['r/' + id]).catch(error => ({ error })); if (!r.error) await all.rpc('drop_file', { p_id: id }).then(() => {}, () => {}) } // if it could not be removed, the hourly clean-up tries again

/* A file of the visitor's own request: theirs, or one we sent them */
export async function GET(req: Request) {
  const q = new URL(req.url).searchParams, id = q.get('id'), r = okId(id) ? await theirRequest<{ id: string }>(q.get('no') ?? '', req.headers.get('x-key') || undefined, 'id') : null; if (!r) return say(404, 'Not found')
  if (!await allow('file-ip', await visitor(), 400, 60)) return say(429, 'That is a lot of tries. Please wait a while and try again.')
  const all = office(), { data: f } = await all.from('quote_files').select('name, type, size').eq('id', id!).eq('request_id', r.id).is('gone_at', null).maybeSingle(); if (!f) return say(404, 'Not found')
  const { data, error } = await all.storage.from('requests').download('r/' + id).asStream(); if (error) return say(502, 'The file could not be opened. Try again.') // passed on while it arrives, never held whole
  return new Response(data, { headers: { 'Content-Type': f.type, 'Content-Length': String(f.size), 'Content-Disposition': `${f.type.startsWith('image/') ? 'inline' : 'attachment'}; filename*=UTF-8''${encodeURIComponent(f.name)}`, 'Cache-Control': 'no-store' } })
}
