import { workPhotos } from '@/lib/server/photo3d'
import { fromTimer } from '@/lib/server/timer'
/* For the hosting timer: makes the 3D models that wait. Needed where a server stops soon after its answer, see README */
export async function POST(req: Request) { return fromTimer(req) ? Response.json({ made: await workPhotos() }) : new Response('Not allowed', { status: 401 }) }
