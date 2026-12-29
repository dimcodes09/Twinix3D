import type { Metadata, Viewport } from 'next'
import './globals.css'
import { Live } from '@/components/Live'
import { fonts } from '@/lib/fonts'
import { shopRules } from '@/lib/server/rules'
import { site } from '@/lib/server/seo'
import { shelf } from '@/lib/server/shelf'
import { isPreview } from '@/lib/settings'

export async function generateMetadata(): Promise<Metadata> { const { name } = await shopRules(); return {
  metadataBase: new URL(site), applicationName: name, formatDetection: { telephone: false, address: false, email: false },
  title: { default: `${name}: 3D printed things, in any colour`, template: `%s | ${name}` },
  description: 'Lamps, planters, desk buddies and your own designs, 3D printed in India in the colour you pick.',
  robots: isPreview ? { index: false } : { index: true, follow: true, 'max-image-preview': 'large' },
  ...(process.env.GOOGLE_SITE_VERIFICATION && { verification: { google: process.env.GOOGLE_SITE_VERIFICATION } }), // from Google Search Console
} }
export const viewport: Viewport = { width: 'device-width', initialScale: 1, viewportFit: 'cover', themeColor: '#ffffff' }
export default async function Root({ children }: { children: React.ReactNode }) {
  return <html lang="en-IN" className={fonts} suppressHydrationWarning><body><Live rules={await shopRules()} products={await shelf()}>{children}</Live></body></html>
}
