'use server'
import { revalidatePath, updateTag } from 'next/cache'
import { fileName, problem, type Draft } from '@/lib/draft'
import type { Ready } from '@/lib/products'
import { DOWN } from '@/lib/server/codes'
import { needToAct } from '@/lib/server/staff'

const IN_SHOP = 'This product is in the shop now, so only the owner can change it. Ask them to hide it first.'
type DB = Awaited<ReturnType<typeof needToAct>>['db']
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/, line = (s: unknown) => String(s ?? '').replace(/\s+/g, ' ').trim(), n = (v: unknown) => Number(v)
/* removes files of a product that nothing points to any more. A failure here only leaves a stray file behind. */
async function tidyFiles(db: DB, id: string, keep: string[]) {
  for (const box of ['shop', 'originals']) try {
    const { data } = await db.storage.from(box).list('p/' + id, { limit: 200 }), old = (data ?? []).map(f => `p/${id}/${f.name}`).filter(f => !keep.some(k => f === k || (f.startsWith(k) && /^(-lite\.bin|-shine\.webp|-leaves\.webp|\.webp|\.bin|\.jpg|-sq\.jpg)$/.test(f.slice(k.length)))))
    if (old.length) await db.storage.from(box).remove(old)
  } catch (e) { console.error('tidyFiles', e) }
}
export async function saveProduct(raw: Draft & { readyWas?: Ready[] }): Promise<{ error?: string; slug?: string }> {
  try {
    const { db, role } = await needToAct('products'), helper = role === 'lister'; if (!uuid.test(raw.id)) return { error: DOWN }
    const { data: known, error: e1 } = await db.from('products').select('cat').limit(1000); if (e1) throw e1
    const cat = line(raw.cat), d: Draft = {
      id: raw.id, seen: raw.seen && String(raw.seen), live: raw.live === true, name: line(raw.name), what: line(raw.what), about: String(raw.about ?? '').trim(), cat: known.find(k => k.cat.toLowerCase() === cat.toLowerCase())?.cat ?? cat,
      price: n(raw.price), was: raw.was === null ? null : n(raw.was), tag: raw.tag === 'New' || raw.tag === 'Best seller' ? raw.tag : null, hero: raw.hero === true, toOrder: raw.toOrder === true, days: n(raw.days), grams: n(raw.grams), hours: Math.round(n(raw.hours) * 10) / 10,
      colour: String(raw.colour), light: raw.light === true, plant: raw.plant === true, cost: raw.cost === null ? null : n(raw.cost), hsn: raw.hsn ? line(raw.hsn).replace(/\s/g, '') : null, gst: raw.gst == null ? null : n(raw.gst),
      sizes: raw.sizes.slice(0, 7).map(s => ({ name: line(s.name), mm: n(s.mm), add: n(s.add) })), mats: raw.mats.slice(0, 4).map(m => ({ id: m.id, add: n(m.add) })), theme: raw.theme && { kind: raw.theme.kind, bg: raw.theme.bg, ink: raw.theme.ink, word: raw.theme.word, onInk: raw.theme.onInk, name: line(raw.theme.name).slice(0, 30) },
      shot: raw.shot, model: raw.model, photos: raw.photos.slice(0, 9), share: raw.share || null, original: raw.original, originalName: raw.originalName && line(raw.originalName).slice(0, 120), ready: raw.ready && raw.ready.slice(0, 400).map(r => ({ colour: String(r.colour), size: n(r.size), mat: r.mat, qty: n(r.qty) })),
    }
    if (helper) d.live = false
    const wrong = problem(d, helper); if (wrong) return { error: wrong }
    for (const f of [d.shot, d.model, d.share, ...d.photos]) if (f && !/^\/(shots|models)\/[a-z]+$/.test(f) && fileName.exec(f)?.[1] !== d.id) return { error: DOWN } // only this product's own files
    if (d.original && !d.original.startsWith(`p/${d.id}/`)) return { error: DOWN }
    const { data: was } = d.seen ? await db.from('products').select('form').eq('id', d.id).maybeSingle() : { data: null }
    const stock_was = Array.isArray(raw.readyWas) ? raw.readyWas.slice(0, 400).map(r => ({ colour: String(r.colour), size: n(r.size), mat: String(r.mat), qty: n(r.qty) })) : null
    const p = { id: d.id, live: d.live, name: d.name, what: d.what, about: d.about, cat: d.cat, price: d.price, was: d.was, tag: d.tag, hero: d.hero, to_order: d.toOrder, days: d.days, grams: d.grams, hours: d.hours, colour: d.colour, light: d.light, plant: d.plant, sizes: d.sizes, materials: d.mats, theme: d.theme, shot: d.shot, model: d.model, form: d.model ? null : d.shot?.startsWith('/shots/') ? was?.form ?? null : null, photos: d.photos, share: d.share }
    // a helper's product goes through its own door: always hidden, waiting for an owner, and without cost or tax
    const { data: slug, error } = helper ? await db.rpc('offer_product', { p, p_original: d.original, p_original_name: d.originalName, p_stock: d.ready, p_stock_was: stock_was, p_seen: d.seen })
      : await db.rpc('save_product', { p, private_part: { cost: d.cost, hsn: d.hsn, gst_rate: d.gst, original: d.original, original_name: d.originalName, stock_was }, stock: d.ready, seen: d.seen })
    if (error?.message.includes('changed_elsewhere')) return { error: 'This product was changed in another window. Open it again to see the latest, then make your change.' }
    if (error?.message.includes('in_the_shop')) return { error: IN_SHOP }
    if (error?.message.includes('stock_moved')) return { error: 'Some of this product was sold while you were editing. Open it again to see the new stock, then make your change.' }
    if (error) throw error
    updateTag('products'); revalidatePath('/admin/products')
    await tidyFiles(db, d.id, [d.shot, d.model, d.share, ...d.photos].filter(f => f?.startsWith('/files/')).map(f => f!.slice(7)).concat(d.original ?? []))
    return { slug }
  } catch (e) { console.error('saveProduct', e); return { error: DOWN } }
}
/* seen: the version on the owner's screen. A helper may have changed the price since, and that must not slip into the shop */
export async function showProduct(id: string, live: boolean, seen: string) {
  try {
    const { db, role } = await needToAct('products'); if (role !== 'owner') return DOWN
    const all = db.from('products').update({ live: live === true }, { count: 'exact' }).eq('id', id), { error, count } = await (live ? all.eq('updated_at', String(seen)) : all)
    if (error?.code === '23514') return 'Add a 3D file or a photo before you put it in the shop.'
    if (!error && !count && live) { revalidatePath('/admin/products'); return 'This product was changed a moment ago. Look at it once more, then show it.' }
    if (error || count !== 1) throw error ?? Error('nothing changed')
    updateTag('products'); revalidatePath('/admin/products')
  } catch (e) { console.error('showProduct', e); return DOWN }
}
export async function deleteProduct(id: string) {
  try {
    const { db, role } = await needToAct('products'), helper = role === 'lister', { error, count } = helper ? { ...await db.rpc('drop_offer', { p_id: id }), count: 1 } : await db.from('products').delete({ count: 'exact' }).eq('id', id)
    if (error?.message === 'in_the_shop') return IN_SHOP
    if (error?.message === 'sold_before') return 'Somebody bought this before, so only the owner can delete it.'
    if (error?.message === 'in_an_order') return 'Somebody ordered this, and the order is not packed yet. Pack it first, or hide the product: then nobody new can buy it.'
    if (error?.message === 'in_a_quote') return 'A customer has an open bulk price for this. Wait until it is paid or over, or hide the product: then nobody new can buy it.'
    if (error || count !== 1) throw error ?? Error('nothing deleted')
    updateTag('products'); revalidatePath('/admin/products'); await tidyFiles(db, id, [])
  } catch (e) { console.error('deleteProduct', e); return DOWN }
}
