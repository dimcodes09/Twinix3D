import { sweep } from '@/lib/server/orders'
import { checkParcels } from '@/lib/server/parcels'
import { sweepRefunds } from '@/lib/server/refunds'
import { tidyPhotos } from '@/lib/server/photo3d'
import { tidyUploads } from '@/lib/server/requests'
import { fromTimer } from '@/lib/server/timer'
const oh = (what: string) => (e: unknown) => { console.error(what, e); return -1 }
/* For the hosting timer, once an hour: looks for payments we were not told about, refunds and parcels that are still on their way, and deletes uploaded files whose time is up. */
export async function POST(req: Request) { return fromTimer(req) ? Response.json({ ...await sweep(50), refunds: await sweepRefunds(50).catch(oh('refunds')), parcels: await checkParcels(60).catch(oh('parcels')), files: await tidyUploads(200).catch(oh('tidyUploads')), photos: await tidyPhotos(100).catch(oh('tidyPhotos')) }) : new Response('Not allowed', { status: 401 }) }
