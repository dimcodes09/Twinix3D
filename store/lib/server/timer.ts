import 'server-only'
import { timingSafeEqual } from 'node:crypto'
import { hash } from './orders'
/* only the hosting timer knows CRON_SECRET */
export const fromTimer = (req: Request) => { const key = process.env.CRON_SECRET; return !!key && timingSafeEqual(Buffer.from(hash(req.headers.get('authorization') ?? '')), Buffer.from(hash('Bearer ' + key))) }
