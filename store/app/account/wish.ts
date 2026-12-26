'use server'
import { writer } from '@/lib/server/supabase'
const slugOk = (s: unknown): s is string => typeof s === 'string' && /^[a-z0-9-]{1,40}$/.test(s)
async function me() { const db = await writer('shop'), { data: { user } } = await db.auth.getUser(); return user && { db, id: user.id } }
/* false when nobody is signed in: the browser then keeps the list by itself */
export async function saveWish(slug: string, on: boolean) {
  const m = await me(); if (!m || !slugOk(slug)) return false
  const { data: p } = await m.db.from('products').select('id').eq('slug', slug).maybeSingle(); if (!p) return true
  const { error } = on ? await m.db.from('wishlist_items').upsert({ product_id: p.id }, { ignoreDuplicates: true }) : await m.db.from('wishlist_items').delete().eq('product_id', p.id).eq('user_id', m.id)
  if (error) console.error('saveWish', error)
  return true
}
/* first visit after signing in: what this browser saved joins the account */
export async function joinWish(slugs: string[]) {
  const m = await me(); if (!m) return null
  const list = slugs.filter(slugOk).slice(0, 200)
  if (list.length) { const { data } = await m.db.from('products').select('id').in('slug', list), { error } = await m.db.from('wishlist_items').upsert((data ?? []).map(p => ({ product_id: p.id })), { ignoreDuplicates: true }); if (error) console.error('joinWish', error) }
  const { data, error } = await m.db.from('wishlist_items').select('products(slug)').eq('user_id', m.id).order('created_at', { ascending: false }).returns<{ products: { slug: string } | null }[]>(); if (error) throw error
  return data.flatMap(w => w.products?.slug ?? [])
}
