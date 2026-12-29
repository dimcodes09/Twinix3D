/* Product pictures and light 3D files. The browser asks us, never the storage itself. Names never repeat, so copies can be kept for ever. */
const OK = /^p\/[0-9a-f-]{36}\/[a-z0-9-]{4,60}\.(webp|bin|jpg)$/, types = ['image/webp', 'image/png', 'image/jpeg', 'application/octet-stream']
export async function GET(_: Request, { params }: { params: Promise<{ at: string[] }> }) {
  const at = (await params).at.join('/'); if (!OK.test(at)) return new Response('Not found', { status: 404 })
  const r = await fetch(`${process.env.SUPABASE_URL}/storage/v1/object/public/shop/${at}`, { cache: 'no-store' }).catch(() => null)
  if (!r || r.status >= 500) return new Response('Try again in a minute', { status: 503 })
  if (!r.ok) return new Response('Not found', { status: 404 })
  const type = r.headers.get('content-type') ?? '', size = r.headers.get('content-length')
  return new Response(r.body, { headers: { 'Content-Type': types.includes(type) ? type : 'application/octet-stream', 'Cache-Control': 'public, max-age=31536000, immutable', 'Content-Security-Policy': "default-src 'none'; sandbox", ...(size ? { 'Content-Length': size } : {}) } })
}
