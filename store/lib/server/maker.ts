import 'server-only'
/* The only file that knows who turns a photo into a 3D model: a Direct3D-V3 tool on Hugging Face, or the practice maker on this computer. To change to another service, change this file. */
const url = process.env.PHOTO3D_URL ?? '', key = process.env.HF_TOKEN ?? '', LIMIT = 40e6
const at = URL.canParse(url) ? new URL(url) : null, here = !!at && ['localhost', '127.0.0.1'].includes(at.hostname)
export const practice = here
/* on: photos can be sent somewhere at all */
export const makerOn = !!at && (here || (at.protocol === 'https:' && at.hostname.endsWith('.hf.space') && !!key))
/* somebody else runs it, so customers' photos must not go there. Only PHOTO3D_OWN=yes says that the tool is our own copy */
export const shared = !here && process.env.PHOTO3D_OWN !== 'yes'

/* again: worth a second try. quota: the free time of today is used up */
export class NotMade extends Error { constructor(why: string, public again = true) { super(why) } }
type File = { path?: string; url?: string }
export async function make(photo: Blob, name: string): Promise<Uint8Array> {
  if (!at || !makerOn) throw new NotMade('not set up', false)
  const base = at.origin, stop = AbortSignal.timeout(5 * 60_000), auth: Record<string, string> = here ? {} : { Authorization: 'Bearer ' + key }
  const ask = async (to: string, o: RequestInit = {}) => { const r = await fetch(to, { ...o, headers: { ...auth, ...o.headers }, signal: stop, cache: 'no-store', redirect: 'manual' }); if (r.status === 429) throw new NotMade('quota', false); if (!r.ok) throw new NotMade(`${new URL(to).pathname.split('/').pop()} said ${r.status}`); return r }
  const c = await (await ask(base + '/config')).json() as { api_prefix?: string; dependencies: { id: number; api_name?: string }[] }, api = base + (c.api_prefix ?? ''), fn = c.dependencies.find(d => d.api_name === 'generate')?.id; if (fn === undefined) throw new NotMade('the tool has changed', false)
  const form = new FormData(); form.append('files', photo, name); const [path] = await (await ask(api + '/upload', { method: 'POST', body: form })).json() as string[]
  const session_hash = crypto.randomUUID().replaceAll('-', '').slice(0, 11), json = { method: 'POST', headers: { 'Content-Type': 'application/json' } }
  const data = [{ path, url: `${api}/file=${path}`, orig_name: name, mime_type: photo.type, meta: { _type: 'gradio.FileData' } }, '512', Math.floor(Math.random() * 1e6), 8, 250000, true] // photo, detail, chance, steps, triangles, take the background away
  await ask(api + '/queue/join', { ...json, body: JSON.stringify({ data, fn_index: fn, session_hash, event_data: null, trigger_id: null }) })
  const out = await answer((await ask(`${api}/queue/data?session_hash=${session_hash}`)).body!), f = ((out[0] as { value?: File })?.value ?? out[0]) as File | undefined
  if (!f?.path && !f?.url) throw new NotMade('no model came back')
  const from = new URL(f.url ?? `${api}/file=${f.path}`); if (from.origin !== base) throw new NotMade('the model is somewhere else', false) // our key goes nowhere but to the tool
  const r = await ask(from.href), got: Uint8Array[] = []; let n = 0
  for await (const b of r.body as unknown as AsyncIterable<Uint8Array>) { n += b.length; if (n > LIMIT) throw new NotMade('the model is too heavy', false); got.push(b) }
  return Buffer.concat(got)
}
/* listens until the tool says it is done */
async function answer(body: ReadableStream<Uint8Array>): Promise<unknown[]> {
  const read = new TextDecoder(); let rest = ''
  for await (const b of body as unknown as AsyncIterable<Uint8Array>) {
    rest += read.decode(b, { stream: true }); const lines = rest.split('\n'); rest = lines.pop()!; if (rest.length > 2e6) break
    for (const l of lines) {
      if (!l.startsWith('data:')) continue
      const m = JSON.parse(l.slice(5)) as { msg: string; success?: boolean; output?: { data?: unknown[]; error?: string } }
      if (m.msg === 'process_completed') { if (m.success && m.output?.data) return m.output.data; const why = String(m.output?.error ?? 'it did not work'); throw new NotMade(/quota/i.test(why) ? 'quota' : why.replace(/<[^>]*>/g, ' ').slice(0, 150), !/quota/i.test(why)) }
      if (m.msg === 'queue_full') throw new NotMade('the tool is full')
      if (m.msg === 'unexpected_error') throw new NotMade('the tool stopped')
    }
  }
  throw new NotMade('the connection dropped')
}
