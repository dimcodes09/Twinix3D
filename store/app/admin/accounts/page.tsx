import { gate } from '@/lib/server/staff'
import { Accounts } from './Accounts'
export default function Page() { return gate('accounts', <Accounts />) }
