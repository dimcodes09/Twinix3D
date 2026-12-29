'use client'
import { useEffect, useState, ViewTransition } from 'react'
import { colour } from '@/lib/colours'
import { anyReady, soldOut, themeOf, vars, type Product } from '@/lib/products'
import type { Theme } from '@/lib/theme'
import { inr } from '@/lib/settings'
import { toggleWish, useStore } from '@/lib/store'
import { Icon } from './Icon'
import { L } from './L'
import { Shot } from './Shot'

/* shop tile: tap a dot and the product and its tile change colour. Opened, its picture travels to the product page (globals.css, view transitions) */
/* late: for tiles under a product. They get their name for the journey after the page has arrived, or the tiles of the old page would fly along */
export function Tile({ p, theme, eager, late }: { p: Product; theme: Theme; eager?: boolean; late?: boolean }) {
  const [named, setNamed] = useState(!late); useEffect(() => setNamed(true), [])
  const [c, setC] = useState(p.colour), { wish } = useStore(), t = c === p.colour ? theme : themeOf(p, c), saved = wish.includes(p.slug)
  const dots = [p.colour, ...['mango', 'rani', 'neel', 'neem', 'doodh', 'koyla'].filter(x => x !== p.colour)].slice(0, 5)
  return (
    <article className="tile" style={vars(t)}>
      <L className="cover" href={`/product/${p.slug}${c === p.colour ? '' : '#' + c}`}><b>{p.name}</b><span>{p.what}</span></L>
      <ViewTransition name={named ? 'shot-' + p.slug : 'auto'} share="morph" default="none"><Shot p={p} colour={c} eager={eager} /></ViewTransition>
      <button type="button" className="save press" aria-pressed={saved} aria-label={`Save ${p.name}`} onClick={() => toggleWish(p.slug)}><Icon name="heart" fill={saved} /></button>
      <div className="tilefoot">
        <p><strong>{inr(p.price)}</strong>{p.was && <s>{inr(p.was)}</s>}<small>{soldOut(p) ? 'Sold out' : anyReady(p) ? 'Ready to ship' : `Printed in ${p.days} day${p.days === 1 ? '' : 's'}`}</small></p>
        {p.shot && p.toOrder && <div className="dots" role="group" aria-label="Colours">{dots.map(d => <button key={d} type="button" style={{ '--c': colour(d).hex } as React.CSSProperties} aria-label={colour(d).name} aria-pressed={d === c} onClick={() => setC(d)} />)}</div>}
      </div>
    </article>
  )
}
