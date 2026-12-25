'use client'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Admin } from '@/components/Admin'
import { Drop } from '@/components/Drop'
import { Spools } from '@/components/Spools'
import { Sweep, Word } from '@/components/Sweep'
import { Viewer, type ViewerApi } from '@/components/Viewer'
import { colour, colours } from '@/lib/colours'
import { cats, product } from '@/lib/products'
import { inr } from '@/lib/settings'
import { pickFilament, themesFor } from '@/lib/theme'
const why = { Match: 'From the same colour family as the product.', Neighbour: 'A neighbouring colour, so the product glows against it.', Contrast: 'An opposite colour, so the product jumps forward.', Night: 'A dark page, so the lamp looks switched on.' }
type Done = { name: string; price: number; bg: string; ink: string; hex: string; pic: string }
export function NewProduct() {
  const [name, setName] = useState('Gaja'), [price, setPrice] = useState('899'), [id, setId] = useState('mango'), [hex, setHex] = useState(''), [glow, setGlow] = useState(false), [pickAt, setPick] = useState(0), [facts, setFacts] = useState(''), [msg, setMsg] = useState(''), [bad, setBad] = useState(''), [posted, setPosted] = useState<Done[]>([]), [shape, setShape] = useState(false), [mode, setMode] = useState('order')
  const view = useRef<ViewerApi>(null), real = hex || colour(id).hex, live = useRef(real); live.current = real
  const themes = useMemo(() => themesFor(real, posted.map(p => p.bg), { glow }), [real, glow, posted]), t = themes[pickAt] ?? themes[0]
  useEffect(() => { view.current?.colour(real) }, [real]); useEffect(() => { view.current?.lamp(glow) }, [glow]); useEffect(() => setPick(0), [real, glow, posted])
  const load = useCallback(async (list: File[]) => {
    const { isModel, isPhoto, LIMIT, readModel, readPhotoColour, niceName, aboutGrams } = await import('@/lib/three/files.js'), m = list.find(isModel), p = list.find(isPhoto)
    if (!m && !p) return setBad('Use STL, 3MF, OBJ, JPG or PNG.')
    if ((m ?? p)!.size > LIMIT) return setBad('That file is over 80 MB. Export a lighter version.')
    setBad(''); setMsg('Reading your file…'); await new Promise(r => setTimeout(r, 40))
    try {
      let c: string | null = null
      if (m) { const o = await readModel(m); view.current?.show(o.shape, { colour: live.current, lamp: false }); setGlow(false); setName(niceName(m.name)); setFacts(`${o.mm.join(' × ')} mm, about ${aboutGrams(o.grams)} g`); c = o.colour; setShape(true) }
      if (p) c = (await readPhotoColour(p)) ?? c
      if (c) { setHex(c); setMsg(p ? 'Colour taken from your photo.' : 'Colour taken from the model file.') }
      else { const i = pickFilament(colours.map(x => x.hex), posted.map(x => x.hex)); setHex(''); setId(colours[i].id); setMsg(`No colour in this file, so ${colours[i].name} was picked. It is least like your last products.`) }
    } catch { setMsg(''); setBad('That file could not be read. Export it again from your slicer or design app.') }
  }, [posted])
  function post() {
    if (!name.trim()) return setBad('Give the product a name.'); if (!(+price > 0)) return setBad('Add a price.')
    setBad(''); setPosted([{ name: name.trim(), price: +price, bg: t.bg, ink: t.ink, hex: real, pic: view.current?.picture(480, 480) ?? '' }, ...posted]); setMsg(`${name.trim()} is posted. See it below.`)
  }
  return (
    <Admin at="products" title="Add a product">
      <div className="addp">
        <div className="form">
          <Drop onFiles={load} title="Drop a model and a photo" />
          {msg && <p role="status">{msg}</p>}
          <div className="row"><label>Name<input value={name} maxLength={14} onChange={e => setName(e.target.value)} /></label><label>Price, ₹<input inputMode="numeric" value={price} onChange={e => setPrice(e.target.value.replace(/\D/g, '').slice(0, 6))} /></label></div>
          <div className="row"><label>Category<select defaultValue="Desk">{cats.slice(1).map(c => <option key={c}>{c}</option>)}</select></label><label>Making cost, ₹<input inputMode="numeric" placeholder="Worked out from grams and hours" /></label></div>
          <fieldset className="opts"><legend>How do you sell it?</legend>{[['order', 'Print after order'], ['stock', 'Keep in stock'], ['both', 'Both']].map(([k, n]) => <button key={k} type="button" className="opt press" aria-pressed={mode === k} onClick={() => setMode(k)}>{n}</button>)}</fieldset>
          {mode !== 'order' && <label>Pieces in stock<input inputMode="numeric" defaultValue="5" /></label>}
          <label className="tick"><input type="checkbox" checked={glow} onChange={e => setGlow(e.target.checked)} />It lights up</label>
          <Spools value={id} onChange={c => { setHex(''); setId(c) }} legend={hex ? 'From your file, or choose' : 'Filament'} />
          <div><p className="lab">Theme: <b>{t.name}, {pickAt ? 'your choice' : 'picked for you'}</b></p><div className="themes">{themes.map((x, i) => <button key={x.bg} type="button" className="press" aria-pressed={i === pickAt} aria-label={x.name + ' theme'} onClick={() => setPick(i)} style={{ '--b': x.bg, '--i': x.ink, '--f': real } as React.CSSProperties}>Aa<i /></button>)}</div><p className="soft" style={{ marginTop: 10 }}>{why[t.kind]}</p></div>
          <label>Description<textarea placeholder="What it is, what it is for, how big it feels" /></label>
          {bad && <p className="err" role="alert">{bad}</p>}
          <button type="button" className="btn press" onClick={post}>Post to shop</button>
        </div>
        <div className="show" style={{ '--ink': t.ink, '--on': t.onInk, '--word': t.word } as React.CSSProperties}>
          <Sweep bg={t.bg} /><Word as="div" text={name.trim() || 'Product'} />
          <Viewer label={`Preview of ${name}`} onReady={async v => { view.current = v; const { shapeOf } = await import('@/lib/three/kit.js'); v.show(await shapeOf(product('gaja')!), { colour: live.current }); setFacts('Demo model. Drop your own file.') }} onFail={() => setMsg('This device cannot show 3D.')} />
          <strong>{inr(+price)}</strong>{shape && <button type="button" className="btn press" onClick={() => view.current?.turn()}>Tip over</button>}
        </div>
      </div>
      <p className="soft">{facts}</p>
      {posted.length > 0 && <section><h2 style={{ marginBottom: 14 }}>Just posted, preview only</h2><ul className="posted">{posted.map((p, i) => <li key={posted.length - i} style={{ '--b': p.bg, '--i': p.ink } as React.CSSProperties}><b>{p.name}</b>{p.pic && <img src={p.pic} alt="" width={480} height={480} />}<p><b>{inr(p.price)}</b></p></li>)}</ul></section>}
    </Admin>
  )
}
