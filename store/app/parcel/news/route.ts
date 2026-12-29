import { after } from 'next/server'
import { textOf } from '@/lib/server/body'
import { checkParcels, hookKnown } from '@/lib/server/parcels'
const say = (status: number, text: string) => new Response(text, { status, headers: { 'Cache-Control': 'no-store' } })
/* Shiprocket calls this when a parcel moves. It waits only 5 seconds and does not sign what it sends, so we take nothing but the number from it, and then ask Shiprocket itself.
   It refuses addresses with its own name in them, which is why this one is called something else. */
export async function POST(req: Request) {
  if (!hookKnown(req.headers.get('x-api-key') ?? '')) return say(401, 'Wrong token')
  const raw = await textOf(req); if (raw === null) return say(413, 'Too big')
  let b; try { b = JSON.parse(raw) } catch { b = null }
  const awb = String(b?.awb ?? ''); if (/^[\w-]{4,40}$/.test(awb)) after(() => checkParcels(1, awb).then(() => {}, e => console.error('parcel news', String(e))))
  return say(200, 'Thank you')
}
