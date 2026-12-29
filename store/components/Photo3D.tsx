'use client'
import { useEffect, useRef, useState } from 'react'
import { checkCode, sendCode } from '@/app/account/actions'
import { whyNot, type PhotoState } from '@/lib/solid'
import { startPhoto } from '@/lib/use-photo3d'
import { EmailThenCode } from './CodeForm'
import { Icon } from './Icon'

/* Before a photo becomes 3D: a code to the email, so everybody gets the same share, and a yes to sending the photo out */
export function Photo3D({ photo, s, see, onMade, onMail, onClose }: { photo: { file: File; url?: string }; s: PhotoState; see: () => Promise<void>; onMade: (id: string) => void; onMail: (mail: string) => void; onClose: () => void }) {
  const box = useRef<HTMLDialogElement>(null), [yes, setYes] = useState(false), [err, setErr] = useState(''), [busy, setBusy] = useState(false), lock = useRef(false)
  useEffect(() => { const d = box.current!; if (!d.open) d.showModal() }, [])
  async function start(e: React.FormEvent) {
    e.preventDefault(); if (lock.current) return; if (!yes) return setErr('Tick the box first, so we may send your photo to the 3D maker.')
    lock.current = true; setBusy(true); setErr(''); const r = await startPhoto(photo.file); await see(); lock.current = false; setBusy(false)
    if (r.id) { onMade(r.id); box.current?.close() } else setErr(r.error ?? '')
  }
  return (
    <dialog ref={box} className="sheet into3d" aria-label="Turn your photo into 3D" onClose={onClose} onClick={e => { if (e.target === box.current && !busy) box.current?.close() }}>
      <div>
        <header><span /><button type="button" className="round press" aria-label="Close" onClick={() => box.current?.close()}><Icon name="close" /></button></header>
        {!s.me ? <EmailThenCode title="First, your email" intro="We send you an 8-digit code. That way everybody gets a fair share of free 3D models. Your photo stays with you until the next step." send={sendCode} check={async (m, c) => { const bad = await checkCode(m, c); if (!bad) { onMail(m); await see() } return bad }} />
          : s.no && !busy ? <div className="form centre"><h1>Not right now</h1><p>{whyNot[s.no]}</p><button type="button" className="btn press" onClick={() => box.current?.close()}>Okay</button></div>
          : <form className="form centre" onSubmit={start} noValidate>
            <h1>Turn it into 3D</h1>
            {photo.url && <img className="mine" src={photo.url} alt="Your photo" />}
            <p>An AI looks at your photo and builds the whole shape, also the sides it cannot see. It takes one or two minutes and it is free. One photo a day.</p>
            <p className="soft">Best with one thing, seen from the front, with nothing in front of it.</p>
            <label className="tick"><input type="checkbox" checked={yes} onChange={e => { setYes(e.target.checked); setErr('') }} /><span>I may use this photo, and you may send it to the AI service that makes the shape. No brand or film characters. Children only if I am their parent or have a parent&apos;s yes.</span></label>
            {err && <p className="err" role="alert">{err}</p>}
            <button className="btn press" aria-busy={busy}>{busy ? 'Sending your photo' : 'Make my 3D model'}</button>
            <small>If you do not ask for a price, we delete the photo and the model after 7 days. The model is made for printing with us and cannot be downloaded.</small>
          </form>}
      </div>
    </dialog>
  )
}
