import type { MetadataRoute } from 'next'
import { cats } from '@/lib/products'
import { listed } from '@/lib/server/seo'
import { shelf } from '@/lib/server/shelf'
/* made again when a product is saved */
export default async function sitemap(): Promise<MetadataRoute.Sitemap> { const l = await shelf(); return listed(l, cats(l)) }
