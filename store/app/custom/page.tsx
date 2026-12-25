import type { Metadata } from 'next'
import { Custom } from './Custom'
export const metadata: Metadata = { title: 'Make your own' }
export default function Page() { return <Custom /> }
