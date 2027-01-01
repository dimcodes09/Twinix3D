'use server'
import { redirect } from 'next/navigation'
import { after } from 'next/server'
import { homeOf, type Role } from '@/lib/roles'
import { DOWN, justSent, maySend, mayTry, tidy } from '@/lib/server/codes'
import { allow } from '@/lib/server/limit'
import { office, post, writer } from '@/lib/server/supabase'

const staffId = async (email: string) => { const { data, error } = await office().from('staff').select('user_id').eq('email', email).eq('active', true).maybeSingle(); if (error) throw error; return data?.user_id as string | undefined }
const note = (actor: string, email: string, action: string) => office().from('audit_log').insert({ actor, actor_email: email, action })

/* Answers the same, and just as fast, whether or not the email has access. So it cannot be used to find out who works here. */
export async function sendStaffCode(raw: string, robot?: string) {
  try {
    const email = tidy(raw), no = await maySend(email, 'admin', robot); if (no) return no
    after(async () => { try { if (await staffId(email)) { const { error } = await post().auth.signInWithOtp({ email, options: { shouldCreateUser: false } }); if (error && !justSent(error)) console.error('sendStaffCode', error.code) } } catch (e) { console.error('sendStaffCode', e) } })
  } catch (e) { console.error('sendStaffCode', e); return DOWN }
}
export async function checkStaffCode(raw: string, code: string) {
  const wrong = 'That code is wrong or too old. Check it, or ask for a new one.'; let to = ''
  try {
    const email = tidy(raw), no = await mayTry(email, code, 'admin'); if (no) return no
    const id = await staffId(email); if (!id) return wrong
    const { data: { session }, error } = await (await writer('admin')).auth.verifyOtp({ email, token: code, type: 'email' })
    if (error && (error.status ?? 500) >= 500) throw error
    if (error || !session) { if (await allow('wrong-code', id, 10, 60)) await note(id, email, 'wrong sign-in code'); return wrong }
    // tells the database that this session came through the admin page. Without it, it is only a customer's
    const { data: role, error: e2 } = await office().rpc('open_admin', { p_session: JSON.parse(Buffer.from(session.access_token.split('.')[1], 'base64url').toString()).session_id }); if (e2 || !role) throw e2 ?? Error('no role after the code')
    const { error: e3 } = await note(id, email, 'signed in'); if (e3) throw e3
    to = homeOf(role as Role)
  } catch (e) { console.error('checkStaffCode', e); return DOWN }
  redirect(to)
}
export async function staffSignOut() { await (await writer('admin')).auth.signOut({ scope: 'local' }); redirect('/admin/login') }
