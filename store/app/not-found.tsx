import { L } from '@/components/L'
import { Shell } from '@/components/Shell'
export default function NotFound() { return <Shell><div className="page"><div className="empty"><h1>This page failed to print.</h1><p>The link may be old, or the product is gone.</p><L className="btn press" href="/shop">Go to the shop</L></div></div></Shell> }
