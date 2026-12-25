'use client'
import { useId, useRef } from 'react'
import { colour, colours, families } from '@/lib/colours'
import { Icon } from './Icon'

/* A few spools up front, every colour one tap away. */
export function Spools({ value, onChange, lead = 5, legend = 'Filament' }: { value: string; onChange: (id: string) => void; lead?: number; legend?: string }) {
  const box = useRef<HTMLDialogElement>(null), id = useId()
  const front = ['mango', 'rani', 'neem', 'neel', 'doodh', 'koyla', 'jamun'].slice(0, lead)
  if (!front.includes(value)) front[front.length - 1] = value
  const one = (c: string, named?: boolean) => (
    <button key={c} type="button" className={named ? 'spool-row press' : 'spool'} style={{ '--c': colour(c).hex } as React.CSSProperties} aria-pressed={c === value} aria-label={colour(c).name}
      onClick={() => { onChange(c); if (named) box.current?.close() }}>{named && <><i className="spool" />{colour(c).name}</>}</button>
  )
  return (
    <fieldset className="spools">
      <legend>{legend}: <b>{colour(value).name}</b></legend>
      {front.map(c => one(c))}
      <button type="button" className="more press" onClick={() => box.current?.showModal()}>All {colours.length}</button>
      <dialog ref={box} className="sheet" aria-labelledby={id} onClick={e => { if (e.target === box.current) box.current?.close() }}>
        <div>
          <header><h2 id={id}>Pick a colour</h2><button type="button" className="round press" aria-label="Close" onClick={() => box.current?.close()}><Icon name="close" /></button></header>
          {families.map(f => <section key={f}><h3>{f}</h3><div>{colours.filter(c => c.family === f).map(c => one(c.id, true))}</div></section>)}
        </div>
      </dialog>
    </fieldset>
  )
}
