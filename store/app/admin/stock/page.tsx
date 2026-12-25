import { gate } from '@/lib/server/staff'
import { Stock } from './Stock'
export default function Page() { return gate('stock', <Stock />) }
