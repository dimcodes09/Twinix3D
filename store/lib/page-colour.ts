'use client'
import { useEffect } from 'react'
/* the phone's own bar above the page takes the colour of the product */
export function usePageColour(c: string) {
  useEffect(() => { const m = document.querySelector<HTMLMetaElement>('meta[name=theme-color]'); if (!m) return; m.content = c; return () => { m.content = '#ffffff' } }, [c])
}
