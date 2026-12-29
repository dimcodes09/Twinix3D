import { notFound } from 'next/navigation'
import { cache } from 'react'
import { Facts } from '@/components/Facts'
import { catPath, cats, catSlug, fromPrice } from '@/lib/products'
import { shopRules } from '@/lib/server/rules'
import { crumbs, factsHtml, inState, meta, picture } from '@/lib/server/seo'
import { shelf } from '@/lib/server/shelf'
import { Shop } from '../Shop'

/* One page per category, so a search for lamps can open the lamps. The list and its filters are the same as on /shop. */
type P = { params: Promise<{ cat: string }> }
const find = cache(async ({ params }: P) => { let s = (await params).cat; try { s = decodeURIComponent(s) } catch { /* not a word */ } const all = await shelf(), cat = cats(all).find(c => catSlug(c) === s); return cat ? { cat, list: all.filter(p => p.cat === cat) } : null })
export const generateStaticParams = async () => cats(await shelf()).map(c => ({ cat: catSlug(c) }))
export async function generateMetadata(x: P) { const f = await find(x); if (!f) return {}; const r = await shopRules(); return meta(catPath(f.cat), `${f.cat}: 3D printed, in the colour you pick`, `${f.list.slice(0, 4).map(p => p.what).join(', ')}. ${fromPrice(f.list)}, 3D printed in your colour.${inState(r)}`, { image: picture(f.list[0]) }) }
export default async function Page(x: P) { const f = await find(x); if (!f) notFound(); return <><Facts html={factsHtml([crumbs([['Shop', '/shop'], [f.cat, catPath(f.cat)]])])} /><Shop at={f.cat} /></> }
