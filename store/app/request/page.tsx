import type { Metadata } from 'next'
import { payOn, practice } from '@/lib/server/razorpay'
import { Request } from './Request'
export const metadata: Metadata = { title: 'Your request' }
export default function Page() { return <Request online={payOn} practice={practice} /> }
