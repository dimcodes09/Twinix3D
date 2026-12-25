import { gate } from '@/lib/server/staff'
import { Orders } from './Orders'
export default function Page() { return gate('orders', <Orders />) }
