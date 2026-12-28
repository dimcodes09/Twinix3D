'use client'
import { useEffect, useRef, useState } from 'react'
import { AROUND, FRAME, SIDES } from '@/lib/solid'
export type SpinApi = { picture(): string }

/* light and shade become plastic in this colour: the brightest spots get a little shine, and dark filament keeps its shape */
function tint(d: Uint8ClampedArray, hex: string) {
  const c = [1, 3, 5].map(i => { const v = parseInt(hex.slice(i, i + 2), 16); return v + (255 - v) * .05 }), map = [0, 1, 2].map(k => Uint8ClampedArray.from({ length: 256 }, (_, i) => { const g = i / 255, v = Math.min(255, c[k] * g * 1.14), s = Math.max(0, (g - .66) / .34) ** 2 * .34; return v + (255 - v) * s }))
  for (let i = 0; i < d.length; i += 4) if (d[i + 3]) { const g = d[i]; d[i] = map[0][g]; d[i + 1] = map[1][g]; d[i + 2] = map[2][g] }
}
/* Turns a model made from a photo. It is not a 3D view: the browser only has pictures from all sides, so there is no model here to take away */
export function Spin({ src, hex, label, onReady, onFail, onGone }: { src: string; hex: string; label: string; onReady?: (a: SpinApi) => void; onFail?: () => void; onGone?: () => void }) {
  const ref = useRef<HTMLCanvasElement>(null), [on, setOn] = useState(false), [side, setSide] = useState(0), cb = useRef({ onReady, onFail, onGone }), colour = useRef(hex), again = useRef(() => {}), push = useRef((_: number) => {}); cb.current = { onReady, onFail, onGone }
  useEffect(() => {
    const canvas = ref.current!, x = canvas.getContext('2d')!, one = document.createElement('canvas'), ox = one.getContext('2d', { willReadFrequently: true })!, calm = matchMedia('(prefers-reduced-motion: reduce)').matches; one.width = one.height = FRAME
    let sheet: ImageBitmap | null = null, off = false, raf = 0, rot = 2, speed = 0, shown = '', drag: number | null = null, last = 0, up = calm ? 1 : 0
    const now = () => ((Math.round(rot) % SIDES) + SIDES) % SIDES
    const load = () => { const n = now(), k = n + colour.current; if (!sheet || k === shown) return; shown = k; ox.clearRect(0, 0, FRAME, FRAME); ox.drawImage(sheet, n % AROUND * FRAME, Math.floor(n / AROUND) * FRAME, FRAME, FRAME, 0, 0, FRAME, FRAME); const d = ox.getImageData(0, 0, FRAME, FRAME); tint(d.data, colour.current); ox.putImageData(d, 0, 0) }
    const paint = () => {
      const r = Math.min(devicePixelRatio || 1, 2), W = canvas.clientWidth, H = canvas.clientHeight, w = Math.round(W * r), h = Math.round(H * r); if (!sheet || !w || !h) return
      if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h } load(); x.clearRect(0, 0, w, h); x.imageSmoothingQuality = 'high'
      const s = Math.min(h * .98, w * 1.25), top = (h - s) / 2 + h * .02, rise = 1 - (1 - up) ** 2; x.save(); if (rise < 1) { x.beginPath(); x.rect(0, top + s * (1 - rise), w, h); x.clip() } x.drawImage(one, (w - s) / 2, top, s, s); x.restore()
    }
    const tick = (t: number) => {
      raf = 0; const dt = Math.min(.05, (t - last) / 1000 || .016); last = t
      if (up < 1) { up = Math.min(1, up + dt / 1.5); rot += dt * 7 } else if (drag === null) { rot += speed * dt; speed *= Math.exp(-3 * dt); if (Math.abs(speed) < .8) speed = 0 }
      paint(); if (up < 1 || speed || drag !== null) go(); else setSide(now()) // rests when nothing moves
    }
    const go = () => { if (!raf && !off) { raf = requestAnimationFrame(tick) } }
    const down = (e: PointerEvent) => { drag = e.clientX; speed = 0; canvas.setPointerCapture(e.pointerId); last = performance.now(); go() }, move = (e: PointerEvent) => { if (drag === null) return; const d = (e.clientX - drag) / Math.min(canvas.clientWidth, 640) * SIDES; drag = e.clientX; rot += d; speed = calm ? 0 : Math.max(-60, Math.min(60, speed * .5 + d * 30)) }, end = () => { drag = null; go() }
    canvas.addEventListener('pointerdown', down); canvas.addEventListener('pointermove', move); canvas.addEventListener('pointerup', end); canvas.addEventListener('pointercancel', end)
    again.current = () => { if (sheet) paint() }; push.current = n => { rot = Math.round(rot) + n; speed = 0; paint(); setSide(now()) }
    const ro = new ResizeObserver(paint); ro.observe(canvas)
    fetch(src).then(async r => { if (!r.ok) throw Error(); return createImageBitmap(await r.blob()) }).then(b => {
      if (off) return b.close(); sheet = b; setOn(true); last = performance.now(); go()
      cb.current.onReady?.({ picture() { load(); const c = document.createElement('canvas'); c.width = c.height = FRAME; c.getContext('2d')!.drawImage(one, 0, 0); return c.toDataURL('image/webp', .9) } })
    }).catch(() => { if (!off) cb.current.onFail?.() })
    return () => { off = true; cb.current.onGone?.(); cancelAnimationFrame(raf); ro.disconnect(); sheet?.close(); canvas.removeEventListener('pointerdown', down); canvas.removeEventListener('pointermove', move); canvas.removeEventListener('pointerup', end); canvas.removeEventListener('pointercancel', end) }
  }, [src])
  useEffect(() => { colour.current = hex; again.current() }, [hex])
  return <canvas ref={ref} className={'spin' + (on ? ' on' : '')} role="slider" tabIndex={0} aria-label={label} aria-valuemin={0} aria-valuemax={360 - 360 / SIDES} aria-valuenow={side * 360 / SIDES} aria-valuetext={`turned by ${side * 360 / SIDES} degrees`} onKeyDown={e => { const n = { ArrowLeft: -1, ArrowRight: 1 }[e.key]; if (n) { e.preventDefault(); push.current(n) } }} />
}
