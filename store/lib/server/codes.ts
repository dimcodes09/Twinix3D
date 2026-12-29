import 'server-only'
import { okEmail } from '@/lib/contact'
import { allow, visitor } from './limit'
import { person, ROBOT } from './robot'

export const DOWN = 'Something went wrong on our side. Please try again in a minute.'
export const tidy = (v: unknown) => String(v ?? '').trim().toLowerCase().slice(0, 254)
/* Many phones share one address on Indian mobile networks, so the limit per address is loose. The strict one is per email and address together: a stranger who asks for codes for somebody's email must not lock that person out. */
export async function maySend(email: string, door: 'shop' | 'admin', robot: unknown) {
  if (!okEmail(email)) return 'Check your email address.'
  const here = await visitor(), slow = 'Too many codes asked for. If you have one in your inbox, use that. Otherwise wait a while and try again.'
  if (!await allow('send-ip', here, 60, 60)) return slow
  if (!await person(robot, 'code')) return ROBOT
  return await allow('send-' + door, email + '|' + here, 6, 60) && await allow('send-all-' + door, email, 20, 60) ? '' : slow
}
/* The code has 8 digits because guesses can also be sent straight to the login service, past these limits. 100 million codes are too many for that. */
export async function mayTry(email: string, code: string, door: 'shop' | 'admin') {
  if (!okEmail(email) || !/^\d{8}$/.test(code)) return 'The code has 8 digits.'
  const here = await visitor(); return await allow('try-ip', here, 60, 10) && await allow('try-' + door, email + '|' + here, 6, 10) && await allow('try-all-' + door, email, 120, 10) ? '' : 'Too many tries. Please wait 10 minutes, then ask for a new code.'
}
/* The login service sends one code a minute per person. Asked again sooner, the first one is still good, so that is no mistake and says nothing. Any other limit is about the whole shop. */
export const justSent = (e: { code?: string; message?: string }) => e.code === 'over_email_send_rate_limit' && /after \d+ sec/i.test(e.message ?? '')
