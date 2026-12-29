import type { MetadataRoute } from 'next'
import { site } from '@/lib/server/seo'
import { isPreview } from '@/lib/settings'
/* Before launch every page says "do not list me" itself. Google has to be allowed to open a page to read that, so nothing is closed here for it. */
export default function robots(): MetadataRoute.Robots { return { rules: { userAgent: '*', allow: '/', disallow: ['/admin', '/pay/', '/mail/', '/parcel/'] }, ...(!isPreview && { sitemap: site + '/sitemap.xml' }) } }
