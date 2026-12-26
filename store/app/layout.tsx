import type { Metadata, Viewport } from 'next'
import '@fontsource/bagel-fat-one/latin-400.css'
import '@fontsource/bagel-fat-one/latin-ext-400.css'
import '@fontsource-variable/onest'
import './globals.css'
import { Live } from '@/components/Live'
import { shopRules } from '@/lib/server/rules'
import { shelf } from '@/lib/server/shelf'

export async function generateMetadata(): Promise<Metadata> { const { name } = await shopRules(); return {
  title: { default: `${name}: 3D printed things, in any colour`, template: `%s | ${name}` },
  description: 'Lamps, planters, desk buddies and your own designs, 3D printed in India in the colour you pick.',
  robots: { index: false }, // until launch
} }
export const viewport: Viewport = { width: 'device-width', initialScale: 1, viewportFit: 'cover', themeColor: '#ffffff' }
export default async function Root({ children }: { children: React.ReactNode }) {
  return <html lang="en-IN" suppressHydrationWarning><body><Live rules={await shopRules()} products={await shelf()}>{children}</Live></body></html>
}
