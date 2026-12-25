import type { Metadata } from 'next'
import { Track } from './Track'
export const metadata: Metadata = { title: 'Your order' }
export default function Page() { return <Track /> }
