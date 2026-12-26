import { sweep } from '@/lib/server/orders'
import { tidyUploads } from '@/lib/server/requests'
import { fromTimer } from '@/lib/server/timer'
/* For the hosting timer, once an hour: looks for payments we were not told about, and deletes uploaded files whose time is up. */
export async function POST(req: Request) { return fromTimer(req) ? Response.json({ ...await sweep(50), files: await tidyUploads(200).catch(e => { console.error('tidyUploads', e); return -1 }) }) : new Response('Not allowed', { status: 401 }) }
