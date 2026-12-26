import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { cache } from 'react'
import { reviewsOf } from '@/lib/server/reviews'
import { shelf } from '@/lib/server/shelf'
import { ProductPage } from './ProductPage'
type P = { params: Promise<{ slug: string }> }
const find = cache(async ({ params }: P) => { const { slug } = await params; return (await shelf()).find(p => p.slug === slug) })
export const generateStaticParams = async () => (await shelf()).map(p => ({ slug: p.slug }))
export async function generateMetadata(x: P): Promise<Metadata> { const p = await find(x); return p ? { title: `${p.name}, ${p.what.toLowerCase()}`, description: p.about } : {} }
export default async function Page(x: P) { const p = await find(x); if (!p) notFound(); return <ProductPage key={p.slug} p={p} said={await reviewsOf(p.id)} /> }
