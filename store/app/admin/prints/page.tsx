import { gate } from '@/lib/server/staff'
import { Prints } from './Prints'
export default function Page() { return gate('prints', <Prints />) }
