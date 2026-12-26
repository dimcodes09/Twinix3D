import { sendMail } from '@/lib/server/mail'
import { fromTimer } from '@/lib/server/timer'
/* For the hosting timer, every 5 minutes: sends order emails that could not go out at once. */
export async function POST(req: Request) { return fromTimer(req) ? Response.json(await sendMail(50)) : new Response('Not allowed', { status: 401 }) }
