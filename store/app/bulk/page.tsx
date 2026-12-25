import type { Metadata } from 'next'
import { Bulk } from './Bulk'
export const metadata: Metadata = { title: 'Bulk orders' }
export default function Page() { return <Bulk /> }
