import 'server-only'
/* What another service sent us, as text, but never more than this many bytes: null = too much. A sender can leave out how long it is, so it is counted while it arrives */
export async function textOf(req: Request, most = 200_000): Promise<string | null> {
  if (Number(req.headers.get('content-length') ?? 0) > most) return null; if (!req.body) return ''
  const r = req.body.getReader(), got: Uint8Array[] = []; let n = 0
  for (;;) { const x = await r.read(); if (x.done) return Buffer.concat(got).toString('utf8'); n += x.value.length; if (n > most) { await r.cancel().catch(() => {}); return null } got.push(x.value) }
}
