'use server'
import { updateTag } from 'next/cache'
import { revalidatePath } from 'next/cache'
import { okEmail, okGstin, plain, stateCode, states } from '@/lib/contact'
import { roles, type Role } from '@/lib/roles'
import { DOWN, tidy } from '@/lib/server/codes'
import { needToAct } from '@/lib/server/staff'
import { office } from '@/lib/server/supabase'
import type { Rules } from '@/lib/settings'

const lastOwner = 'The shop always needs one owner who is switched on.'
export async function saveRules(r: Omit<Rules, keyof Business>) {
  try {
    const { db } = await needToAct('settings'), whole = (n: unknown, max: number) => Number.isInteger(n) && (n as number) >= 0 && (n as number) <= max
    const name = String(r.name ?? '').trim(), whatsapp = String(r.whatsapp ?? '').replace(/[\s+-]/g, '')
    if (name.length < 2 || name.length > 40) return 'The shop name needs 2 to 40 letters.'
    if (whatsapp && !/^[1-9]\d{9,14}$/.test(whatsapp)) return 'Write the WhatsApp number with country code, like 919876543210.'
    if (!whole(r.freeShippingFrom, 100000) || !whole(r.shipping, 5000) || !whole(r.codLimit, 50000)) return 'Amounts must be whole rupees.'
    if (!whole(r.prepaidOff, 50)) return 'The online discount can be 0 to 50%.'
    const { error, count } = await db.from('shop_settings').update({ name, whatsapp, free_shipping_from: r.freeShippingFrom, shipping: r.shipping, cod_limit: r.codLimit, prepaid_off: r.prepaidOff }, { count: 'exact' }).eq('id', true)
    if (error || count !== 1) throw error ?? Error('nothing saved')
    updateTag('rules')
  } catch (e) { console.error('saveRules', e); return DOWN }
}
export type Business = Pick<Rules, 'legalName' | 'address' | 'state' | 'email' | 'complaints' | 'gstin' | 'hsn' | 'gstRate'>
export async function saveBusiness(b: Business) {
  try {
    const { db } = await needToAct('settings'), t = (v: unknown) => String(v ?? '').replace(/[^\S\n]+/g, ' ').replace(/ ?\n\s*/g, '\n').trim()
    const legal_name = t(b.legalName).replace(/\n/g, ' '), address = t(b.address), state = String(b.state), email = tidy(b.email), complaints = plain(t(b.complaints)).replace(/\n/g, ' '), gstin = t(b.gstin).toUpperCase().replace(/\s/g, ''), hsn = t(b.hsn).replace(/\s/g, ''), gst_rate = b.gstRate
    if (legal_name.length > 100 || address.length > 240) return 'The name can have 100 letters and the address 240.'
    if (complaints.length > 100) return 'The name and role for complaints can have 100 letters.'
    if (state && !states.includes(state)) return 'Choose your state.'
    if (email && !okEmail(email)) return 'Check the email address.'
    if (gstin && !okGstin(gstin)) return 'Check the GSTIN. Letter for letter, it does not add up.'
    if (gstin && !(legal_name && address && state)) return 'With a GSTIN, invoices need the business name, address and state too.'
    if (gstin && stateCode[state] !== gstin.slice(0, 2)) return `This GSTIN is not from ${state}. Its first two digits are the state it belongs to.`
    if (!/^\d{4}(\d\d){0,2}$/.test(hsn)) return 'An HSN code has 4, 6 or 8 digits.'
    if (!Number.isInteger(gst_rate) || gst_rate < 0 || gst_rate > 40) return 'The GST rate can be 0 to 40%.'
    const { error, count } = await db.from('shop_settings').update({ legal_name, address, state, email, complaints, gstin, hsn, gst_rate }, { count: 'exact' }).eq('id', true)
    if (error || count !== 1) throw error ?? Error('nothing saved')
    updateTag('rules')
  } catch (e) { console.error('saveBusiness', e); return DOWN }
}
export async function addPerson(raw: string, role: Role) {
  try {
    const { db } = await needToAct('settings'), email = tidy(raw)
    if (!okEmail(email)) return 'Check the email address.'
    if (!(role in roles)) return 'Choose what they can do.'
    const all = office(); let { data: id } = await all.rpc('user_id_of', { p_email: email })
    if (!id) { const { data, error } = await all.auth.admin.createUser({ email, email_confirm: true }); if (error) throw error; id = data.user.id }
    const { error } = await db.from('staff').insert({ user_id: id, email, role }) // as the owner, so the database checks it too
    if (error?.code === '23505') return 'This person is already on the list.'
    if (error) throw error
    revalidatePath('/admin/settings')
  } catch (e) { console.error('addPerson', e); return DOWN }
}
export async function changePerson(id: string, to: { role?: Role; active?: boolean }) {
  try {
    const { db } = await needToAct('settings'), set: { role?: Role; active?: boolean } = {}
    if (to.role && to.role in roles) set.role = to.role
    if (typeof to.active === 'boolean') set.active = to.active
    const { error, count } = await db.from('staff').update(set, { count: 'exact' }).eq('user_id', id)
    if (error?.message.includes('last_owner')) return lastOwner
    if (error || count !== 1) throw error ?? Error('nobody changed')
    revalidatePath('/admin/settings')
  } catch (e) { console.error('changePerson', e); return DOWN }
}
/* For a lost phone. Ends their sign-in at once and lets them set up a new authenticator next time. */
export async function resetAuthenticator(id: string) {
  try {
    const me = await needToAct('settings'); if (id === me.id) return 'Another owner has to reset yours.'
    const { data: person } = await me.db.from('staff').select('email').eq('user_id', id).maybeSingle(); if (!person) return DOWN
    const all = office(), { data, error } = await all.auth.admin.mfa.listFactors({ userId: id }); if (error) throw error
    for (const f of data.factors) { const { error } = await all.auth.admin.mfa.deleteFactor({ userId: id, id: f.id }); if (error) throw error }
    const { error: e2 } = await all.from('audit_log').insert({ actor: me.id, actor_email: me.email, action: 'authenticator reset', target: person.email }); if (e2) throw e2
    revalidatePath('/admin/settings')
  } catch (e) { console.error('resetAuthenticator', e); return DOWN }
}
