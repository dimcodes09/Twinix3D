import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { product, products } from '@/lib/products'
import { ProductPage } from './ProductPage'
type P = { params: Promise<{ slug: string }> }
export const dynamicParams = false
export const generateStaticParams = () => products.map(p => ({ slug: p.slug }))
export async function generateMetadata({ params }: P): Promise<Metadata> { const p = product((await params).slug); return p ? { title: `${p.name}, ${p.what.toLowerCase()}`, description: p.about } : {} }
export default async function Page({ params }: P) { const p = product((await params).slug); if (!p) notFound(); return <ProductPage p={p} /> }
