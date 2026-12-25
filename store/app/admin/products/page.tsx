import { gate } from '@/lib/server/staff'
import { Products } from './Products'
export default function Page() { return gate('products', <Products />) }
