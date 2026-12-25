import { gate } from '@/lib/server/staff'
import { Offers } from './Offers'
export default function Page() { return gate('offers', <Offers />) }
