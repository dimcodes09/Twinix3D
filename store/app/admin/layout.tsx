import type { Metadata } from 'next'
import './admin.css'
export const metadata: Metadata = { title: { default: 'Shop admin', template: '%s | Admin' } }
export default function Layout({ children }: { children: React.ReactNode }) { return children }
