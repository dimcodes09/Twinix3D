'use server'
import { redirect } from 'next/navigation'
import { after } from 'next/server'
import { homeOf, type Role } from '@/lib/roles'
import { DOWN, justSent, maySend, mayTry, tidy } from '@/lib/server/codes'
import { allow } from '@/lib/server/limit'
import { office, post, writer } from '@/lib/server/supabase'

const isStaff = async (by: 'email' | 'user_id', v: string) => { const { data, error } = await office().from('staff').select('user_id').eq(by, v).eq('active', true).maybeSingle(); if (error) throw error; return !!data }
const note = (actor: string, email: string, action: string) => office().from('audit_log').insert({ actor, actor_email: email, action })

/* Answers the same, and just as fast, whether or not the email has access. So it cannot be used to find out who works here. */
export async function sendStaffCode(raw: string, robot?: string) {
  try {
    const email = tidy(raw), no = await maySend(email, 'admin', robot); if (no) return no
    after(async () => { try { if (await isStaff('email', email)) { const { error } = await post().auth.signInWithOtp({ email, options: { shouldCreateUser: false } }); if (error && !justSent(error)) console.error('sendStaffCode', error.code) } } catch (e) { console.error('sendStaffCode', e) } })
  } catch (e) { console.error('sendStaffCode', e); return DOWN }
}
export async function checkStaffCode(raw: string, code: string) {
  const wrong = 'That code is wrong or too old. Check it, or ask for a new one.'
  try {
    const email = tidy(raw), no = await mayTry(email, code, 'admin'); if (no) return no
    if (!await isStaff('email', email)) return wrong
    const { error } = await (await writer('admin')).auth.verifyOtp({ email, token: code, type: 'email' })
    if (error && (error.status ?? 500) >= 500) throw error
    if (error) return wrong
  } catch (e) { console.error('checkStaffCode', e); return DOWN }
}
/* First visit: makes the QR code for the authenticator app. Refuses once an authenticator is set up. */
export async function startAuthenticator(): Promise<{ err: string } | { qr: string; secret: string; uri: string }> {
  try {
    const db = await writer('admin'), { data: { user } } = await db.auth.getUser()
    if (!user || !await isStaff('user_id', user.id)) return { err: 'You were signed out. Please start again.' }
    if (user.factors?.some(f => f.status === 'verified')) return { err: 'Your authenticator is already set up. Reload this page.' }
    for (const f of user.factors ?? []) await db.auth.mfa.unenroll({ factorId: f.id })
    const { data, error } = await db.auth.mfa.enroll({ factorType: 'totp', issuer: 'Twinix 3D admin', friendlyName: 'Authenticator' }); if (error) throw error
    return { qr: data.totp.qr_code, secret: data.totp.secret, uri: data.totp.uri }
  } catch (e) { console.error('startAuthenticator', e); return { err: DOWN } }
}
export async function checkAuthenticator(code: string) {
  let to = ''
  try {
    if (!/^\d{6}$/.test(code)) return 'The code has 6 digits.'
    const db = await writer('admin'), { data: { user } } = await db.auth.getUser()
    if (!user || !await isStaff('user_id', user.id)) return 'You were signed out. Reload the page and start again.'
    if (!await allow('second', user.id, 6, 15)) { await note(user.id, user.email!, 'sign-in blocked, too many wrong codes'); return 'Too many tries. Please wait 15 minutes.' }
    const had = user.factors?.find(f => f.status === 'verified'), f = had ?? user.factors?.[0]; if (!f) return 'Reload the page and scan the code again.'
    const { error } = await db.auth.mfa.challengeAndVerify({ factorId: f.id, code })
    if (error && (error.status ?? 500) >= 500) throw error
    if (error) { await note(user.id, user.email!, 'wrong authenticator code'); return 'That code is not right. Codes change every 30 seconds, so use the one showing now.' }
    const { data: role } = await db.rpc('my_role'); if (!role) throw Error('no role after the second step')
    const { error: e2 } = await note(user.id, user.email!, had ? 'signed in' : 'signed in, authenticator set up'); if (e2) throw e2
    to = homeOf(role as Role)
  } catch (e) { console.error('checkAuthenticator', e); return DOWN }
  redirect(to)
}
export async function staffSignOut() { await (await writer('admin')).auth.signOut({ scope: 'local' }); redirect('/admin/login') }
