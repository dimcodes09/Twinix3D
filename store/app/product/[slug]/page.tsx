import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { cache } from 'react'
import { Facts } from '@/components/Facts'
import { reviewsOf } from '@/lib/server/reviews'
import { shopRules } from '@/lib/server/rules'
import { factsHtml, meta, picture, productFacts } from '@/lib/server/seo'
import { shelf } from '@/lib/server/shelf'
import { payOn } from '@/lib/server/razorpay'
import { ProductPage } from './ProductPage'
/* up to about 155 letters, cut between words */
const short = (s: string) => { const t = s.replace(/\s+/g, ' ').trim(); return t.length <= 158 ? t : t.slice(0, 155).replace(/[\s,.;:]+\S*$/, '') + '…' }
type P = { params: Promise<{ slug: string }> }
const find = cache(async ({ params }: P) => { const { slug } = await params; return (await shelf()).find(p => p.slug === slug) })
export const generateStaticParams = async () => (await shelf()).map(p => ({ slug: p.slug }))
export async function generateMetadata(x: P): Promise<Metadata> { const p = await find(x); return p ? meta(`/product/${p.slug}`, `${p.what} (${p.name}), 3D printed`, short(p.about || p.what), { image: picture(p) }) : {} }
export default async function Page(x: P) { const p = await find(x); if (!p) notFound(); const said = await reviewsOf(p.id); return <><Facts html={factsHtml(productFacts(p, said, await shopRules()))} /><ProductPage key={p.slug} p={p} said={said} online={payOn} /></> }
