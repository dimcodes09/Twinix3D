'use client'
import { useCallback, useEffect, useRef, useState } from 'react'
import { Drop } from '@/components/Drop'
import { L } from '@/components/L'
import { Shell } from '@/components/Shell'
import { Spools } from '@/components/Spools'
import { Sweep, Word } from '@/components/Sweep'
import { Viewer, type ViewerApi } from '@/components/Viewer'
import { colour } from '@/lib/colours'
import { filled, firstProblem, okEmail, okPhone } from '@/lib/contact'
import { take as handed } from '@/lib/handoff'
import { themeOf, vars } from '@/lib/products'

const stuff = [
  { id: 'pla', name: 'PLA', say: 'Best for decor, gifts and models' }, { id: 'petg', name: 'PETG', say: 'Stronger, handles sun and water' },
  { id: 'tpu', name: 'TPU', say: 'Bends like rubber' }, { id: 'help', name: 'Not sure', say: 'We will choose for you' },
]
type File3 = { kind: 'model'; name: string; file: string; mm: number[]; grams: number } | { kind: 'photo'; name: string; file: string; url: string }

export function Custom() {
  const [f, setF] = useState<File3 | null>(null), [c, setC] = useState('jamun'), [own, setOwn] = useState(''), [mat, setMat] = useState('pla'), [scale, setScale] = useState(100), [qty, setQty] = useState('1')
  const [msg, setMsg] = useState(''), [err, setErr] = useState(''), [sent, setSent] = useState(''), [busy, setBusy] = useState(false)
  const view = useRef<ViewerApi>(null), waiting = useRef<File[] | null>(null), now = useRef(c), t = themeOf({}, c)

  const load = useCallback(async (list: File[]) => {
    if (!view.current) { waiting.current = list; return }
    const { isModel, isPhoto, LIMIT, readModel, niceName } = await import('@/lib/three/files.js')
    const m = list.find(isModel), p = list.find(isPhoto), one = m ?? p
    if (!one) return setMsg('That file type will not work here. Use STL, 3MF, OBJ, JPG or PNG.')
    if (one.size > LIMIT) return setMsg('That file is over 80 MB. Export a lighter one, or send it to us on WhatsApp.')
    setBusy(true); setMsg('Reading your file…'); await new Promise(r => setTimeout(r, 40))
    try {
      if (m) { const o = await readModel(m); view.current.show(o.shape, { colour: colour(now.current).hex }); setF({ kind: 'model', name: niceName(m.name), file: m.name, mm: o.mm, grams: o.grams }) }
      else { await createImageBitmap(p!); setF({ kind: 'photo', name: niceName(p!.name), file: p!.name, url: URL.createObjectURL(p!) }) }
      setMsg(''); setScale(100)
    } catch { setMsg('That file could not be read. Export it again, or send a photo instead.') }
    setBusy(false)
  }, [])
  useEffect(() => { handed().then(h => { if (h.length) load(h) }) }, [load])
  useEffect(() => { const u = f?.kind === 'photo' ? f.url : ''; return () => { if (u) URL.revokeObjectURL(u) } }, [f])

  const paint = (id: string) => { now.current = id; setC(id); view.current?.colour(colour(id).hex) }
  function send(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault()
    if (!f) return setErr('Add a 3D file or a photo first.')
    const bad = firstProblem(e.currentTarget, { qty: [v => +v >= 1, 'How many do you need?'], name: [filled, 'Add your name.'], phone: [okPhone, 'Add a 10-digit mobile number.'], email: [okEmail, 'Check your email address.'] })
    setErr(bad); if (!bad) { setSent('RQ' + (200 + f.file.length)); scrollTo({ top: 0, behavior: 'smooth' }) }
  }
  const mm = f?.kind === 'model' ? f.mm.map(v => Math.round(v * scale / 100)) : null, tiny = mm && Math.max(...mm) < 15

  return (
    <Shell over tint={vars(t)}>
      <div className="tool" style={vars(t)}>
        <div className="show">
          <Sweep bg={t.bg} />{f && <Word as="div" text={f.name} />}
          <Viewer hide={f?.kind !== 'model'} label={f ? `${f.name} in ${colour(c).name}. Drag to turn it.` : 'Your model will appear here'} onReady={v => { view.current = v; const w = waiting.current; waiting.current = null; if (w) load(w) }} onFail={() => setMsg('This device cannot show 3D. You can still send a photo or message us.')} />
          {f?.kind === 'photo' && <img className="photo" src={f.url} alt="The photo you added" />}
          {!f && <Drop onFiles={load} title={busy ? 'Reading your file…' : 'Drop a 3D file or a photo'} />}
          {f && <div className="fileline"><p>{f.file}</p>{!sent && <div style={{ display: 'flex', gap: 8 }}>{f.kind === 'model' && <button type="button" className="btn line press" onClick={() => view.current?.turn()}>Tip over</button>}<button type="button" className="btn press" onClick={() => { setF(null); setMsg('') }}>Change file</button></div>}</div>}
        </div>
        {sent ? (
          <div className="form" role="status"><h1>We have your request.</h1><p>Your number is <b>{sent}</b>. We check the file, then send you a price and a delivery date. You pay only after you accept the price.</p><p className="note">This is a preview, so nothing was sent.</p><div><button type="button" className="btn press" onClick={() => { setSent(''); setF(null) }}>Send another</button></div><L className="link" href="/shop">Back to the shop</L></div>
        ) : (
          <form className="form" onSubmit={send} noValidate>
            <div><h1>Make your own</h1><p className="soft" style={{ marginTop: 14 }}>No 3D file? A photo or a sketch is enough. We can design it for you.</p></div>
            {msg && <p className={busy ? '' : 'err'} role="status">{msg}</p>}
            {mm && <div className="when"><p><b>{mm.join(' × ')} mm</b>, about {Math.max(1, Math.round((f as { grams: number }).grams * (scale / 100) ** 3))} g of plastic</p><label className="f">Size: {scale}%<input type="range" min={25} max={300} step={5} value={scale} onChange={e => setScale(+e.target.value)} style={{ padding: 0, border: 0, accentColor: '#1c1420', height: 28 }} /></label>{tiny && <p className="err">That is very small. If your file was drawn in centimetres or inches, tell us in the notes.</p>}</div>}
            <Spools value={c} onChange={paint} legend="Colour" />
            <label>Need an exact match?<input name="match" value={own} onChange={e => setOwn(e.target.value)} placeholder="Brand colour, hex code or paint name" /></label>
            <fieldset className="opts"><legend>Material</legend>{stuff.map(s => <button key={s.id} type="button" className="opt press" aria-pressed={mat === s.id} onClick={() => setMat(s.id)}>{s.name}<small>{s.say}</small></button>)}</fieldset>
            <div className="row"><label>How many?<input name="qty" inputMode="numeric" value={qty} onChange={e => setQty(e.target.value.replace(/\D/g, '').slice(0, 5))} /></label><label>Needed by<input name="by" type="date" /></label></div>
            {+qty >= 20 && <p className="note">20 or more gets our bulk price.</p>}
            <label>Notes<textarea name="notes" placeholder="What is it for? Any size that must be exact?" /></label>
            <label>Your name<input name="name" autoComplete="name" /></label>
            <div className="row"><label>Mobile<input name="phone" type="tel" autoComplete="tel" placeholder="98765 43210" /></label><label>Email<input name="email" type="email" autoComplete="email" autoCapitalize="none" /></label></div>
            {err && <p className="err" role="alert">{err}</p>}
            <button className="btn press" style={{ '--ink': '#1c1420', '--on': '#fff' } as React.CSSProperties}>Ask for a price</button>
            <small>Your file stays private and is used only for your order. Please send only designs you are allowed to print.</small>
          </form>
        )}
      </div>
    </Shell>
  )
}
