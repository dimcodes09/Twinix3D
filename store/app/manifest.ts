import type { MetadataRoute } from 'next'
import { shopRules } from '@/lib/server/rules'
/* name and icon for people who put the shop on their home screen. It opens in the browser, where every way to pay works */
export default async function manifest(): Promise<MetadataRoute.Manifest> {
  const { name } = await shopRules(), icon = (size: number, purpose: 'any' | 'maskable') => ({ src: `/icons/${size}${purpose === 'any' ? '' : '-full'}.png`, sizes: `${size}x${size}`, type: 'image/png', purpose })
  return { name, short_name: name, description: '3D printed things, in the colour you pick.', start_url: '/', display: 'browser', background_color: '#ffd63d', theme_color: '#ffd63d', icons: [icon(192, 'any'), icon(512, 'any'), icon(512, 'maskable')] }
}
