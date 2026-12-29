import type { Metadata } from 'next'
import { payOn, practice } from '@/lib/server/razorpay'
import { hidden } from '@/lib/server/seo'
import { Request } from './Request'
export const metadata: Metadata = { title: 'Your request', ...hidden }
export default function Page() { return <Request online={payOn} practice={practice} /> }
