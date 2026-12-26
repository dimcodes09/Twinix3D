import { sweep } from '@/lib/server/orders'
import { fromTimer } from '@/lib/server/timer'
/* For the hosting timer, once an hour: looks for payments we were not told about. */
export async function POST(req: Request) { return fromTimer(req) ? Response.json(await sweep(50)) : new Response('Not allowed', { status: 401 }) }
