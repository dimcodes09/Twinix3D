import type { Metadata } from 'next'
import { Invoice } from './Invoice'
export const metadata: Metadata = { title: 'Invoice' }
export default function Page() { return <Invoice /> }
