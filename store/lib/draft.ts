import { colours } from './colours'
import type { Rates } from './books'
import { materials, type MatId } from './materials'
import type { Product, Ready } from './products'
/* What the product editor sends to the server. Checked with the same rules on both sides; the database checks once more. */
export type Draft = Omit<Product, 'slug' | 'ready' | 'form'> & { live: boolean; cost: number | null; hsn: string | null; gst: number | null; original: string | null; originalName: string | null; ready: Ready[] | null; seen: string | null }
const whole = (n: unknown, min: number, max: number) => Number.isInteger(n) && (n as number) >= min && (n as number) <= max
export const fileName = /^\/files\/p\/([0-9a-f-]{36})\/[a-z0-9-]{4,40}$/

/* the first thing to fix, in plain words, or '' */
export function problem(d: Draft, helper = false): string {
  if (!d.name || d.name.length > 14) return 'The name needs 1 to 14 letters.'
  if (d.what.length < 3 || d.what.length > 40) return 'Say what it is in 3 to 40 letters, like "Elephant pen stand".'
  if (!whole(d.price, 1, 500000)) return 'Add a price in whole rupees.'
  if (d.was !== null && !whole(d.was, d.price + 1, 1000000)) return 'The old price must be higher than the price. Leave it empty if there is no discount.'
  if (d.cat.length < 2 || d.cat.length > 20) return 'Choose a category, or type a new one.'
  if (d.about.length > 600) return 'The description can have up to 600 letters.'
  if (!d.sizes.length || d.sizes.length > 6) return 'Add 1 to 6 sizes.'
  for (const s of d.sizes) { if (!s.name || s.name.length > 20) return 'Every size needs a short name.'; if (!whole(s.mm, 5, 2000)) return `How tall is "${s.name}"? Use 0.5 to 200 cm.`; if (!whole(s.add, 0, 100000)) return 'The extra price of a size must be whole rupees.' }
  if (new Set(d.sizes.map(s => s.name.toLowerCase())).size < d.sizes.length) return 'Two sizes have the same name.'
  if (!d.mats.length) return 'Choose at least one material.'
  if (d.mats.some(m => !materials.some(x => x.id === m.id) || !whole(m.add, 0, 100000)) || new Set(d.mats.map(m => m.id)).size < d.mats.length) return 'Check the extra price of each material.'
  if (!colours.some(c => c.id === d.colour)) return 'Choose a filament colour.'
  if (d.toOrder && !whole(d.days, 1, 60)) return 'Printing can take 1 to 60 days.'
  if (d.cost !== null && !whole(d.cost, 0, 500000)) return 'The making cost must be whole rupees.'
  if (d.hsn !== null && !/^\d{4}(\d\d){0,2}$/.test(d.hsn)) return 'An HSN code has 4, 6 or 8 digits. Leave it empty to use the one from Settings.'
  if (d.gst !== null && !whole(d.gst, 0, 40)) return 'The GST rate can be 0 to 40%. Leave it empty to use the one from Settings.'
  if (!whole(d.grams, 0, 20000) || !(d.hours >= 0 && d.hours <= 1000)) return 'Check the grams and hours.'
  if (d.photos.length > 8) return 'Up to 8 photos.'
  if (d.ready) {
    if (d.ready.some(r => !whole(r.qty, 0, 100000) || !d.sizes[r.size] || !d.mats.some(m => m.id === r.mat) || !colours.some(c => c.id === r.colour))) return 'Check the pieces in stock: each needs a colour, a size and a material you sell.'
    if (new Set(d.ready.map(r => `${r.colour} ${r.size} ${r.mat}`)).size < d.ready.length) return 'Two stock lines are the same. Join them into one.'
  }
  if ((d.live || helper) && !d.shot && !d.photos.length) return helper ? 'Add a 3D file or a photo first.' : 'Add a 3D file or a photo before you put it in the shop.'
  return ''
}
/* the same sum as private.making_cost() in the database, which counts with the exact colour. This one is for showing about how much */
export const costOf = (p: { grams: number; hours: number; cost?: number | null }, r: Rates, mat: MatId = 'pla') => p.cost ?? Math.round(p.grams * r[mat] + p.hours * r.hour)
