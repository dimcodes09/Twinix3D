'use client'
/* Made the share pictures of the ten samples, public/share.jpg and the icons. Products you add get theirs from the editor.
   To run again: copy to app/shots-render/page.tsx, run a small receiver on port 5199, open the page, then remove it. */
import { useEffect, useState } from 'react'
import { colour } from '@/lib/colours'
import { themeOf } from '@/lib/products'
import { sharePictures } from '@/lib/share'
import { starters } from '@/lib/starters'
export default function Page() {
  const [msg, setMsg] = useState('waiting')
  useEffect(() => { (async () => {
    const send = (n: string, d: Blob) => fetch('http://127.0.0.1:5199/' + n, { method: 'POST', mode: 'no-cors', body: d }), png = (c: HTMLCanvasElement) => new Promise<Blob>(ok => c.toBlob(b => ok(b!), 'image/png'))
    for (const p of starters) { const s = await sharePictures({ name: p.name, hex: colour(p.colour).hex, theme: themeOf(p, p.colour), shot: p.shot + '.webp', shine: p.shot + '-shine.webp', leaves: p.plant ? p.shot + '-leaves.webp' : null }); await send(p.slug + '.jpg', s.wide); await send(p.slug + '-sq.jpg', s.square) }
    const head = getComputedStyle(document.documentElement).getPropertyValue('--head')
    for (const [name, size, full] of [['16', 16, 0], ['32', 32, 0], ['48', 48, 0], ['192', 192, 0], ['512', 512, 0], ['180', 180, 1], ['512-full', 512, 1]] as const) {
      const c = document.createElement('canvas'); c.width = c.height = size; const x = c.getContext('2d')!, k = full ? (name === '180' ? 1.02 : .82) : 1.12, px = size * k
      x.fillStyle = '#ffd63d'; x.beginPath(); if (full) x.rect(0, 0, size, size); else x.roundRect(0, 0, size, size, size * .24); x.fill()
      x.font = `400 ${px}px ${head}`; await document.fonts.load(x.font, 't'); x.fillStyle = '#1c1420'; x.textAlign = 'left'; const m = x.measureText('t')
      x.fillText('t', size / 2 - (m.actualBoundingBoxRight - m.actualBoundingBoxLeft) / 2, size / 2 + (m.actualBoundingBoxAscent - m.actualBoundingBoxDescent) / 2); await send('icon-' + name + '.png', await png(c))
    }
    /* the shop's own: three pieces in a row under its name */
    const c = document.createElement('canvas'); c.width = 1200; c.height = 630; const x = c.getContext('2d')!; x.fillStyle = '#ffd63d'; x.fillRect(0, 0, 1200, 630)
    x.font = `400 330px ${head}`; await document.fonts.load(x.font, 'twinix'); const w = x.measureText('twinix').width; x.font = `400 ${Math.floor(330 * 1010 / w)}px ${head}`; x.fillStyle = '#ffe88f'; x.textAlign = 'center'; x.fillText('twinix', 600, 282)
    const load = (src: string) => new Promise<HTMLImageElement>(ok => { const i = new Image(); i.onload = () => ok(i); i.src = src })
    for (const [slug, hex, l, t, s] of [['ashta', colour('rani').hex, 90, 245, 400], ['chand', colour('neel').hex, 725, 240, 385], ['gaja', colour('mango').hex, 365, 160, 480]] as const) {
      const q = document.createElement('canvas'); q.width = q.height = s; const y = q.getContext('2d')!, u = document.createElement('canvas'); u.width = u.height = s; const v = u.getContext('2d')!, a = await load(`/shots/${slug}.webp`), b = await load(`/shots/${slug}-shine.webp`)
      v.fillStyle = hex; v.fillRect(0, 0, s, s); v.globalCompositeOperation = 'destination-in'; v.drawImage(a, 0, 0, s, s); y.drawImage(a, 0, 0, s, s); y.globalCompositeOperation = 'multiply'; y.drawImage(u, 0, 0); y.globalCompositeOperation = 'screen'; y.drawImage(b, 0, 0, s, s); x.drawImage(q, l, t)
    }
    await send('share.jpg', await new Promise<Blob>(ok => c.toBlob(b => ok(b!), 'image/jpeg', .88))); setMsg('done')
  })().catch(e => setMsg('failed ' + e)) }, [])
  return <p id="msg">{msg}</p>
}
