import { gate } from '@/lib/server/staff'
import { NewProduct } from './NewProduct'
export default function Page() { return gate('products', <NewProduct />) }
