'use server'
import { filled, okPhone, okPin, states, tidyPhone } from '@/lib/contact'
import { DOWN, justSent, maySend, mayTry, tidy } from '@/lib/server/codes'
import { post, writer } from '@/lib/server/supabase'

export async function sendCode(raw: string, robot?: string) {
  try {
    const email = tidy(raw), no = await maySend(email, 'shop', robot); if (no) return no
    const { error } = await post().auth.signInWithOtp({ email })
    if (error && justSent(error)) return // the same answer as always, or this door would tell who has just asked at the other one
    if (error?.code === 'over_email_send_rate_limit') return 'We cannot send more codes right now. Please try again in an hour. You can order without an account.'
    if (error?.code === 'email_address_invalid') return 'Check your email address.'
    if (error) throw error
  } catch (e) { console.error('sendCode', e); return DOWN }
}
export async function checkCode(raw: string, code: string) {
  try {
    const email = tidy(raw), no = await mayTry(email, code, 'shop'); if (no) return no
    const { error } = await (await writer('shop')).auth.verifyOtp({ email, token: code, type: 'email' })
    if (error && (error.status ?? 500) >= 500) throw error
    if (error) return 'That code is wrong or too old. Check it, or ask for a new one.'
  } catch (e) { console.error('checkCode', e); return DOWN }
}
export async function saveDetails(d: { name: string; phone: string; line: string; city: string; state: string; pin: string }) {
  try {
    const t = (v: unknown, n: number) => String(v ?? '').trim().slice(0, n), name = t(d.name, 80), phone = t(d.phone, 20), line = t(d.line, 200), city = t(d.city, 60), state = t(d.state, 60), pin = t(d.pin, 6)
    if (phone && !okPhone(phone)) return 'Add a 10-digit mobile number.'
    if (line || city || pin || state) { // an address is all or nothing
      if (line.length < 5) return 'Add your house number and street.'
      if (!filled(city)) return 'Add your city.'
      if (!okPin(pin)) return 'A pincode has 6 digits, like 411001.'
      if (!states.includes(state)) return 'Choose your state.'
    }
    const db = await writer('shop'), { data: { user } } = await db.auth.getUser(); if (!user) return 'You were signed out. Please sign in again.'
    const { error } = await db.rpc('save_details', { p_name: name, p_phone: phone && tidyPhone(phone), p_line: line, p_city: city, p_state: state, p_pin: pin })
    if (error) throw error
  } catch (e) { console.error('saveDetails', e); return DOWN }
}
export async function signOut() { await (await writer('shop')).auth.signOut({ scope: 'local' }) }
