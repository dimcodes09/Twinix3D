// @ts-nocheck: colour maths carried over unchanged from the approved sample
/* Automatic product themes. One colour in, a full readable palette out. No libraries, so the store can reuse it as is. */
const C01 = v => Math.min(1, Math.max(0, v))
const toLin = v => v <= .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4, toS = v => v <= .0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - .055
export const rgb = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16) / 255)
export const hex = c => '#' + c.map(v => Math.round(C01(v) * 255).toString(16).padStart(2, '0')).join('')
export function lab([r, g, b]) {
  [r, g, b] = [r, g, b].map(toLin)
  const l = Math.cbrt(.4122214708 * r + .5363325363 * g + .0514459929 * b), m = Math.cbrt(.2119034982 * r + .6806995451 * g + .1073969566 * b), s = Math.cbrt(.0883024619 * r + .2817188376 * g + .6299787005 * b)
  return [.2104542553 * l + .793617785 * m - .0040720468 * s, 1.9779984951 * l - 2.428592205 * m + .4505937099 * s, .0259040371 * l + .7827717662 * m - .808675766 * s]
}
function labLin([L, a, b]) {
  const l = (L + .3963377774 * a + .2158037573 * b) ** 3, m = (L - .1055613458 * a - .0638541728 * b) ** 3, s = (L - .0894841775 * a - 1.291485548 * b) ** 3
  return [4.0767416621 * l - 3.3077115913 * m + .2309699292 * s, -1.2684380046 * l + 2.6097574011 * m - .3413193965 * s, -.0041960863 * l - .7034186147 * m + 1.707614701 * s]
}
export const lch = h => { const [L, a, b] = lab(rgb(h)); return [L, Math.hypot(a, b), (Math.atan2(b, a) * 180 / Math.PI + 360) % 360] }
/* strongest version of the colour a screen can really show */
export function fromLch(L, C, H) {
  const r = H * Math.PI / 180
  for (let c = C; c >= 0; c -= .004) { const v = labLin([L, c * Math.cos(r), c * Math.sin(r)]); if (v.every(x => x > -.002 && x < 1.002)) return hex(v.map(x => toS(C01(x)))) }
  return hex(labLin([L, 0, 0]).map(x => toS(C01(x))))
}
export const gap = (a, b) => { const p = lab(rgb(a)), q = lab(rgb(b)); return Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]) }
const lum = h => { const [r, g, b] = rgb(h).map(toLin); return .2126 * r + .7152 * g + .0722 * b }
export const contrast = (a, b) => { const x = lum(a), y = lum(b); return (Math.max(x, y) + .05) / (Math.min(x, y) + .05) }
const mix = (a, b, t) => { const p = rgb(a), q = rgb(b); return hex(p.map((v, i) => v + (q[i] - v) * t)) }
const turn = (a, b) => Math.abs(((a - b + 540) % 360) - 180)

const NAMES = [[12, 'Pink'], [40, 'Coral'], [68, 'Peach'], [105, 'Yellow'], [130, 'Lime'], [182, 'Green'], [212, 'Aqua'], [275, 'Blue'], [318, 'Lilac'], [348, 'Pink'], [361, 'Pink']]
const nameOf = h => NAMES.find(n => h < n[0])[1]
function finish(kind, L, C, H) {
  let bg = fromLch(L, C, H), ink = fromLch(.25, .095, H)
  for (let i = 0; i < 20 && contrast(bg, ink) < 7; i++) { L = Math.min(.96, L + .015); bg = fromLch(L, C, H); ink = fromLch(Math.max(.14, .25 - i * .01), .09, H) }
  return { kind, bg, ink, word: mix(bg, '#ffffff', .42), onInk: '#ffffff', name: nameOf((H + 360) % 360), hue: (H + 360) % 360 }
}
/* lamps look best in the dark, so they get a deep page with pale text */
function night(L, C, H) {
  H = (H + 360) % 360; let bg = fromLch(L, C, H); const ink = fromLch(.94, .05, H)
  for (let i = 0; i < 20 && contrast(bg, ink) < 7; i++) bg = fromLch(L -= .01, C, H)
  return { kind: 'Night', bg, ink, word: mix(bg, '#ffffff', .13), onInk: fromLch(.25, .09, H), name: 'Night ' + nameOf(H).toLowerCase(), hue: H }
}
/* yellow needs to be light and clean, blue and violet need less light to look rich */
const lift = h => turn(h, 95) < 32 ? .885 : turn(h, 280) < 45 ? .82 : .855
const rich = h => turn(h, 95) < 32 ? .165 : .115

/* recent = backgrounds of the last few products, newest first */
export function themesFor(color, recent = [], { glow = false } = {}) {
  const [L, C, H] = lch(color), plain = C < .045, out = []
  const add = (kind, h, like, l = lift(h), c = rich(h)) => { const t = finish(kind, l, c, h); t.score = like; out.push(t) }
  if (glow) { for (const h of plain || turn(H, 95) < 45 ? [300, 165, 20, 262, 350] : [H, 300, 165, 20, 262]) { const t = night(.36, .115, h); t.score = h === H ? .74 : .7; out.push(t) } }
  if (plain && L < .5) for (const h of [300, 95, 160, 230, 20, 350]) add(h === 300 ? 'Match' : 'Contrast', h, h === 300 ? .24 : .16)
  else if (plain) for (const h of [28, 95, 160, 255, 350, 305]) add('Contrast', h, .2, h === 95 ? .86 : .72, .17)
  else {
    const warm = turn(H, 55) < 26
    add('Match', H, warm ? .12 : .3); add('Neighbour', H + 38, warm ? .36 : .14); add('Neighbour', H - 38, .1)
    add('Contrast', H + 180, .1); add('Contrast', H + 145, .12); add('Contrast', H - 145, .08)
    if (L > .74 && turn(H, 100) > 32) add('Match', H, .1, .66, .15)
  }
  for (const t of out) {
    t.sep = gap(t.bg, color)
    t.score -= Math.max(0, .17 - t.sep) * 7                                   // the product must stand out
    if (turn(t.hue, 118) < 14) t.score -= .08                                 // sour yellow-green looks cheap
    recent.slice(0, 4).forEach((r, i) => { t.score -= Math.max(0, .13 - gap(t.bg, r)) * (3.4 - i * .7) }) // do not repeat neighbours
  }
  out.sort((a, b) => b.score - a.score)
  const pick = [out[0]]; for (const t of out) if (pick.length < 4 && pick.every(p => gap(p.bg, t.bg) > .06)) pick.push(t)
  return pick
}
/* no photo and no colour in the file: use the filament that looks least like the last products */
export function pickFilament(list, recentColours = []) {
  const s = c => recentColours.slice(0, list.length - 1).reduce((m, r, i) => Math.min(m, gap(c, r) + i * .07), .6) + Math.min(lch(c)[1], .2) * .25
  return list.map((c, i) => [s(c), i]).sort((a, b) => b[0] - a[0])[0][1]
}
/* main colour of the product in a photo. px = RGBA bytes of a small copy */
export function colourFromPixels(px, w, h) {
  const at = i => lab([px[i] / 255, px[i + 1] / 255, px[i + 2] / 255]), edge = []
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (x < 2 || y < 2 || x > w - 3 || y > h - 3) { const i = (y * w + x) * 4; if (px[i + 3] > 200) edge.push(at(i)) }
  const med = k => { const v = edge.map(e => e[k]).sort((a, b) => a - b); return v[v.length >> 1] }, back = edge.length > w ? [med(0), med(1), med(2)] : null
  const P = []
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const i = (y * w + x) * 4; if (px[i + 3] < 128) continue; const c = at(i), d = Math.hypot((x / w - .5) * 2, (y / h - .5) * 2)
    // brightness counts less than hue, so shadows on the table are not taken for the product
    const off = back ? Math.hypot((c[0] - back[0]) * .55, c[1] - back[1], c[2] - back[2]) : 1, q = Math.max(0, 1 - d * .75) * C01((off - .045) / .09)
    if (q > .02) P.push([c, q])
  }
  if (P.length < 12) return null
  let K = []; const by = [...P].sort((a, b) => a[0][0] - b[0][0]); for (let k = 0; k < 6; k++) K.push([...by[Math.floor((k + .5) / 6 * by.length)][0]])
  let W; for (let n = 0; n < 12; n++) {
    const S = K.map(() => [0, 0, 0, 0]); for (const [c, q] of P) { let b = 0, bd = 9; K.forEach((m, k) => { const d = (c[0] - m[0]) ** 2 * .4 + (c[1] - m[1]) ** 2 + (c[2] - m[2]) ** 2; if (d < bd) { bd = d; b = k } }); const s = S[b]; s[0] += c[0] * q; s[1] += c[1] * q; s[2] += c[2] * q; s[3] += q }
    W = S.map(s => s[3]); K = S.map((s, i) => s[3] ? [s[0] / s[3], s[1] / s[3], s[2] / s[3]] : K[i])
  }
  // join clusters of one hue (lit side and shaded side of the same plastic), then keep the biggest
  const all = W.reduce((a, b) => a + b, 0), sc = K.map((k, i) => { let s = 0; K.forEach((m, j) => { if (Math.hypot(k[1] - m[1], k[2] - m[2]) < .055) s += W[j] }); return s / all * (1 + Math.hypot(k[1], k[2]) * 2.2) + W[i] / all * .15 })
  const top = K[sc.indexOf(Math.max(...sc))], near = P.filter(([c]) => (Math.hypot(top[1], top[2]) < .035 ? Math.hypot(c[1], c[2]) < .05 : Math.hypot(c[1] - top[1], c[2] - top[2]) < .09)).sort((a, b) => a[0][0] - b[0][0])
  const cr = near.map(([c]) => Math.hypot(c[1], c[2])).sort((a, b) => a - b), full = cr[cr.length * .7 | 0] * .8; for (let i = near.length - 1; i >= 0 && near.length > 12; i--) if (Math.hypot(near[i][0][1], near[i][0][2]) < full) near.splice(i, 1) // drop washed-out edge pixels
  const lit = near.slice(near.length * .55 | 0, Math.max(1, near.length * .85 | 0) + 1), b = [0, 1, 2].map(k => lit.reduce((s, [c]) => s + c[k], 0) / lit.length) // the lit side is the true colour
  return hex(labLin(b).map(x => toS(C01(x))))
}
