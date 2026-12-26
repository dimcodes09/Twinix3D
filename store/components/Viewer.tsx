'use client'
import { useEffect, useRef, useState } from 'react'
export type ViewerApi = { shots(): { shot: string; shine: string; leaves?: string }; shape(): unknown; show(g: unknown, o?: object): void; colour(c: string): void; lamp(v: boolean): void; turn(): void; picture(w?: number, h?: number, c?: string): string; destroy(): void }
/* the 3D canvas. onReady gets the controls; if 3D cannot run, onFail lets the page keep its photo */
export function Viewer({ onReady, onFail, label, hide }: { onReady: (v: ViewerApi) => void; onFail?: () => void; label: string; hide?: boolean }) {
  const ref = useRef<HTMLCanvasElement>(null), [on, setOn] = useState(false), cb = useRef({ onReady, onFail }); cb.current = { onReady, onFail }
  useEffect(() => {
    let v: ViewerApi | undefined, off = false
    import('@/lib/three/viewer.js').then(m => { if (off) return; v = m.createViewer(ref.current!) as ViewerApi; cb.current.onReady(v); setOn(true) }).catch(() => { if (!off) cb.current.onFail?.() })
    return () => { off = true; v?.destroy() }
  }, [])
  return <canvas ref={ref} className={on ? 'on' : ''} role="img" aria-label={label} style={hide ? { visibility: 'hidden' } : undefined} />
}
