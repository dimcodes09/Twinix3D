import type { Metadata } from 'next'
import { hidden } from '@/lib/server/seo'
import { Track } from './Track'
export const metadata: Metadata = { title: 'Your order', ...hidden }
export default function Page() { return <Track /> }
