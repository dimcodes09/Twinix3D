import { gate } from '@/lib/server/staff'
import { Customers } from './Customers'
export default function Page() { return gate('customers', <Customers />) }
