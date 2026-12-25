import { gate } from '@/lib/server/staff'
import { Requests } from './Requests'
export default function Page() { return gate('requests', <Requests />) }
