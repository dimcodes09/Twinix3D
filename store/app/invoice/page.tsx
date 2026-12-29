import type { Metadata } from 'next'
import { hidden } from '@/lib/server/seo'
import { Invoice } from './Invoice'
export const metadata: Metadata = { title: 'Invoice', ...hidden }
export default function Page() { return <Invoice /> }
