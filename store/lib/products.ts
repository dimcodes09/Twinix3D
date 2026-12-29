import type { MatId } from './materials'
import { starters } from './starters'
import { colour } from './colours'
import { inr } from './settings'
import { themesFor, type Theme } from './theme'

export type Size = { name: string; mm: number; add: number }
export type Ready = { colour: string; size: number; mat: MatId; qty: number }
export type Product = {
  id: string; slug: string; name: string; what: string; about: string; price: number; was: number | null; cat: string; tag: 'Best seller' | 'New' | null; hero: boolean
  toOrder: boolean; days: number; grams: number; hours: number; colour: string; light: boolean; plant: boolean
  sizes: Size[]; mats: { id: MatId; add: number }[]; theme: Theme | null
  shot: string | null; model: string | null; form: string | null; photos: string[]
  share?: string | null // the picture shown with a link to it, without .jpg
  ready: Ready[] // pieces that can leave today
}
export type Pick = { colour: string; size: number; mat: MatId }

/* What is on sale. The server fills this from the database on every page (components/Live), so shop code can just read it. */
let list = starters, given = starters, by = new Map(list.map(p => [p.slug, p]))
const old = new Map(starters.map(p => [p.slug, p]))
export function stockShelf(l: Product[]) { if (l !== given) { given = list = l; by = new Map(l.map(p => [p.slug, p])) } }
export const products = () => list
export const product = (slug: string) => by.get(slug)
/* for past orders: also finds samples that are no longer on sale */
export const anyProduct = (slug: string) => by.get(slug) ?? old.get(slug)
/* a page may show a product that was posted after this visitor's list was loaded */
export const keep = (p: Product) => { if (by.get(p.slug) !== p) { by.set(p.slug, p); list = [...by.values()] } }
export const cats = (l = list) => [...new Set(l.map(p => p.cat))]
/* the address of a category: "Wall art" lives at /shop/wall-art */
export const catSlug = (c: string) => c.toLowerCase().normalize('NFC').replace(/[^\p{L}\p{M}\p{N}]+/gu, '-').replace(/^-|-$/g, '') || 'more'
/* "6 pieces from ₹349" */
export const fromPrice = (l: Product[]) => `${l.length} ${l.length === 1 ? 'piece' : 'pieces'} from ${inr(Math.min(...l.map(p => p.price)))}`
export const catPath = (c: string) => '/shop/' + encodeURIComponent(catSlug(c))

export const has3d = (p: Product) => !!(p.model || p.form)
export const readyQty = (p: Product, w: Pick) => p.ready.find(r => r.colour === w.colour && r.size === w.size && r.mat === w.mat)?.qty ?? 0
export const anyReady = (p: Product) => p.ready.some(r => r.qty > 0)
export const isLow = (p: Product) => p.ready.some(r => r.qty < 5 && (r.qty > 0 || !p.toOrder))
export const soldOut = (p: Product) => !p.toOrder && !anyReady(p)
/* the piece a tile puts in the bag: printed to order in the first size and material, or whatever is ready */
export const firstPick = (p: Product, c = p.colour): Pick => {
  const w = { colour: c, size: 0, mat: p.mats[0].id }; if (p.toOrder || readyQty(p, w)) return w
  const r = p.ready.find(r => r.qty && r.colour === c) ?? p.ready.find(r => r.qty); return r ? { colour: r.colour, size: r.size, mat: r.mat } : w
}

const memo = new Map<string, Theme>()
/* the theme a product wears in a colour: the one saved with it, or one worked out by rule and then remembered */
export function themeOf(p: { light?: boolean; colour?: string; theme?: Theme | null }, colourId: string): Theme {
  if (p.theme && colourId === p.colour) return p.theme
  const k = colourId + !!p.light
  let t = memo.get(k)
  if (!t) memo.set(k, (t = themesFor(colour(colourId).hex, [], { glow: !!p.light })[0]))
  return t
}
/* the same, for a wall of tiles: neighbours do not repeat each other */
export function wallThemes(l: Product[]): Theme[] {
  const used: string[] = []
  return l.map(p => { const t = p.theme ?? themesFor(colour(p.colour).hex, used, { glow: p.light })[0]; used.unshift(t.bg); return t })
}
export const vars = (t: Theme) => ({ '--bg': t.bg, '--ink': t.ink, '--on': t.onInk, '--word': t.word }) as React.CSSProperties
