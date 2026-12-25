import 'server-only'
import { okEmail } from '@/lib/contact'
import { allow, visitor } from './limit'

export const DOWN = 'Something went wrong on our side. Please try again in a minute.'
export const tidy = (v: unknown) => String(v ?? '').trim().toLowerCase().slice(0, 254)
/* Many phones share one address on Indian mobile networks, so the limit per address is loose and the one per email is strict. */
export async function maySend(email: string) {
  if (!okEmail(email)) return 'Check your email address.'
  if (!await allow('send-ip', await visitor(), 30, 10) || !await allow('send', email, 6, 60)) return 'Too many codes asked for. Please wait a while and try again.'
  return ''
}
/* per email and address first, so a stranger guessing codes cannot lock the real owner out */
export async function mayTry(email: string, code: string) {
  if (!okEmail(email) || !/^\d{6}$/.test(code)) return 'The code has 6 digits.'
  if (!await allow('try', email + '|' + await visitor(), 6, 10) || !await allow('try-all', email, 30, 10)) return 'Too many tries. Please wait 10 minutes, then ask for a new code.'
  return ''
}
