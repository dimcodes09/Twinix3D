import { gate } from '@/lib/server/staff'
import { Today } from './Today'
export default function Page() { return gate('', <Today />) }
