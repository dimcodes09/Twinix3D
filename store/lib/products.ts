import { themesFor, type Theme } from './theme'
import { colour } from './colours'

export type Size = { name: string; mm: number; add: number }
export type Product = {
  slug: string; name: string; what: string; about: string; price: number; was?: number; cat: string
  model?: string; form?: string; light?: boolean; plant?: boolean
  colour: string; stock: number; days: number; sizes: Size[]; grams: number; hours: number; tag?: 'Best seller' | 'New'
}
/* Placeholder products, all original models. stock 0 = printed after the order. */
export const products: Product[] = [
  { slug: 'gaja', name: 'Gaja', what: 'Elephant ring holder', about: 'Rings slide over the trunk, and small earrings sit in the hollow of the back. Heavy enough to stay put on a dresser.', price: 899, was: 1099, cat: 'Desk', model: 'elephant', colour: 'mango', stock: 6, days: 2, sizes: [{ name: 'Regular', mm: 110, add: 0 }, { name: 'Large', mm: 160, add: 450 }], grams: 142, hours: 9, tag: 'Best seller' },
  { slug: 'ashta', name: 'Ashta', what: 'Octopus desk buddy', about: 'Eight arms that hold a pen, a cable or your earphones. Sits flat on its own.', price: 649, cat: 'Toys', model: 'octopus', colour: 'rani', stock: 11, days: 2, sizes: [{ name: 'Regular', mm: 70, add: 0 }, { name: 'Large', mm: 110, add: 350 }], grams: 78, hours: 5, tag: 'Best seller' },
  { slug: 'lehar', name: 'Lehar', what: 'Twisted vase', about: 'One wall that turns as it climbs. Made for dried flowers. Ask us for a sealed one if you want to fill it with water.', price: 799, cat: 'Plants', form: 'twist', colour: 'neem', stock: 0, days: 4, sizes: [{ name: 'Regular', mm: 160, add: 0 }, { name: 'Tall', mm: 220, add: 400 }], grams: 121, hours: 8, tag: 'Best seller' },
  { slug: 'billi', name: 'Billi', what: 'Cat bookend', about: 'Leans back against your books and pretends not to help. Sold as one piece.', price: 549, was: 649, cat: 'Desk', model: 'cat', colour: 'koyla', stock: 4, days: 2, sizes: [{ name: 'Regular', mm: 120, add: 0 }], grams: 96, hours: 6, tag: 'Best seller' },
  { slug: 'chand', name: 'Chand', what: 'Moon lamp', about: 'Craters glow brighter where the wall is thinner. Comes with a warm LED puck and a USB cable.', price: 1299, cat: 'Lamps', form: 'moon', light: true, colour: 'doodh', stock: 3, days: 2, sizes: [{ name: '12 cm', mm: 120, add: 0 }, { name: '18 cm', mm: 180, add: 700 }], grams: 165, hours: 14, tag: 'Best seller' },
  { slug: 'gamla', name: 'Gamla', what: 'Ripple planter', about: 'A soft ripple that hides fingerprints. Has a drain hole and a matching tray. The plant is not included.', price: 499, cat: 'Plants', form: 'wave', plant: true, colour: 'kesar', stock: 9, days: 2, sizes: [{ name: 'Small', mm: 90, add: 0 }, { name: 'Medium', mm: 130, add: 250 }], grams: 88, hours: 5, tag: 'Best seller' },
  { slug: 'jaali', name: 'Jaali', what: 'Lattice tealight orb', about: 'An open lattice with no straight line in it. Use an LED tealight only: this plastic softens near a real flame.', price: 1099, cat: 'Lamps', model: 'gyroid', colour: 'haldi', stock: 0, days: 5, sizes: [{ name: 'Regular', mm: 110, add: 0 }], grams: 134, hours: 13, tag: 'New' },
  { slug: 'diya', name: 'Diya', what: 'Pleated table lamp', about: 'Thin pleats, like folded cloth. The light comes out soft and even. Includes a B22 holder and a two-metre cable.', price: 1499, cat: 'Lamps', form: 'pleat', light: true, colour: 'doodh', stock: 0, days: 5, sizes: [{ name: 'Regular', mm: 180, add: 0 }, { name: 'Floor', mm: 300, add: 1500 }], grams: 230, hours: 18, tag: 'New' },
  { slug: 'heera', name: 'Heera', what: 'Faceted pen pot', about: 'Seven flat faces that catch the light one at a time. Fits about fifteen pens.', price: 449, cat: 'Desk', form: 'facet', colour: 'firozi', stock: 7, days: 2, sizes: [{ name: 'Regular', mm: 100, add: 0 }], grams: 84, hours: 5, tag: 'New' },
  { slug: 'phool', name: 'Phool', what: 'Petal bowl', about: 'Eight petals for keys, coins and whatever else is in your pockets.', price: 599, cat: 'Desk', form: 'bloom', colour: 'lavender', stock: 0, days: 3, sizes: [{ name: 'Regular', mm: 150, add: 0 }, { name: 'Wide', mm: 210, add: 350 }], grams: 92, hours: 6, tag: 'New' },
]
export const product = (slug: string) => products.find(p => p.slug === slug)
export const cats = ['All', ...new Set(products.map(p => p.cat))]

const memo = new Map<string, Theme>()
/* the theme a product wears in a colour, worked out by rule and then remembered */
export function themeOf(p: { light?: boolean }, colourId: string): Theme {
  const k = colourId + !!p.light
  let t = memo.get(k)
  if (!t) memo.set(k, (t = themesFor(colour(colourId).hex, [], { glow: !!p.light })[0]))
  return t
}
/* the same, for a wall of tiles: neighbours do not repeat each other */
export function wallThemes(list: Product[]): Theme[] {
  const used: string[] = []
  return list.map(p => { const t = themesFor(colour(p.colour).hex, used, { glow: !!p.light })[0]; used.unshift(t.bg); return t })
}
export const vars = (t: Theme) => ({ '--bg': t.bg, '--ink': t.ink, '--on': t.onInk, '--word': t.word }) as React.CSSProperties
