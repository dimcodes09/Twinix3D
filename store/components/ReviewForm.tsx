'use client'
import { useEffect, useId, useRef, useState } from 'react'
import { sendReview } from '@/app/order/actions'
import type { OrderLine, Said } from '@/lib/orders'
import { Stars } from './Stars'
const words = ['', 'Bad', 'Not great', 'Okay', 'Good', 'Love it'], state = { waiting: 'Thank you. It shows in the shop after we have read it.', shown: 'It is in the shop. Thank you.', hidden: 'We do not show this one in the shop. You can change it.' }
export function ReviewForm({ no, secret, line, said, by }: { no: string; secret?: string; line: OrderLine; said?: Said; by: string }) {
  const [mine, setMine] = useState(said), [open, setOpen] = useState(!said), [stars, setStars] = useState(said?.stars ?? 0), [say, setSay] = useState(said?.say ?? ''), [err, setErr] = useState(''), [busy, setBusy] = useState(false), id = useId()
  const box = useRef<HTMLDivElement & HTMLFormElement>(null), turned = useRef(false), turn = (o: boolean) => { turned.current = true; setOpen(o) }
  useEffect(() => { if (turned.current) box.current?.focus() }, [open]) // the button they pressed is gone, so the keyboard goes on from here
  if (!open && mine) return <div className="mine" ref={box} tabIndex={-1}><p><b>{line.name}</b></p><Stars n={mine.stars} />{mine.say && <p className="said">{mine.say}</p>}<p className="soft" role="status">{state[mine.status]} <button type="button" className="link" onClick={() => turn(true)}>Change it</button></p></div>
  return (
    <form className="form mine" ref={box} tabIndex={-1} aria-label={`Review of ${line.name}`} noValidate onSubmit={async e => {
      e.preventDefault(); if (busy) return; if (!stars) return setErr('Choose 1 to 5 stars.')
      setBusy(true); setErr(''); const bad = await sendReview(no, secret, line.slug, stars, say).catch(() => 'We could not reach the shop. Check your internet and try again.'); setBusy(false)
      if (bad) return setErr(bad); setMine({ slug: line.slug, stars, say: say.trim(), status: mine && mine.stars === stars && mine.say === say.trim() ? mine.status : 'waiting' }); turn(false)
    }}>
      <fieldset className="rate"><legend>How is <b>{line.name}</b>?</legend>{[1, 2, 3, 4, 5].map(n => <label key={n} className={n <= stars ? 'on' : ''}><input type="radio" name={'stars' + id} className="vh" checked={stars === n} onChange={() => { setStars(n); setErr('') }} /><span aria-hidden="true">★</span><span className="vh">{n} of 5, {words[n].toLowerCase()}</span></label>)}<span className="soft" aria-hidden="true">{words[stars]}</span></fieldset>
      <label>Your words, if you like<textarea value={say} maxLength={1000} placeholder="How does it look at home?" onChange={e => setSay(e.target.value)} /></label>
      {err && <p className="err" role="alert">{err}</p>}
      <div className="pair" style={{ justifyContent: 'start', alignItems: 'center' }}><button className="btn press" aria-busy={busy}>{busy ? 'Sending' : 'Send review'}</button><span className="soft">Shown as {by}</span></div>
    </form>
  )
}
