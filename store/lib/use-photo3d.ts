'use client'
import { useCallback, useEffect, useState } from 'react'
import { going, type PhotoState } from './solid'
import { shrink } from './upload'
const NET = 'We could not reach the shop. Check your internet and try again.'
/* May this visitor turn photos into 3D, and how far is theirs? Asks again while one is being made. If the shop does not answer, the page simply works without it */
export function usePhoto3d() {
  const [s, setS] = useState<PhotoState | null>(null)
  const see = useCallback(async () => { const r = await fetch('/custom/photo', { cache: 'no-store' }).catch(() => null); if (r?.ok) setS(await r.json()) }, [])
  useEffect(() => { see() }, [see])
  const busy = !!s?.models.some(going); useEffect(() => { if (!busy) return; const t = setInterval(see, 2500), back = () => { if (!document.hidden) see() }; document.addEventListener('visibilitychange', back) /* back from another tab, where timers are slow */; return () => { clearInterval(t); document.removeEventListener('visibilitychange', back) } }, [busy, see])
  return { s, see }
}
/* sends the photo, smaller and without the place and time a phone hides in it */
export async function startPhoto(f: File): Promise<{ id?: string; error?: string; signIn?: true }> {
  try {
    const r = await fetch('/custom/photo', { method: 'PUT', body: await shrink(f, 1400), headers: { 'X-Yes': '1', 'X-Name': encodeURIComponent(f.name) } })
    return r.ok ? await r.json() : { error: r.status < 500 || r.headers.get('content-type')?.startsWith('text/plain') ? await r.text() : NET, ...(r.status === 401 && { signIn: true as const }) }
  } catch { return { error: NET } }
}
/* their own photo of an earlier model, as if they had just picked it */
export async function photoAgain(m: { id: string; name: string }): Promise<File | null> {
  try { const r = await fetch(`/custom/photo?id=${m.id}&what=photo`); if (!r.ok) return null; const b = await r.blob(); return new File([b], m.name, { type: b.type }) } catch { return null }
}
