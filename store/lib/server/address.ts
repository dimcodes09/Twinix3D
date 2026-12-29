import 'server-only'
import { headers } from 'next/headers'
/* The visitor's internet address. Cloudflare writes it itself, but only when the site runs there: anywhere else a visitor could send that line too. Then it is the last address in the list, the one our own front door saw. */
export const onCloudflare = globalThis.navigator?.userAgent === 'Cloudflare-Workers'
export async function address() { const h = await headers(); return (onCloudflare ? h.get('cf-connecting-ip') : h.get('x-forwarded-for')?.split(',').at(-1))?.trim() ?? '' }
/* one home has billions of long (IPv6) addresses, so only the first half counts */
const home = (ip: string) => { if (!ip.includes(':') || ip.includes('.')) return ip; const [a, b] = ip.toLowerCase().split('::'), x = a ? a.split(':') : [], y = b ? b.split(':') : []; return [...x, ...Array(b === undefined ? 0 : Math.max(0, 8 - x.length - y.length)).fill('0'), ...y].slice(0, 4).map(g => g.replace(/^0+(?=.)/, '')).join(':') }
export const visitor = async () => home(await address()) || 'unknown'
