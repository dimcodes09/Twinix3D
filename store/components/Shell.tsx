'use client'
import { useEffect, useRef, useState } from 'react'
import { isPreview, settings } from '@/lib/settings'
import { totals, useStore } from '@/lib/store'
import { Icon } from './Icon'
import { L } from './L'

export function Header({ over, tint }: { over?: boolean; tint?: React.CSSProperties }) {
  const { bag, wish } = useStore(), n = totals(bag, null, 'cod').count, menu = useRef<HTMLDialogElement>(null)
  return (
    <header className={'top' + (over ? ' over' : '') + (tint ? ' half' : '')} style={tint}>
      <L className="logo" href="/" aria-label={settings.name + ' home'}>{settings.mark}</L>
      <nav className="wide" aria-label="Main"><L href="/shop">Shop</L><L href="/custom">Make your own</L><L href="/bulk">Bulk orders</L></nav>
      <div className="tools">
        <L className="round wide" href="/shop#search" aria-label="Search"><Icon name="search" /></L>
        <L className="round wide" href="/account#wishlist" aria-label={`Wishlist, ${wish.length} saved`}><Icon name="heart" fill={wish.length > 0} /></L>
        <L className="round wide" href="/account" aria-label="Your account"><Icon name="user" /></L>
        <L className="bagbtn press" href="/bag" aria-label={`Bag, ${n} item${n === 1 ? '' : 's'}`}><Icon name="bag" /><b key={n}>{n}</b></L>
        <button type="button" className="round slim" aria-label="Menu" onClick={() => menu.current?.showModal()}><Icon name="menu" /></button>
      </div>
      <dialog ref={menu} className="menu" aria-label="Menu">
        <button type="button" className="round" aria-label="Close menu" onClick={() => menu.current?.close()}><Icon name="close" /></button>
        <nav onClick={() => menu.current?.close()}><L href="/shop">Shop</L><L href="/custom">Make your own</L><L href="/bulk">Bulk orders</L><L href="/account">Account</L><L href="/account#wishlist">Wishlist</L><L href="/help">Help</L></nav>
      </dialog>
    </header>
  )
}
export function Footer() {
  return (
    <footer className="foot">
      <div className="footgrid">
        <L className="logo" href="/">{settings.mark}</L>
        <nav aria-label="Shop"><L href="/shop">Shop</L><L href="/custom">Make your own</L><L href="/bulk">Bulk orders</L></nav>
        <nav aria-label="Help"><L href="/order">Track an order</L><L href="/help#delivery">Delivery</L><L href="/help#returns">Returns</L><L href="/help#contact">Contact</L></nav>
        <nav aria-label="Legal"><L href="/help#privacy">Privacy</L><L href="/help#terms">Terms</L><L href="/admin">Shop admin</L></nav>
      </div>
      {isPreview && <p>Still being built. Products, prices and rules are samples. Nothing is sold, sent or charged.</p>}
    </footer>
  )
}
/* late: stays out of the way until the first screen is scrolled past. On a phone it also steps aside while you scroll down or type, so it never covers a field or a price */
export function Chat({ late }: { late?: boolean }) {
  const w = settings.whatsapp, [away, setAway] = useState(!!late)
  useEffect(() => {
    const small = matchMedia('(max-width: 860px)'); let last = scrollY, typing = false
    const see = () => {
      const y = scrollY, end = y + innerHeight > document.documentElement.scrollHeight - 60
      if (late && y < innerHeight * .6) setAway(true)
      else if (!small.matches) setAway(false)
      else if (typing) setAway(true)
      else if (end) setAway(false)
      else if (Math.abs(y - last) < 8) return // a resting thumb
      else setAway(y > last && y > 60) // 60: an iPhone bounces at the top
      last = y
    }
    const focus = (e: FocusEvent) => { typing = e.type === 'focusin' && (e.target as Element).matches('input:not([type=radio],[type=checkbox],[type=file]), textarea, select'); if (small.matches) { if (typing) setAway(true); else see() } }
    if (late) see()
    addEventListener('scroll', see, { passive: true }); addEventListener('focusin', focus); addEventListener('focusout', focus)
    return () => { removeEventListener('scroll', see); removeEventListener('focusin', focus); removeEventListener('focusout', focus) }
  }, [late])
  const all = { className: 'chat' + (away ? ' away' : ''), 'aria-label': 'Chat on WhatsApp', tabIndex: away ? -1 : undefined, children: <Icon name="chat" /> }
  return w ? <a {...all} href={`https://wa.me/${w}`} /> : <L {...all} href="/help#contact" />
}
/* tint: theme for the header alone, on pages where only the left half is coloured */
export function Shell({ children, style, tint, over, late, className = '' }: { children: React.ReactNode; style?: React.CSSProperties; tint?: React.CSSProperties; over?: boolean; late?: boolean; className?: string }) {
  return <div className={'shell ' + className} style={style}><a className="skip" href="#main">Skip to content</a><Header over={over} tint={tint} /><main id="main">{children}</main><Footer /><Chat late={late} /></div>
}
