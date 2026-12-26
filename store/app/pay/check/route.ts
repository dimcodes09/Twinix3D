import { timingSafeEqual } from 'node:crypto'
import { hash, sweep } from '@/lib/server/orders'
/* For the hosting timer, once an hour: looks for payments we were not told about. */
export async function POST(req: Request) {
  const key = process.env.CRON_SECRET; if (!key || !timingSafeEqual(Buffer.from(hash(req.headers.get('authorization') ?? '')), Buffer.from(hash('Bearer ' + key)))) return new Response('Not allowed', { status: 401 })
  return Response.json(await sweep(50))
}
