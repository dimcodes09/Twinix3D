'use client'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useCallback } from 'react'
/* all inside links. A link to another part of the page you are on uses the plain hash, so tabs and scrolling follow it. */
export function L({ onClick, ...p }: React.ComponentProps<typeof Link>) {
  return <Link {...p} onClick={e => {
    onClick?.(e)
    const [path, hash] = String(p.href).split('#')
    if (hash && path === location.pathname && !e.metaKey && !e.ctrlKey && !e.shiftKey) { e.preventDefault(); if (location.hash === '#' + hash) document.getElementById(hash)?.scrollIntoView(); else location.hash = hash }
  }} />
}
export function useGo() {
  const router = useRouter()
  return useCallback((path: string) => router.push(path), [router])
}
