import { shopRules } from '@/lib/server/rules'
import { inState, meta } from '@/lib/server/seo'
import { Custom } from './Custom'
export async function generateMetadata() { const r = await shopRules(); return meta('/custom', 'Custom 3D printing from a photo, sketch or STL file', `Send a photo or a 3D file, choose the material and colour, and get a price before you pay anything. PLA, PETG and resin, one piece or many.${inState(r)}`) }
export default function Page() { return <Custom /> }
