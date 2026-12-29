import { Facts } from '@/components/Facts'
import { shopRules } from '@/lib/server/rules'
import { crumbs, factsHtml, inState, meta } from '@/lib/server/seo'
import { Shop } from './Shop'
export async function generateMetadata() { const r = await shopRules(); return meta('/shop', '3D printed lamps, planters, desk pieces and gifts', `Everything we print, in 28 filament colours. Pick a piece, pick your colour, and see when it leaves.${inState(r)}`) }
export default function Page() { return <><Facts html={factsHtml([crumbs([['Shop', '/shop']])])} /><Shop /></> }
