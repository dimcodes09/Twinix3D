'use client'
import { useEffect, useRef } from 'react'
import { settings } from '@/lib/settings'
import { may, roles, type Area } from '@/lib/roles'
import { staffSignOut } from '@/app/admin/login/actions'
import { L } from './L'
import { useStaff } from './Staff'
import { Shot } from './Shot'
import { colour } from '@/lib/colours'
import { anyProduct, themeOf, vars, type Product } from '@/lib/products'

const links: [Area, string][] = [['', 'Today'], ['orders', 'Orders'], ['prints', 'Print queue'], ['requests', 'Requests'], ['photos', 'Photo to 3D'], ['products', 'Products'], ['stock', 'Stock'], ['accounts', 'Accounts'], ['offers', 'Offers'], ['customers', 'Customers'], ['reviews', 'Reviews'], ['settings', 'Settings']]
export function Admin({ at, title, action, note, children }: { at: string; title: string; note: string; action?: React.ReactNode; children: React.ReactNode }) {
  const nav = useRef<HTMLElement>(null), { role, email, todo } = useStaff(), count: Partial<Record<Area, number>> = { prints: todo.prints ?? 0, orders: (todo.confirm ?? 0) + (todo.make ?? 0) + (todo.send ?? 0) + (todo.returns ?? 0), reviews: todo.reviews ?? 0, requests: todo.requests ?? 0, stock: todo.low ?? 0, accounts: todo.gaps ?? 0, products: todo.products ?? 0 }
  useEffect(() => { const n = nav.current!, a = n.querySelector<HTMLElement>('[aria-current]'); if (a) n.scrollLeft = a.offsetLeft - n.clientWidth / 2 + a.offsetWidth / 2 }, [])
  return (
    <div className="adm">
      <nav ref={nav} aria-label="Admin"><L className="logo" href="/admin">{settings.mark}</L>{links.filter(([k]) => may(role, k)).map(([k, n]) => <L key={k} href={k ? '/admin/' + k : '/admin'} aria-current={k === at ? 'page' : undefined}>{n}{!!count[k] && <b className="num">{count[k]}</b>}</L>)}<L className="rest" href="/">See the shop</L><button type="button" onClick={() => staffSignOut()}>Sign out<small>{email}, {roles[role].name.toLowerCase()}</small></button></nav>
      <main id="main"><div className="headrow"><div><h1>{title}</h1><p className="sample">{note}</p></div>{action}</div>{children}</main>
    </div>
  )
}
export const Status = ({ s }: { s: string }) => <span className={'tag ' + ({ Confirmed: 'warn', New: 'warn', Waiting: 'warn', Low: 'bad', Hidden: 'warn', 'Waiting for approval': 'warn', 'On sale': 'ok', 'Sold out': 'bad', Printing: 'go', Packed: 'go', Shipped: 'go', Quoted: 'go', Delivered: 'ok', Accepted: 'ok', Done: 'ok', Returned: 'bad', Failed: 'bad', 'To confirm': 'warn', 'Not paid': 'bad', 'Not paid yet': 'warn', 'Look at this': 'bad', 'Email failed': 'bad', Cancelled: '', 'To check': 'warn', 'In the shop': 'ok', 'To answer': 'warn', 'Waiting for customer': 'go', 'Price ran out': 'bad', Ordered: 'ok', 'We said no': '', 'They said no': '', Return: 'warn', 'Return to answer': 'warn', 'Coming back': 'go', 'New piece to send': 'warn', 'Money to give back': 'warn', 'New piece sent': 'ok', Refunded: 'ok', 'Closed, they keep it': '', 'In line': 'warn', 'Making it': 'go', Ready: 'ok', 'Price asked': 'ok', 'Did not work': 'bad', Deleted: '' } as Record<string, string>)[s]}>{s}</span>
export function Item({ slug, colour: c, size = 0, qty = 1, sub, p: given }: { slug: string; p?: Product; colour: string; size?: number; qty?: number; sub?: string }) {
  const p = given ?? anyProduct(slug)!
  return <span className="cellp" style={vars(themeOf(p, c))}><Shot p={p} colour={c} /><span style={{ color: 'var(--text)' }}><b>{qty > 1 ? `${qty} × ` : ''}{p.name}</b><small>{sub ?? `${colour(c).name}, ${p.sizes[size].name.toLowerCase()}`}</small></span></span>
}
