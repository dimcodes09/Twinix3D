import { bytesOf, fileIn, fileOut } from '@/lib/server/body'
import { needToAct } from '@/lib/server/staff'
const say = (status: number, text: string) => new Response(text, { status, headers: { 'Cache-Control': 'no-store' } })
const starts = (b: Uint8Array, s: string, at = 0) => [...s].every((c, i) => b[at + i] === c.charCodeAt(0))
/* what a file really is, whatever its name says */
const kind = (b: Uint8Array) => starts(b, 'RIFF') && starts(b, 'WEBP', 8) ? 'image/webp' : starts(b, '\x89PNG\r\n\x1a\n') ? 'image/png' : b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff ? 'image/jpeg' : ''

/* Saves one file while a product is being edited. Owners and product helpers only: checked here, and again by the storage rules, which keep helpers to their own hidden products. */
export async function PUT(req: Request) {
  const { db } = await needToAct('products').catch(() => ({ db: null })); if (!db) return say(403, 'Please sign in again.')
  const from = req.headers.get('origin'); if (!from || new URL(from).host !== req.headers.get('host')) return say(403, 'Not allowed')
  const q = new URL(req.url).searchParams, box = q.get('box'), at = q.get('at') ?? '', size = Number(req.headers.get('content-length')), sent = fileIn(req)
  if (!sent || !size) return say(400, 'The file is empty.')
  if (box === 'originals') {
    if (!/^p\/[0-9a-f-]{36}\/[a-z0-9-]{4,40}$/.test(at)) return say(400, 'Wrong file name')
    if (size > 50 * 1024 * 1024) return say(413, 'That file is over 50 MB.')
    const { error } = await db.storage.from(box).upload(at, sent, { contentType: 'application/octet-stream', duplex: 'half' })
    if (error) { console.error('original', error); return say(502, 'The file could not be saved. Try again.') }
    return say(200, 'ok')
  }
  const m = /^p\/[0-9a-f-]{36}\/[a-z0-9-]{4,40}\.(webp|bin|jpg)$/.exec(at); if (box !== 'shop' || !m) return say(400, 'Wrong file name')
  if (size > 8 * 1024 * 1024) return say(413, 'That file is too big.')
  const b = await bytesOf(sent, 8 * 1024 * 1024); if (!b) return say(413, 'That file is too big.'); const type = m[1] === 'bin' ? (starts(b, 'TWX1') ? 'application/octet-stream' : '') : m[1] === 'jpg' ? (kind(b) === 'image/jpeg' ? 'image/jpeg' : '') : kind(b)
  if (!type) return say(415, 'That is not a picture or a model we can show.')
  const { error } = await db.storage.from(box).upload(at, b, { contentType: type, cacheControl: '31536000' })
  if (error) { console.error('shop file', error); return say(502, 'The file could not be saved. Try again.') }
  return say(200, 'ok')
}
/* gives the owner their own model file back */
export async function GET(req: Request) {
  const { db } = await needToAct('products').catch(() => ({ db: null })); if (!db) return say(403, 'Please sign in again.')
  const id = new URL(req.url).searchParams.get('product') ?? ''; if (!/^[0-9a-f-]{36}$/.test(id)) return say(404, 'Not found')
  const { data: p } = await db.from('product_private').select('original, original_name').eq('product_id', id).maybeSingle(); if (!p?.original) return say(404, 'This product has no saved model file.')
  const { data, error } = await db.storage.from('originals').download(p.original).asStream(); if (error) return say(502, 'The file could not be opened. Try again.')
  return fileOut(data, { 'Content-Type': 'application/octet-stream', 'Content-Disposition': `attachment; filename*=UTF-8''${encodeURIComponent(p.original_name ?? 'model.stl')}`, 'Cache-Control': 'no-store' })
}
