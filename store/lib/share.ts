/* Browser side: draws the pictures that chats and Google show with a link to a product. Same way of colouring as components/Shot.tsx, but on one canvas, because those places cannot tint. */
import type { Theme } from './theme'
type From = { name: string; hex: string; theme: Theme; shot?: string | null; shine?: string | null; leaves?: string | null; photo?: string | null } // addresses of the pictures
const load = (src: string) => new Promise<HTMLImageElement>((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => no(Error('picture')); i.src = src })
const sheet = (w: number, h: number) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return [c, c.getContext('2d')!] as const }
const jpg = (c: HTMLCanvasElement) => new Promise<Blob>((ok, no) => c.toBlob(b => b ? ok(b) : no(Error('picture')), 'image/jpeg', .86))
/* the piece in its colour on nothing */
async function piece(f: From, size: number) {
  const [shot, shine, leaves] = await Promise.all([load(f.shot!), load(f.shine!), f.leaves ? load(f.leaves) : null]), [c, x] = sheet(size, size), [t, y] = sheet(size, size)
  x.imageSmoothingQuality = y.imageSmoothingQuality = 'high'
  y.fillStyle = f.hex; y.fillRect(0, 0, size, size); y.globalCompositeOperation = 'destination-in'; y.drawImage(shot, 0, 0, size, size)
  x.drawImage(shot, 0, 0, size, size); x.globalCompositeOperation = 'multiply'; x.drawImage(t, 0, 0); x.globalCompositeOperation = 'screen'; x.drawImage(shine, 0, 0, size, size)
  x.globalCompositeOperation = 'source-over'; if (leaves) x.drawImage(leaves, 0, 0, size, size)
  return c
}
/* the middle of a photo, as big as the box */
function cover(x: CanvasRenderingContext2D, im: HTMLImageElement, l: number, t: number, w: number, h: number) { const k = Math.max(w / im.width, h / im.height), a = w / k, b = h / k; x.drawImage(im, (im.width - a) / 2, (im.height - b) / 2, a, b, l, t, w, h) }
/* the shop's own letters, as the page uses them */
async function letters(px: number, text: string) { const f = `400 ${px}px ${getComputedStyle(document.documentElement).getPropertyValue('--head') || getComputedStyle(document.body).fontFamily}`; await document.fonts.load(f, text).catch(() => []); return f }

/* wide: 1200 × 630 with the name behind the piece. Chats cut the middle square out of it, so everything that matters stands there. square: the piece alone, for Google, which wants no words on it */
export async function sharePictures(f: From): Promise<{ wide: Blob; square: Blob }> {
  const [w, x] = sheet(1200, 630), [s, y] = sheet(1200, 1200), photo = f.photo ? await load(f.photo) : null
  x.imageSmoothingQuality = y.imageSmoothingQuality = 'high'
  x.fillStyle = f.theme.bg; x.fillRect(0, 0, 1200, 630); y.fillStyle = '#fff'; y.fillRect(0, 0, 1200, 1200)
  x.textAlign = 'center'; x.textBaseline = 'alphabetic'
  x.font = await letters(100, f.name); const k = Math.min(3.5, 1090 / x.measureText(f.name).width); x.font = await letters(Math.round(100 * k), f.name)
  x.fillStyle = f.theme.word; const m = x.measureText(f.name); x.fillText(f.name, 600, (f.shot ? 178 : 315) + (m.actualBoundingBoxAscent - m.actualBoundingBoxDescent) / 2)
  if (f.shot) { const p = await piece(f, 1280); x.drawImage(p, 315, 100, 570, 570); y.drawImage(p, 0, 0, 1280, 1280, -110, -110, 1420, 1420) }
  else if (photo) { x.save(); x.beginPath(); x.roundRect(330, 45, 540, 540, 44); x.clip(); cover(x, photo, 330, 45, 540, 540); x.restore(); cover(y, photo, 0, 0, 1200, 1200) }
  return { wide: await jpg(w), square: await jpg(s) }
}
