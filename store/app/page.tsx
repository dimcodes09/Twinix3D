import { Facts } from '@/components/Facts'
import { shopRules } from '@/lib/server/rules'
import { factsHtml, inState, meta, shopFacts } from '@/lib/server/seo'
import { Home } from './Home'
export async function generateMetadata() { const r = await shopRules(); return meta('/', `${r.name}: 3D printed lamps, decor and gifts in any colour`, `Lamps, planters, desk pieces and your own designs, 3D printed for you in the colour you pick.${inState(r)} Pay by UPI, card or cash on delivery.`, { whole: true }) }
export default async function Page() { return <><Facts html={factsHtml(shopFacts(await shopRules()))} /><Home /></> }
