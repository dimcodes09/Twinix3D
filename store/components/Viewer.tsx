'use client'
import { useEffect, useRef, useState } from 'react'
type Show = { colour?: string; lamp?: boolean; leaves?: boolean; print?: boolean; scan?: boolean }
export type ViewerApi = { shots(): { shot: string; shine: string; leaves?: string }; shape(): unknown; show(g: unknown, o?: Show): Promise<void>; colour(c: string): void; lamp(v: boolean): void; material(id: string): void; turn(): void; picture(w?: number, h?: number, c?: string): string; destroy(): void }
/* the 3D canvas. onReady gets the controls; if 3D cannot run, onFail lets the page keep its photo. wait: stays clear until the page says it is on */
export function Viewer({ onReady, onFail, label, hide, wait, on: told }: { onReady: (v: ViewerApi) => void; onFail?: () => void; label: string; hide?: boolean; wait?: boolean; on?: boolean }) {
  const ref = useRef<HTMLCanvasElement>(null), [on, setOn] = useState(false), cb = useRef({ onReady, onFail }); cb.current = { onReady, onFail }
  useEffect(() => {
    let v: ViewerApi | undefined, off = false
    import('@/lib/three/viewer.js').then(m => { if (off) return; v = m.createViewer(ref.current!) as ViewerApi; cb.current.onReady(v); setOn(true) }).catch(() => { if (!off) cb.current.onFail?.() })
    return () => { off = true; v?.destroy() }
  }, [])
  return <canvas ref={ref} className={(wait ? told : on) ? 'on' : ''} role="img" aria-label={label} style={hide ? { visibility: 'hidden' } : undefined} />
}
