import { material } from './materials'
import type { Product } from './products'
/* Finds products by word, forgiving one typing mistake in words of four letters or more ("plantr") and spellings that sound the same ("elefant", "deeya"). */
const words = (s: string) => s.toLowerCase().normalize('NFKD').replace(/[\u0300-\u036f]/g, '').split(/[^\p{L}\p{N}\p{M}]+/u).filter(Boolean)
const single = (w: string) => w.length > 3 ? w.replace(/(ies)$/, 'y').replace(/s$/, '') : w
const sound = (w: string) => w.replace(/ph/g, 'f').replace(/aa/g, 'a').replace(/ee/g, 'i').replace(/oo/g, 'u').replace(/w/g, 'v').replace(/iy/g, 'i').replace(/(.)\1+/g, '$1')
function near(a: string, b: string) { // same but for one letter added, missing, changed or swapped
  a = sound(a); b = sound(b); if (a === b) return true
  if (Math.abs(a.length - b.length) > 1) return false
  let i = 0; while (i < a.length && a[i] === b[i]) i++
  const x = a.slice(i), y = b.slice(i); return x.slice(1) === y.slice(1) || x === y.slice(1) || x.slice(1) === y || (x[0] === y[1] && x[1] === y[0] && x.slice(2) === y.slice(2))
}
const kept = new WeakMap<Product, { top: string[]; rest: string[] }>()
const index = (p: Product) => { let k = kept.get(p); if (!k) kept.set(p, k = { top: words(`${p.name} ${p.what} ${p.cat}`).map(single), rest: words(`${p.about} ${p.mats.map(m => material(m.id).name).join(' ')} ${p.light ? 'light lamp' : ''}`).map(single) }); return k }
/* 0 = no match. Every word must be found somewhere. */
export function score(p: Product, q: string) {
  const { top, rest } = index(p); let sum = 0
  for (const w of words(q).map(single)) {
    const s = top.includes(w) ? 5 : top.some(t => t.startsWith(w)) ? 4 : w.length > 2 && top.some(t => t.includes(w)) ? 3 : rest.some(t => t.startsWith(w)) ? 2 : w.length > 3 && top.some(t => near(w, t) || (t.length > w.length && near(w, t.slice(0, w.length)))) ? 1.5 : w.length > 3 && rest.some(t => near(w, t)) ? 1 : 0
    if (!s) return 0; sum += s
  }
  return sum || 1
}
