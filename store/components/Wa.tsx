'use client'
/* Ordering by WhatsApp while paying online is not switched on. The chat opens with the order written in it, and the customer presses Send. */
import { colour } from '@/lib/colours'
import { material } from '@/lib/materials'
import { product } from '@/lib/products'
import { inr, settings } from '@/lib/settings'
import { priceOf, type Line } from '@/lib/store'
import { Icon } from './Icon'

export const chatWith = (text: string) => `https://wa.me/${settings.whatsapp}?text=${encodeURIComponent(text)}`
/* what they want, line by line. total: with delivery and coupon, like the page shows it */
export function wish(lines: Line[], total: number, more: string[] = []) {
  const said = lines.map(l => { const p = product(l.slug)!, s = p.sizes[l.size]; return `${l.qty} × ${p.name} (${p.what.toLowerCase()}), ${colour(l.colour).name}, ${s.name.toLowerCase()}, ${s.mm / 10} cm, ${material(l.mat).name}: ${inr(priceOf(p, l) * l.qty)}` })
  return [`Hi ${settings.name}, I would like to order:`, ...said, ...more, `Total with delivery: ${inr(total)}`, 'How can I pay?'].join('\n')
}
export const Wa = ({ text, line, say = 'Order on WhatsApp' }: { text: string; line?: boolean; say?: string }) => settings.whatsapp ? <a className={'btn full press' + (line ? ' line' : '')} target="_blank" rel="noreferrer" href={chatWith(text)}><Icon name="chat" />{say}</a> : null
