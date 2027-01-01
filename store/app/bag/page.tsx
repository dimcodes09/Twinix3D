import type { Metadata } from 'next'
import { payOn } from '@/lib/server/razorpay'
import { hidden } from '@/lib/server/seo'
import { Bag } from './Bag'
export const metadata: Metadata = { title: 'Your bag', ...hidden }
export default function Page() { return <Bag online={payOn} /> }
