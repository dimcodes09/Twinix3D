import { Shot } from './Shot'
import { lookOf } from '@/lib/orders'
import { themeOf, vars } from '@/lib/products'
/* A sold piece in a table: also when it has left the shop since, or never was a product. */
export function Piece({ slug, name, what, colour, sub }: { slug: string; name: string; what: string; colour: string; sub?: string }) {
  const p = slug ? lookOf({ slug, name, what, colour }) : null
  if (!p) return <b>{name}</b>
  return <span className="cellp" style={vars(themeOf(p, colour))}><Shot p={p} colour={colour} /><span style={{ color: 'var(--text)' }}><b>{name}</b><small>{sub ?? (what || p.what)}</small></span></span>
}
