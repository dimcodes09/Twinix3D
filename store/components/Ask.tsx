'use client'
import { useEffect, useId, useRef } from 'react'
/* A small question or form on top of the page. Escape, a tap beside it and the page's own buttons close it. data-first: the field to start in. */
export function Ask({ title, onClose, children }: { title: string; onClose: () => void; children: React.ReactNode }) {
  const box = useRef<HTMLDialogElement>(null), id = useId()
  useEffect(() => { const d = box.current!; if (!d.open) { d.showModal(); d.querySelector<HTMLElement>('[data-first]')?.focus() } return () => d.close() }, [])
  return <dialog ref={box} className="ask" aria-labelledby={id} onCancel={e => { if (e.target === box.current) { e.preventDefault(); onClose() } }} onPointerDown={e => { if (e.target === box.current) onClose() }}><div><h2 id={id}>{title}</h2>{children}</div></dialog>
}
