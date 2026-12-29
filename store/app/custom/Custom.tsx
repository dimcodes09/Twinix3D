'use client'
import { useCallback, useEffect, useRef, useState } from 'react'
import { sendRequest, type Asked } from '@/app/request/actions'
import { dayRule, gstinRule, nameRule, pinRule } from '@/components/Address'
import { Drop } from '@/components/Drop'
import { Hush, useBack, Wrong } from '@/components/Form'
import { useGo } from '@/components/L'
import { Photo3D } from '@/components/Photo3D'
import { Picked } from '@/components/Picked'
import { Robot, type RobotApi } from '@/components/Robot'
import { Shell } from '@/components/Shell'
import { Spin, type SpinApi } from '@/components/Spin'
import { Spools } from '@/components/Spools'
import { Sweep, Word } from '@/components/Sweep'
import { Viewer, type ViewerApi } from '@/components/Viewer'
import { colour } from '@/lib/colours'
import { firstProblem, okEmail, okPhone } from '@/lib/contact'
import { fillIn, NET } from '@/lib/fill-in'
import { take as handed } from '@/lib/handoff'
import { materials } from '@/lib/materials'
import { themeOf, vars } from '@/lib/products'
import { MOST } from '@/lib/requests'
import { free, isModel, pick, sendFiles, type Up } from '@/lib/send-files'
import { onlyIn, settings } from '@/lib/settings'
import { going, gramsAt, LARGE, SMALL, sizeAt, type Made } from '@/lib/solid'
import { keepAsk, secret } from '@/lib/store'
import { photoAgain, usePhoto3d } from '@/lib/use-photo3d'

const stuff = [
  ...materials.map(({ id, name, say }) => ({ id: id as string, name, say })), { id: 'help', name: 'Not sure', say: 'We will choose for you' },
]
type Item = Up & { name: string; shape?: unknown; mm?: number[]; grams?: number }

export function Custom() {
  const [list, setList] = useState<Item[]>([]), [on, setOn] = useState<Item | null>(null), [c, setC] = useState('jamun'), [mat, setMat] = useState('pla'), [scale, setScale] = useState(100), [qty, setQty] = useState('1')
  const [msg, setMsg] = useState(''), [err, setErr] = useState(''), [before, setBefore] = useState(''), [busy, setBusy] = useState(false), [sending, setSending] = useState(''), [none, setNone] = useState(false), button = useBack(!!sending)
  const view = useRef<ViewerApi>(null), waiting = useRef<File[] | null>(null), flat = useRef(false), now = useRef(c), all = useRef(list), form = useRef<HTMLFormElement>(null), key = useRef(''), lock = useRef(false), robot = useRef<RobotApi>(null), reading = useRef(Promise.resolve()), turns = useRef(0), shot = useRef<{ of: Item; c: string; up: Up } | null>(null), spin = useRef<SpinApi | null>(null), go = useGo(), t = themeOf({}, c), home = onlyIn(settings)
  const keep = (l: Item[]) => { all.current = l; setList(l) }
  /* a photo that is being turned into 3D, or has been. The model stays on the server, this page only knows its measures */
  const { s: ai, see } = usePhoto3d(), [asking, setAsking] = useState(false), [made, setMade] = useState<{ of: Item; id: string } | null>(null), [tall, setTall] = useState(100), [flop, setFlop] = useState(false)
  const now3d = made && list.includes(made.of) ? ai?.models.find(m => m.id === made.id) : undefined, solid = now3d?.status === 'ready' && now3d.box ? now3d as Made & { box: number[] } : undefined, earlier = !made && !list.length && ai?.open ? ai.models.find(m => m.status !== 'failed') : undefined
  const main = list.find(i => i.shape) ?? (solid && made!.of) ?? list[0], isSolid = !!solid && main === made!.of // the one that names the request, and whose size counts
  const solids = list.filter(i => i.shape).length

  const show = useCallback((i: Item | null) => { setOn(i); if (i?.shape) view.current?.show(i.shape, { colour: colour(now.current).hex }) }, [])
  const read = useCallback(async (files: File[]) => {
    await new Promise(r => setTimeout(r, 40))
    const { readModel, niceName } = await import('@/lib/three/files.js'); let [ok, say] = await pick(files, all.current.length, MOST); const got: Item[] = []
    for (const u of ok) try {
      if (isModel(u.file)) { const o = await readModel(u.file); got.push({ ...u, name: niceName(u.file.name), shape: o.shape, mm: o.mm, grams: o.grams }) } else got.push({ ...u, name: niceName(u.file.name) })
    } catch { say = `${say} ${u.file.name} could not be read. Export it again, or send a photo instead.`.trim() }
    if (got.length) { const none = !all.current.length; keep([...all.current, ...got]); if (none || got.some(i => i.shape)) show(got.find(i => i.shape) ?? got[0]) }
    setMsg(say); setErr('')
  }, [show])
  /* one after the other, also when they add more before the first is read */
  const load = useCallback((files: File[]) => {
    setBusy(true); setNone(false); setMsg('Reading your file')
    if (!view.current && !flat.current && files.some(isModel)) { waiting.current = [...waiting.current ?? [], ...files]; return }
    const n = ++turns.current; reading.current = reading.current.then(() => read(files)).catch(() => setMsg('That did not work. Add the file once more.')).then(() => { if (n === turns.current) setBusy(false) })
  }, [read])
  useEffect(() => { handed().then(h => { if (h.length) load(h) }); const n = location.hash.slice(1); if (/^\d{1,5}$/.test(n) && +n) setQty(n); fillIn(form.current) }, [load])
  useEffect(() => () => free(all.current), [])

  const paint = (id: string) => { now.current = id; setC(id); view.current?.colour(colour(id).hex) }
  function drop(u: Up) { free([u]); const left = all.current.filter(i => i !== u); keep(left); if (made?.of === u) { setMade(null); spin.current = null } if (on === u) show(left.find(i => i.shape) ?? left[0] ?? null) }
  /* a model from another day, with the photo it was made from */
  async function back(m: Made) {
    setBusy(true); setMsg('Opening your 3D model'); const f = await photoAgain(m), [ok] = f ? await pick([f], 0, MOST) : [[]]; setBusy(false); setMsg(ok.length ? '' : 'It could not be opened. Check your internet and try again.'); if (!ok.length || all.current.length) return
    const { niceName } = await import('@/lib/three/files.js'), i: Item = { ...ok[0], name: niceName(m.name) }; keep([i]); setMade({ of: i, id: m.id }); show(i)
  }
  const mm = isSolid ? sizeAt(solid.box, tall) : main?.mm?.map(v => Math.max(1, Math.round(v * scale / 100))), grams = isSolid ? gramsAt(solid, tall) : main?.grams ? Math.max(1, Math.round(main.grams * (scale / 100) ** 3)) : null, tiny = mm && Math.max(...mm) < 15
  /* The 3D file as they see it now, so the price is for what they mean. The same picture is not sent twice, or a second press would look like another request */
  async function look(): Promise<Up | undefined> {
    if (!(isSolid ? !flop : main?.shape && view.current)) return; if (shot.current?.of === main && shot.current.c === c) return shot.current.up
    try { if (on !== main) show(main); for (let i = 0; isSolid && !spin.current && i < 40; i++) await new Promise(r => setTimeout(r, 100)) /* its pictures load again after another file was shown */; const b = await (await fetch(isSolid ? spin.current!.picture() : view.current!.picture(1000, 1000))).blob(); if (b.size <= 100 || b.size >= 3e6) return; const up = { file: new File([b], 'look', { type: b.type }) }; shot.current = { of: main, c, up }; return up } catch { return }
  }
  async function send(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault(); if (lock.current) return; const f = e.currentTarget
    if (busy) return setErr('We are still reading your file. Press the button again in a moment.')
    if (going(now3d)) return setErr('Your 3D model is almost there. Wait for it, or take the photo off the list and add it again to send it as it is.')
    if (!list.length) { scrollTo({ top: 0, behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth' }); document.querySelector<HTMLElement>('.show .dropbox input')?.focus({ preventScroll: true }); setErr(''); return setNone(true) }
    const bad = firstProblem(f, { qty: [v => +v >= 1, 'How many do you need?'], by: dayRule(f), name: nameRule(f), pin: pinRule(f, home), phone: [okPhone, 'Add a 10-digit mobile number.'], email: [okEmail, 'Check your email address.'], gstin: gstinRule })
    setErr(bad); setBefore(''); if (bad) return
    lock.current = true; setSending('Sending your files'); key.current ||= secret()
    const d = new FormData(f), v = (k: string) => String(d.get(k) ?? '')
    try {
      const files = await sendFiles(key.current, list, p => setSending(`Sending your files, ${p}%`), await look()); setSending('Sending')
      const r = await sendRequest({ key: key.current, robot: await robot.current?.token() ?? '', files, slug: '', title: main.name, colour: c, exact: v('match'), mat, size: 0, sizeName: mm ? `${mm.join(' × ')} mm` : v('tall'), scale: mm && !isSolid ? scale : 100, grams, ...(solid && { solid: solid.id, tall }), qty: +qty, by: v('by'), notes: v('notes'), name: v('name'), phone: v('phone'), email: v('email'), pin: v('pin'), company: v('company'), gstin: v('gstin') }).catch((): Asked => ({ error: NET }))
      if (r.files) { list.forEach(u => delete u.id); shot.current = null }
      if (r.solid) { setMade(null); see() }
      if (r.no) { keepAsk(r.no, key.current); const at = `/request#${r.no}.${key.current}`; if (!r.changed) return go(at); setBefore(at) } else setErr(r.error ?? NET)
    } catch (x) { setErr(x instanceof Error && x.message.length < 200 ? x.message : NET) }
    lock.current = false; setSending('')
  }

  return (
    <Shell over tint={vars(t)}>
      <div className="tool" style={vars(t)}>
        <div className="show">
          <Sweep bg={t.bg} />{on && <Word as="div" text={on.name} />}
          <Viewer hide={!on?.shape} label={on ? `${on.name} in ${colour(c).name}. Drag to turn it.` : 'Your model will appear here'} onReady={v => { view.current = v; const w = waiting.current; waiting.current = null; if (w) load(w) }} onFail={() => { flat.current = true; setMsg('This device cannot show 3D. You can still send your file.'); const w = waiting.current; waiting.current = null; if (w) load(w) }} />
          {on?.url && (solid && on === made?.of && !flop ? <Spin src={`/custom/photo?id=${solid.id}`} hex={colour(c).hex} label={`${on.name} in ${colour(c).name}. Drag, or use the arrow keys, to turn it.`} onReady={a => { spin.current = a }} onGone={() => { spin.current = null }} onFail={() => setFlop(true)} /> : <><img className="photo" src={on.url} alt="The photo you added" />{going(now3d) && on === made?.of && <i className="layer" />}</>)}
          {!on && <Drop onFiles={load} title={busy ? 'Reading your file' : 'Drop a 3D file or a photo'} small={`STL, 3MF, OBJ, JPG or PNG. Up to ${MOST} files, 50 MB each`} bad={none ? 'Add a 3D file or a photo first.' : ''} />}
          {on && <div className="fileline"><p role="status">{on !== made?.of || !now3d ? on.file.name : now3d.status === 'failed' ? 'The AI could not make this one. Send us the photo as it is, and we make the model for you.' : solid ? flop ? 'Your model is ready, but its pictures did not load. Load the page again.' : 'Drag to turn it' : <><b>{now3d.status === 'waiting' && now3d.ahead ? `${now3d.ahead} before you` : now3d.status === 'drawing' ? 'Almost there' : 'Making your 3D model'}</b><br />One or two minutes. You can fill in the form meanwhile.</>}</p>{!sending && !busy && ai?.open && on.url && (!made || now3d?.status === 'failed') && <button type="button" className="btn press" onClick={() => setAsking(true)}>Turn it into 3D</button>}{!sending && on.shape != null && <button type="button" className="btn press" onClick={() => { shot.current = null; view.current?.turn() }}>Tip over</button>}</div>}
        </div>
        <Hush say={sending} /><Robot what="request" ref={robot} />
        {asking && ai && on?.url && <Photo3D photo={on} s={ai} see={see} onMade={id => { setFlop(false); spin.current = null; setMade({ of: on, id }) }} onMail={m => { const f = form.current?.elements.namedItem('email'); if (f instanceof HTMLInputElement && !f.value) f.value = m }} onClose={() => setAsking(false)} />}
        <form className="form" ref={form} onSubmit={send} onChange={() => err && setErr('')} noValidate inert={!!sending}>
          <div><h1>Make your own</h1><p className="soft" style={{ marginTop: 14 }}>No 3D file? A photo or a sketch is enough. {ai?.open ? 'Turn it into a 3D model right here, or let us design it for you.' : 'We can design it for you.'}</p></div>
          {earlier && !busy && <p className="note">{going(earlier) ? 'We are still making your 3D model.' : 'Your 3D model from before is still here.'} <button type="button" className="link" onClick={() => back(earlier)}>Show it</button></p>}
          {ai?.practice && now3d && <p className="note">Practice only: every photo becomes the same vase on this computer.</p>}
          {list.length > 0 && <div className="stackform"><p className="lab" style={{ margin: 0 }}>Your files</p><Picked list={list} at={on ?? undefined} onShow={u => show(u as Item)} onDrop={drop} />{list.length < MOST && <label className="link addfile">Add another file<input type="file" className="vh" multiple accept=".stl,.3mf,.obj,image/png,image/jpeg,image/webp" onChange={e => { const f = [...(e.target.files ?? [])]; e.target.value = ''; if (f.length) load(f) }} /></label>}</div>}
          {msg && <p className={busy ? '' : 'err'} role="status">{msg}</p>}
          {solid && <div className="when"><p><b>{sizeAt(solid.box, tall).join(' × ')} mm</b>, about {gramsAt(solid, tall)} g of plastic</p><label className="f">Longest side: {tall / 10} cm<input type="range" min={SMALL} max={LARGE} step={5} value={tall} onChange={e => setTall(+e.target.value)} style={{ padding: 0, border: 0, accentColor: '#1c1420', height: 28 }} /></label><p>We look at every model and mend it if needed before we send a price. Fine parts can come out simpler than on the photo.</p></div>}
          {mm && !isSolid && <div className="when">{solids > 1 && <p style={{ overflowWrap: 'anywhere' }}>{main.file.name}</p>}<p><b>{mm.join(' × ')} mm</b>, about {grams} g of plastic</p><label className="f">Size: {scale}%<input type="range" min={25} max={300} step={5} value={scale} onChange={e => setScale(+e.target.value)} style={{ padding: 0, border: 0, accentColor: '#1c1420', height: 28 }} /></label>{tiny && <p className="err">That is very small. If your file was drawn in centimetres or inches, tell us in the notes.</p>}{solids > 1 && <p>Your other 3D files are made in the size they have. If you want another size, write it in the notes.</p>}</div>}
          {!mm && <label>How big should it be?<input name="tall" maxLength={60} placeholder="Like 10 cm tall" /></label>}
          <Spools value={c} onChange={paint} legend="Colour" />
          <label>Need an exact match?<input name="match" maxLength={80} placeholder="Brand colour, hex code or paint name" /></label>
          <fieldset className="opts"><legend>Material</legend>{stuff.map(s => <button key={s.id} type="button" className="opt press" aria-pressed={mat === s.id} onClick={() => setMat(s.id)}>{s.name}<small>{s.say}</small></button>)}</fieldset>
          <div className="row"><label>How many?<input name="qty" inputMode="numeric" value={qty} onChange={e => setQty(e.target.value.replace(/\D/g, '').slice(0, 5))} /></label><label>Needed by<input name="by" type="date" /></label></div>
          {+qty >= 20 && <p className="note">20 or more gets our bulk price.</p>}
          <label>Notes<textarea name="notes" maxLength={2000} placeholder="What is it for? Any size that must be exact?" /></label>
          <div className="row"><label>Your name<input name="name" autoComplete="name" maxLength={80} /></label><label>Delivery pincode<input name="pin" inputMode="numeric" maxLength={6} autoComplete="postal-code" /></label></div>
          <div className="row"><label>Mobile<input name="phone" type="tel" autoComplete="tel" placeholder="98765 43210" /></label><label>Email<input name="email" type="email" autoComplete="email" autoCapitalize="none" maxLength={254} /></label></div>
          {+qty >= 20 && <label>Company<input name="company" autoComplete="organization" maxLength={100} placeholder="Only if it is for one" /></label>}
          {+qty >= 20 && settings.gstin && <label>GSTIN<input name="gstin" maxLength={15} autoCapitalize="characters" placeholder="Only for a business invoice" /></label>}
          {before && <p className="note" role="alert">Your first press did reach us, so we did not make a second request. What you changed since is not in it: <a className="link" href={before}>open {before.slice(9).split('.')[0]}</a> and write it there.</p>}
          <Wrong say={err} />
          <button className="btn press" ref={button} aria-busy={!!sending}>{sending || 'Ask for a price'}</button>
          <small>{home && `For now we deliver inside ${home} only. `}Your files stay private and are used only for your order. We delete them when nothing has happened in your request for 90 days. Please send only designs you are allowed to print.</small>
        </form>
      </div>
    </Shell>
  )
}
