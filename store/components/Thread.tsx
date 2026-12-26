'use client'
import { useRef, useState } from 'react'
import { MOST, lastDay, megs, pieces, type RqFile, type RqNote } from '@/lib/requests'
import { free, pick, sendFiles, type Up } from '@/lib/send-files'
import { inr, settings } from '@/lib/settings'
import { secret } from '@/lib/store'
import { Icon } from './Icon'
import { Picked } from './Picked'
import { timeOf } from '@/lib/when'

const when = (t: string) => timeOf(t, true)
/* what customer and shop wrote to each other. show: how this page draws a file, because each side may open it in its own way */
export const Thread = ({ list, me, show }: { list: RqNote[]; me: 'customer' | 'shop'; show: (f: RqFile) => React.ReactNode }) => (
  <ol className="talk">{list.map(m => <li key={m.id} className={m.by === me ? 'mine' : ''}>
    <p className="by"><b>{m.by === me ? 'You' : m.by === 'shop' ? settings.name : 'Customer'}</b> {when(m.at)}</p>
    {m.quote && <p className={'offer num' + (m.quote.status === 'open' || m.quote.status === 'accepted' ? '' : ' old')}><b>{inr(m.quote.total)}</b> for {pieces(m.quote.qty)}{m.quote.status === 'open' ? `, until ${lastDay(m.quote.ends)}` : m.quote.status === 'accepted' ? ', paid' : ', no longer valid'}</p>}
    {m.say && <p className="said">{m.say}</p>}
    {m.files.length > 0 && <div className="files">{m.files.map(f => <span key={f.id}>{show(f)}</span>)}</div>}
  </li>)}</ol>
)
/* a file that is not a picture, or one that is gone */
export const FileName = ({ f, onOpen, href, plain }: { f: RqFile; onOpen?: () => void; href?: string; plain?: boolean }) => {
  const inside = <><Icon name="file" /><span><b>{f.name}</b><small>{f.gone ? 'Deleted after its time' : plain ? 'Get the 3D file' : megs(f.size)}</small></span></>
  return f.gone ? <span className="filename">{inside}</span> : href ? <a className="filename press" href={href}>{inside}</a> : <button type="button" className="filename press" onClick={onOpen}>{inside}</button>
}
/* files that go with a message or a price. send() uploads what has not arrived yet, and gives back the ids and the secret they went under */
export function useFiles() {
  const [list, setList] = useState<Up[]>([]), [say, setSay] = useState(''), key = useRef(''), now = useRef(list), keep = (l: Up[]) => { now.current = l; setList(l) }
  return {
    list, say, setSay, add: async (f: File[]) => { const [ok, bad] = await pick(f, now.current.length, MOST), room = MOST - now.current.length; free(ok.slice(room)); setSay(bad || (ok.length > room ? `Up to ${MOST} files at once.` : '')); keep([...now.current, ...ok.slice(0, room)]) }, drop: (u: Up) => { free([u]); keep(now.current.filter(x => x !== u)) }, // room: they may have added others meanwhile
    send: async (step: (percent: number) => void) => ({ key: key.current ||= secret(), ids: list.length ? await sendFiles(key.current, list, step) : [] }), again: () => list.forEach(u => delete u.id), clear: () => { free(list); keep([]); key.current = '' },
    why: (x: unknown) => x instanceof Error && x.message.length < 200 && list.length ? x.message : 'We could not reach the shop. Check your internet and press the button again.',
  }
}
export const AddFile = ({ onFiles, photos, children = 'Add a file' }: { onFiles: (f: File[]) => void; photos?: boolean; children?: React.ReactNode }) => <label className="btn line press addfile"><input type="file" className="vh" multiple accept={(photos ? '' : '.stl,.3mf,.obj,') + 'image/png,image/jpeg,image/webp'} onChange={e => { const f = [...(e.target.files ?? [])]; e.target.value = ''; if (f.length) onFiles(f) }} />{children}</label>
/* Writes one message, with files. onSend gives back what went wrong, or nothing. told: what we say when it is sent. While it goes out nothing can be changed, but the keyboard keeps its place */
export function Write({ label, button, hint, told, onSend, children, line }: { label: string; button: string; hint?: string; told: string; onSend: (words: string, files: string[], key: string) => Promise<{ error?: string; files?: true }>; children?: React.ReactNode; line?: boolean }) {
  const [words, setWords] = useState(''), f = useFiles(), [busy, setBusy] = useState(''), [sent, setSent] = useState(false), lock = useRef(false)
  async function send(e: React.FormEvent) {
    e.preventDefault(); if (lock.current) return
    lock.current = true; f.setSay(''); setSent(false); setBusy('Sending')
    try { const { ids, key } = await f.send(p => setBusy(`Sending, ${p}%`)), r = await onSend(words, ids, key); if (r.files) f.again(); if (r.error) f.setSay(r.error); else { f.clear(); setWords(''); setSent(true) } } catch (x) { f.setSay(f.why(x)) }
    lock.current = false; setBusy('')
  }
  return (
    <form className="form write" onSubmit={send} noValidate>
      <label>{label}<textarea value={words} readOnly={!!busy} maxLength={1000} placeholder={hint} onChange={e => { setWords(e.target.value); f.setSay(''); setSent(false) }} /></label>
      {f.list.length > 0 && <div inert={!!busy}><Picked list={f.list} onDrop={f.drop} /></div>}
      {f.say && <p className="err" role="alert">{f.say}</p>}
      <p role="status" className={sent ? 'soft' : 'vh'}>{busy ? 'Sending' : sent ? told : ''}</p>
      <div className="acts"><button className={'btn press' + (line ? ' line' : '')} aria-busy={!!busy}>{busy || button}</button><div style={{ display: 'contents' }} inert={!!busy}><AddFile onFiles={f.add} />{children}</div></div>
    </form>
  )
}
