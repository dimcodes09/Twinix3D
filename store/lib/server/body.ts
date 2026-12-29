import 'server-only'
import type { AsyncLocalStorage } from 'node:async_hooks'
type Bytes = ReadableStream<Uint8Array>
/* Reads a message, but never more than this many bytes: null = too much. A sender can leave out how long it is, so it is counted while it arrives */
export async function bytesOf(body: Bytes | null, most: number): Promise<Buffer | null> {
  if (!body) return Buffer.alloc(0)
  const r = body.getReader(), got: Uint8Array[] = []; let n = 0
  for (;;) { const x = await r.read(); if (x.done) return Buffer.concat(got); n += x.value.length; if (n > most) { await r.cancel().catch(() => {}); return null } got.push(x.value) }
}
/* what another service sent us, as text */
export async function textOf(req: Request, most = 200_000): Promise<string | null> {
  return Number(req.headers.get('content-length') ?? 0) > most ? null : (await bytesOf(req.body, most))?.toString('utf8') ?? null
}
/* On Cloudflare a message is held in memory as a whole before the shop sees it, and a server there is too small for a few big files at once.
   So worker.mjs hands files over here while they arrive, and takes the files we send the same way. Anywhere else these two change nothing. */
const wire = () => (globalThis as unknown as Record<symbol, AsyncLocalStorage<{ in: Bytes | null; out: Bytes | null }> | undefined>)[Symbol.for('twinix-files')]?.getStore()
export const fileIn = (req: Request): Bytes | null => { const w = wire(); return w ? w.in : req.body }
export function fileOut(body: Bytes, headers: Record<string, string>) { const w = wire(); if (!w) return new Response(body, { headers }); w.out = body; return new Response(null, { headers }) }
