import { shopRules } from '@/lib/server/rules'
import { inState, meta } from '@/lib/server/seo'
import { Bulk } from './Bulk'
export async function generateMetadata() { const r = await shopRules(); return meta('/bulk', 'Bulk 3D printing and corporate gifts', `Return gifts, trophies, parts and branded pieces, 3D printed from 20 pieces with a lower price for more. Ask for a price free of charge.${inState(r)}`) }
export default function Page() { return <Bulk /> }
