'use client'
import { useEffect, useMemo, useRef, useState } from 'react'
import { Admin } from '@/components/Admin'
import { Drop } from '@/components/Drop'
import { Icon } from '@/components/Icon'
import { L } from '@/components/L'
import { Spools } from '@/components/Spools'
import { Sweep, Word } from '@/components/Sweep'
import { Viewer, type ViewerApi } from '@/components/Viewer'
import { colour, colours } from '@/lib/colours'
import type { Rates } from '@/lib/books'
import { costOf, problem, type Draft } from '@/lib/draft'
import { materials, type MatId } from '@/lib/materials'
import { cats, products, themeOf, type Product } from '@/lib/products'
import { inr, settings } from '@/lib/settings'
import { nearest, pickFilament, themesFor, type Theme } from '@/lib/theme'
import { blobOf, put, shrink } from '@/lib/upload'
import { saveProduct } from './actions'

const why = { Match: 'From the same colour family as the product.', Neighbour: 'A neighbouring colour, so the product glows against it.', Contrast: 'An opposite colour, so the product jumps forward.', Night: 'A dark page, so the lamp looks switched on.' }
export type Saved = { live: boolean; seen: string; own: { cost: number | null; hsn: string | null; gst: number | null; asks: boolean; original: string | null; original_name: string | null } | null }
type Photo = { url: string; at?: string; file?: Blob } // at = already saved
type Row = { key: number }
type SizeRow = Row & { name: string; cm: string; add: string }
type StockRow = Row & { colour: string; size: number; mat: MatId; qty: string } // size = key of a SizeRow
let count = 0
const key = () => ++count, digits = (v: string, n = 6) => v.replace(/\D/g, '').slice(0, n), decimal = (v: string) => v.replace(',', '.').replace(/[^\d.]/g, '').slice(0, 5), num = (v: string) => v.trim() === '' ? 0 : Number(v)

/* rates = null: a product helper is typing. They see no costs, and what they send waits for the owner */
export function Editor({ id, old, rates }: { id: string; old?: Product & Saved; rates: Rates | null }) {
  const helper = !rates
  const [f, setF] = useState(() => ({ name: old?.name ?? '', what: old?.what ?? '', about: old?.about ?? '', price: old ? String(old.price) : '', was: old?.was ? String(old.was) : '', cat: old?.cat ?? '', cost: old?.own?.cost != null ? String(old.own.cost) : '', hsn: old?.own?.hsn ?? '', gst: old?.own?.gst != null ? String(old.own.gst) : '', grams: old ? String(old.grams) : '', hours: old ? String(old.hours) : '', days: old ? String(old.days) : '3', tag: old?.tag ?? (old ? '' : 'New'), hero: old?.hero ?? false, light: old?.light ?? false, plant: old?.plant ?? false }))
  const [sizes, setSizes] = useState<SizeRow[]>(() => (old?.sizes ?? [{ name: 'Regular', mm: 0, add: 0 }]).map(s => ({ key: key(), name: s.name, cm: s.mm ? String(s.mm / 10) : '', add: s.add ? String(s.add) : '' })))
  const [mats, setMats] = useState<Partial<Record<MatId, string>>>(() => Object.fromEntries((old?.mats ?? [{ id: 'pla' as MatId, add: 0 }]).map(m => [m.id, m.add ? String(m.add) : ''])))
  const [mode, setMode] = useState(!old || (old.toOrder && !old.ready.length) ? 'order' : old.toOrder ? 'both' : 'stock'), [stock, setStock] = useState<StockRow[]>(() => (old?.ready ?? []).map(r => ({ key: key(), colour: r.colour, size: sizes[r.size]?.key ?? 0, mat: r.mat, qty: String(r.qty) }))), [stockTouched, touch] = useState(false)
  const [id2, setColour] = useState(old?.colour ?? 'mango'), [hex, setHex] = useState(''), [pick, setPick] = useState(0), [themeTouched, touchTheme] = useState(false)
  const [photos, setPhotos] = useState<Photo[]>(() => (old?.photos ?? []).map(at => ({ at, url: at + '.webp' }))), [solid, setSolid] = useState(!!(old?.model || old?.form)), [model, setModel] = useState<File | null>(null), [mm, setMm] = useState<number[] | null>(null), [turned, setTurned] = useState(false), [cover, setCover] = useState(!(old?.model || old?.form))
  const [msg, setMsg] = useState(''), [bad, setBad] = useState(''), [busy, setBusy] = useState(false), [done, setDone] = useState<{ slug: string; live: boolean } | null>(null), [dirty, setDirty] = useState(false)
  const view = useRef<ViewerApi>(null), real = hex || colour(id2).hex, live = useRef({ real, light: f.light, plant: f.plant }); live.current = { real, light: f.light, plant: f.plant }

  /* themes: the one this product already wears comes first */
  const recent = useMemo(() => products().filter(p => p.id !== id).slice(0, 4).map(p => themeOf(p, p.colour).bg), [id]), same = !!old && !hex && id2 === old.colour && f.light === old.light
  const themes = useMemo(() => { const l = themesFor(real, recent, { glow: f.light }), mine = same ? old!.theme ?? themeOf(old!, old!.colour) : null; return mine ? [mine, ...l.filter(t => t.bg !== mine.bg)].slice(0, 4) : l }, [real, f.light, recent, same, old]), t: Theme = themes[pick] ?? themes[0]
  useEffect(() => { view.current?.colour(real) }, [real]); useEffect(() => { view.current?.lamp(f.light) }, [f.light]); useEffect(() => setPick(0), [real, f.light])
  useEffect(() => { if (!dirty || done) return; const stop = (e: BeforeUnloadEvent) => e.preventDefault(); addEventListener('beforeunload', stop); return () => removeEventListener('beforeunload', stop) }, [dirty, done])
  const urls = useRef<string[]>([]); useEffect(() => () => urls.current.forEach(u => URL.revokeObjectURL(u)), [])

  const set = (o: Partial<typeof f>) => { setF(x => ({ ...x, ...o })); setDirty(true); setBad('') }
  const paint = (hx: string | null, from: string) => {
    if (hx) { const i = nearest(hx, colours.map(c => c.hex)); setHex(hx); setColour(colours[i].id); return `Colour taken from your ${from}. The closest filament is ${colours[i].name}.` }
    const i = pickFilament(colours.map(c => c.hex), products().slice(0, 4).map(p => colour(p.colour).hex)); setHex(''); setColour(colours[i].id); return `No colour in this file, so ${colours[i].name} was picked. It is least like your last products.`
  }
  async function load(list: File[]) {
    setBad(''); const { isModel, isPhoto, LIMIT, readModel, readPhotoColour, niceName, aboutGrams } = await import('@/lib/three/files.js'), m = list.find(isModel), pics = list.filter(isPhoto), first = !old && !solid && !photos.length
    if (!m && !pics.length) return setBad(list.some(x => /\.hei[cf]$/i.test(x.name)) ? 'iPhone HEIC photos do not open here. Share the photo as JPG and try again.' : 'Use STL, 3MF, OBJ, JPG, PNG or WebP files.')
    if ([m, ...pics].some(x => x && x.size > LIMIT)) return setBad('That file is over 50 MB. Export a lighter version.')
    if (photos.length + pics.length > 8) return setBad('Up to 8 photos.')
    setBusy(true); setMsg(m ? 'Reading your 3D file…' : 'Reading your photo…'); await new Promise(r => setTimeout(r, 40))
    try {
      let hx: string | null = null, from = 'model file'
      if (m) {
        if (!view.current) throw Error('This device cannot show 3D, so it cannot prepare a 3D file. Use a computer, or add photos.')
        const o = await readModel(m).catch(() => { throw Error('That 3D file could not be read. Export it again from your slicer or design app.') })
        view.current.show(o.shape, { colour: live.current.real, lamp: live.current.light, leaves: live.current.plant }); setSolid(true); setCover(false); setModel(m); setTurned(false); setMm(o.mm); hx = o.colour
        const g = Math.max(1, Math.round(aboutGrams(o.grams))); set({ ...(f.name ? {} : { name: niceName(m.name) }), grams: String(g), hours: String(Math.max(.5, Math.round(g / 12 * 2) / 2)) })
        if (!sizes[0]?.cm) setSizes(s => s.map((x, i) => i ? x : { ...x, cm: String(Math.max(5, o.mm[2]) / 10) }))
      }
      if (pics.length) {
        const ok: Photo[] = [], failed: string[] = []
        for (const p of pics) try { const b = await shrink(p), url = URL.createObjectURL(b); urls.current.push(url); ok.push({ url, file: b }) } catch { failed.push(p.name) }
        if (ok.length) { setPhotos(l => [...l, ...ok]); hx = (await readPhotoColour(ok[0].file as File).catch(() => null)) ?? hx; from = 'photo'; if (!f.name && !m) set({ name: niceName(pics[0].name) }) }
        if (failed.length) setBad(`${failed.join(', ')} could not be read as a photo.`)
        if (!ok.length && !m) { setMsg(''); setBusy(false); return }
      }
      setDirty(true); setMsg(first || (m && !old) ? paint(hx, from) : m ? '3D file replaced. Save to use it in the shop.' : 'Photo added.')
    } catch (e) { setMsg(''); setBad((e as Error).message) }
    setBusy(false)
  }
  const tip = () => { view.current?.turn(); setTurned(true); if (mm) { const n = [mm[0], mm[2], mm[1]]; setMm(n); setSizes(s => s.map((x, i) => i || num(x.cm) * 10 !== mm[2] ? x : { ...x, cm: String(Math.max(5, n[2]) / 10) })) } setDirty(true) }
  const drop3d = () => { setSolid(false); setModel(null); setMm(null); setTurned(false); setCover(true); setDirty(true) }
  const addStock = () => { const has = stock.at(-1); setStock([...stock, { key: key(), colour: has ? colours.find(c => !stock.some(s => s.colour === c.id))?.id ?? id2 : id2, size: sizes[0]?.key ?? 0, mat: (Object.keys(mats)[0] ?? 'pla') as MatId, qty: '1' }]); touch(true); setDirty(true) }
  const row = (k: number, o: Partial<StockRow>) => { setStock(stock.map(s => s.key === k ? { ...s, ...o } : s)); touch(true); setDirty(true) }

  function draft(shown: boolean): Draft {
    const cm = (v: string) => Math.round(num(v) * 10), chosen = materials.filter(m => m.id in mats), shape = solid
    return {
      id, seen: old?.seen ?? null, live: shown, name: f.name.trim(), what: f.what.trim(), about: f.about.trim(), cat: f.cat.trim(), price: num(f.price), was: f.was ? num(f.was) : null, tag: (f.tag || null) as Product['tag'], hero: f.hero, toOrder: mode !== 'stock', days: num(f.days) || (mode === 'stock' ? 1 : 0), grams: num(f.grams), hours: num(f.hours),
      colour: id2, light: f.light, plant: f.plant && shape, cost: f.cost ? num(f.cost) : null, hsn: f.hsn || null, gst: f.gst ? num(f.gst) : null, sizes: sizes.map(s => ({ name: s.name.trim(), mm: cm(s.cm), add: num(s.add) })), mats: chosen.map(m => ({ id: m.id, add: num(mats[m.id]!) })),
      theme: old && same && pick === 0 && !themeTouched ? old.theme : t, shot: shape ? old?.shot ?? 'new' : null, model: shape ? old?.model ?? null : null, photos: photos.map(p => p.at ?? 'new'), share: old?.share ?? null, original: shape ? old?.own?.original ?? null : null, originalName: shape ? old?.own?.original_name ?? null : null,
      ready: mode === 'order' ? (old?.ready.length ? [] : null) : old && !stockTouched && JSON.stringify(sizes.map(s => s.name)) === JSON.stringify(old.sizes.map(s => s.name)) && old.mats.every(m => m.id in mats) ? null : stock.map(s => ({ colour: s.colour, size: sizes.findIndex(z => z.key === s.size), mat: s.mat, qty: num(s.qty) })),
    }
  }
  async function save(shown: boolean) {
    const d = draft(shown), wrong = problem(d, helper) || (mode === 'stock' && !stock.length ? 'Add the pieces you have in stock, or choose “Print after order”.' : ''); if (wrong) return setBad(wrong)
    setBad(''); setBusy(true); const tag = () => crypto.randomUUID().slice(0, 8), home = `p/${id}/`
    try {
      if (solid && (model || turned || f.plant !== (old?.plant ?? false))) {
        const v = view.current; if (!v?.shape()) throw Error('The 3D view is not ready yet. Wait a moment and try again.')
        setMsg('Taking product pictures…'); await new Promise(r => setTimeout(r, 40))
        const s = v.shots(), n = `${home}shot-${tag()}`, all: Promise<void>[] = [blobOf(s.shot).then(b => put('shop', n + '.webp', b)), blobOf(s.shine).then(b => put('shop', n + '-shine.webp', b))]; if (s.leaves) all.push(blobOf(s.leaves).then(b => put('shop', n + '-leaves.webp', b)))
        await Promise.all(all); d.shot = '/files/' + n
        if (model || turned || old?.form) { // the built-in sample shapes become a normal model file
          setMsg('Making a light copy of the 3D model…'); await new Promise(r => setTimeout(r, 40))
          const { pack } = await import('@/lib/three/pack.js'), g = v.shape(), m = `${home}model-${tag()}`
          await put('shop', m + '.bin', new Blob([await pack(g, 90000) as BlobPart])); await put('shop', m + '-lite.bin', new Blob([await pack(g, 22000) as BlobPart])); d.model = '/files/' + m
        }
        if (model) { setMsg('Saving your original file…'); const o = `${home}original-${tag()}`; await put('originals', o, model); d.original = o; d.originalName = model.name }
      }
      const fresh = photos.filter(p => !p.at); if (fresh.length) setMsg('Saving photos…')
      const at = new Map<Photo, string>(); for (const p of fresh) { const n = `${home}photo-${tag()}`; await put('shop', n + '.webp', p.file!); at.set(p, '/files/' + n) }
      d.photos = photos.map(p => p.at ?? at.get(p)!)
      /* the picture chats and Google show with a link. Drawn again when something in it changed; without it the product still saves */
      if (!old?.share || d.name !== old.name || d.colour !== old.colour || d.shot !== old.shot || (!d.shot && d.photos[0] !== old.photos[0]) || d.plant !== old.plant || (d.theme ?? themeOf(d, d.colour)).bg !== themeOf(old, old.colour).bg) try {
        setMsg('Making the picture for shared links…')
        const { sharePictures } = await import('@/lib/share'), n = `${home}share-${tag()}`, s = await sharePictures({ name: d.name, hex: colour(d.colour).hex, theme: d.theme ?? themeOf(d, d.colour), ...(d.shot ? { shot: d.shot + '.webp', shine: d.shot + '-shine.webp', leaves: d.plant ? d.shot + '-leaves.webp' : null } : { photo: d.photos[0] ? d.photos[0] + '.webp' : null }) })
        if (d.shot || d.photos[0]) { await Promise.all([put('shop', n + '.jpg', s.wide), put('shop', n + '-sq.jpg', s.square)]); d.share = '/files/' + n } else d.share = null
      } catch (e) { console.warn('share picture', e); d.share = null }
      setMsg('Saving…')
      const r = await saveProduct({ ...d, readyWas: old?.ready }); if (r.error) throw Error(r.error)
      setDirty(false); setMsg(''); setDone({ slug: r.slug!, live: shown }); scrollTo({ top: 0 })
    } catch (e) { setMsg(''); setBad(e instanceof Error && !/fetch|server|digest/i.test(e.message) ? e.message : 'That did not save. Your changes are still here, try again.') }
    setBusy(false)
  }
  const first = materials.find(m => m.id in mats)?.id, title = old ? `Edit ${old.name}` : 'Add a product', rate = settings.gstin ? f.gst ? num(f.gst) : settings.gstRate : 0, after = rate ? ` after ${rate}% GST` : '', left = rates ? num(f.price) * 100 / (100 + rate) - costOf({ grams: num(f.grams), hours: num(f.hours), cost: f.cost ? num(f.cost) : null }, rates, first) : 0
  if (done && helper) return <Admin at="products" title={title} note=" "><div className="empty" role="status"><h2>{f.name.trim()} is sent</h2><p>The owner checks it next. Customers can see it after that.</p><div className="pair"><a className="btn press" href="/admin/products/new">Add another</a><L className="btn line press" href="/admin/products">Your products</L></div></div></Admin>
  if (done) return <Admin at="products" title={title} note=" "><div className="empty" role="status"><h2>{f.name.trim()} is {done.live ? 'in the shop' : 'saved, but hidden'}</h2><p>{done.live ? 'Customers can see it now.' : 'Only you can see it, until you press Show in your product list.'}</p><div className="pair">{done.live && <L className="btn press" href={'/product/' + done.slug}>See its page</L>}<a className={'btn press' + (done.live ? ' line' : '')} href="/admin/products/new">Add another</a><L className="btn line press" href="/admin/products">All products</L></div></div></Admin>
  return (
    <Admin at="products" title={title} note={old?.own?.asks ? 'New from a product helper. Check it, then put it in the shop' : old ? (old.live ? 'In the shop now' : helper ? 'Not in the shop yet' : 'Hidden from the shop') : 'Drop your files and the page builds itself around them'}>
      <form className="addp" noValidate onSubmit={e => e.preventDefault()}>
        <div className="form">
          <Drop onFiles={l => { if (!busy) load(l) }} title={solid || photos.length ? 'Add more, or replace the 3D file' : 'Drop a 3D file and photos'} />
          {msg && <p role="status">{msg}</p>}
          {photos.length > 0 && <ul className="pics">{photos.map((p, i) => <li key={p.url}><img src={p.url} alt={`Photo ${i + 1}`} width={96} height={96} /><button type="button" className="round" aria-label={`Remove photo ${i + 1}`} onClick={() => { setPhotos(photos.filter(x => x !== p)); setDirty(true) }}><Icon name="close" /></button>{i > 0 && <button type="button" className="link" onClick={() => { setPhotos([p, ...photos.filter(x => x !== p)]); setDirty(true) }}>Make first</button>}</li>)}</ul>}
          {solid && <p className="soft">{model ? model.name : old?.own?.original && helper ? old.own.original_name : old?.own?.original ? <a className="link" href={`/admin/files?product=${id}`}>{old.own.original_name}</a> : 'Sample 3D model'}{mm && `, ${mm.join(' × ')} mm`}. {photos.length > 0 && <button type="button" className="link" onClick={drop3d}>Use photos only</button>}</p>}
          <div className="row"><label>Name<input name="name" value={f.name} maxLength={14} onChange={e => set({ name: e.target.value })} /></label><label>What it is<input name="what" value={f.what} maxLength={40} placeholder="Elephant pen stand" onChange={e => set({ what: e.target.value })} /></label></div>
          <div className="row"><label>Price, ₹<input name="price" inputMode="numeric" value={f.price} onChange={e => set({ price: digits(e.target.value) })} /></label><label>Old price, ₹<input name="was" inputMode="numeric" value={f.was} placeholder="Only for a discount" onChange={e => set({ was: digits(e.target.value) })} /></label></div>
          <label>Category<input name="cat" list="cats" value={f.cat} maxLength={20} placeholder="Choose or type a new one" onChange={e => set({ cat: e.target.value })} /><datalist id="cats">{cats().map(c => <option key={c} value={c} />)}</datalist></label>
          <Spools value={id2} onChange={c => { setHex(''); setColour(c); setDirty(true) }} legend={hex ? 'Closest filament' : 'Main filament'} />
          <div><p className="lab">Theme: <b>{t.name}, {pick || themeTouched ? 'your choice' : same ? 'as it is now' : 'picked for you'}</b></p><div className="themes">{themes.map((x, i) => <button key={x.bg} type="button" className="press" aria-pressed={i === pick} aria-label={x.name + ' theme'} onClick={() => { setPick(i); touchTheme(true); setDirty(true) }} style={{ '--b': x.bg, '--i': x.ink, '--f': real } as React.CSSProperties}>Aa<i /></button>)}</div><p className="soft" style={{ marginTop: 10 }}>{why[t.kind]}</p></div>
          <fieldset className="lines"><legend>Sizes</legend>{sizes.map((s, i) => <div key={s.key} className="line3"><label>Size name<input value={s.name} maxLength={20} onChange={e => { setSizes(sizes.map(x => x === s ? { ...x, name: e.target.value } : x)); setDirty(true) }} /></label><label>Height, cm<input inputMode="decimal" value={s.cm} onChange={e => { setSizes(sizes.map(x => x === s ? { ...x, cm: decimal(e.target.value) } : x)); setDirty(true) }} /></label><label>Extra, ₹<input inputMode="numeric" value={s.add} placeholder="0" onChange={e => { setSizes(sizes.map(x => x === s ? { ...x, add: digits(e.target.value) } : x)); setDirty(true) }} /></label><button type="button" className="round" aria-label={`Remove size ${s.name || i + 1}`} disabled={sizes.length < 2} onClick={() => { setSizes(sizes.filter(x => x !== s)); if (stock.some(x => x.size === s.key)) { setStock(stock.filter(x => x.size !== s.key)); touch(true) } setDirty(true) }}><Icon name="close" /></button></div>)}{sizes.length < 6 && <button type="button" className="link" onClick={() => { setSizes([...sizes, { key: key(), name: '', cm: '', add: '' }]); setDirty(true) }}>Add a size</button>}</fieldset>
          <fieldset className="lines"><legend>Materials</legend>{materials.map(m => <div key={m.id} className="matline"><label className="tick"><input type="checkbox" checked={m.id in mats} onChange={e => { const n = { ...mats }; if (e.target.checked) n[m.id] = ''; else { delete n[m.id]; if (stock.some(x => x.mat === m.id)) { setStock(stock.filter(x => x.mat !== m.id)); touch(true) } } setMats(n); setDirty(true) }} /><span>{m.name}<small>{m.say}</small></span></label>{m.id in mats && <label><span className="vh">Extra price for {m.name}</span><input inputMode="numeric" value={mats[m.id]} placeholder="Extra, ₹0" onChange={e => { setMats({ ...mats, [m.id]: digits(e.target.value) }); setDirty(true) }} /></label>}</div>)}</fieldset>
          <fieldset className="opts"><legend>How do you sell it?</legend>{[['order', 'Print after order'], ['stock', 'Only from stock'], ['both', 'Both']].map(([k, n]) => <button key={k} type="button" className="opt press" aria-pressed={mode === k} onClick={() => { setMode(k); setDirty(true); if (k !== 'order' && !stock.length) addStock() }}>{n}</button>)}</fieldset>
          {mode !== 'stock' && <label>Days to print and pack<input name="days" inputMode="numeric" value={f.days} onChange={e => set({ days: digits(e.target.value, 2) })} /></label>}
          {mode !== 'order' && <fieldset className="lines"><legend>Pieces in stock</legend>{stock.map(s => <div key={s.key} className="line4"><label>Colour<select value={s.colour} onChange={e => row(s.key, { colour: e.target.value })}>{colours.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}</select></label><label>Size<select value={s.size} onChange={e => row(s.key, { size: +e.target.value })}>{sizes.map(z => <option key={z.key} value={z.key}>{z.name || 'Size'}</option>)}</select></label><label>Material<select value={s.mat} onChange={e => row(s.key, { mat: e.target.value as MatId })}>{materials.filter(m => m.id in mats).map(m => <option key={m.id} value={m.id}>{m.name}</option>)}</select></label><label>Pieces<input inputMode="numeric" value={s.qty} onChange={e => row(s.key, { qty: digits(e.target.value, 5) })} /></label><button type="button" className="round" aria-label="Remove this stock line" onClick={() => { setStock(stock.filter(x => x !== s)); touch(true); setDirty(true) }}><Icon name="close" /></button></div>)}<button type="button" className="link" onClick={addStock}>Add another colour or size</button></fieldset>}
          <div className="row"><label>Plastic, grams<input name="grams" inputMode="numeric" value={f.grams} onChange={e => set({ grams: digits(e.target.value, 5) })} /></label><label>Printing, hours<input name="hours" inputMode="decimal" value={f.hours} onChange={e => set({ hours: decimal(e.target.value) })} /></label></div>
          {rates && <label>Making cost, ₹<input name="cost" inputMode="numeric" value={f.cost} placeholder={num(f.grams) ? `About ${costOf({ grams: num(f.grams), hours: num(f.hours) }, rates, first)}, from grams and hours` : 'Or fill in grams and hours'} onChange={e => set({ cost: digits(e.target.value) })} />{num(f.price) > 0 && (f.cost !== '' || num(f.grams) > 0) && <small className={left < 0 ? 'err' : 'soft'}>{left < 0 ? `You lose about ${inr(-left)} on each one${after}.` : `About ${inr(left)} left on each one${after}. Customers never see this.`}</small>}</label>}
          {!helper && settings.gstin && <div className="row"><label>GST rate, %<input name="gst" inputMode="numeric" value={f.gst} placeholder={`${settings.gstRate}, from Settings`} onChange={e => set({ gst: digits(e.target.value, 2) })} /></label><label>HSN code<input name="hsn" inputMode="numeric" value={f.hsn} placeholder={`${settings.hsn}, from Settings`} onChange={e => set({ hsn: digits(e.target.value, 8) })} /></label></div>}
          <div className="ticks"><label className="tick"><input type="checkbox" checked={f.light} onChange={e => set({ light: e.target.checked })} />It lights up</label>{solid && <label className="tick"><input type="checkbox" checked={f.plant} onChange={e => { set({ plant: e.target.checked }); const v = view.current; if (v?.shape()) v.show(v.shape(), { colour: real, lamp: f.light, leaves: e.target.checked, print: false }) }} />Show a plant in it</label>}{!helper && <label className="tick"><input type="checkbox" checked={f.hero} onChange={e => set({ hero: e.target.checked })} />Show big on the home page</label>}</div>
          {!helper && <label>Label<select value={f.tag} onChange={e => set({ tag: e.target.value as typeof f.tag })}><option value="">None</option><option>New</option><option>Best seller</option></select></label>}
          <label>Description<textarea name="about" value={f.about} maxLength={600} placeholder="What it is, what it is for, how big it feels" onChange={e => set({ about: e.target.value })} /></label>
          {bad && <p className="err" role="alert">{bad}</p>}
          {helper ? <div className="pair" style={{ justifyContent: 'start' }}><button type="button" className="btn press" disabled={busy} onClick={() => save(false)}>{busy ? msg || 'Working…' : 'Send for approval'}</button></div> : <div className="pair" style={{ justifyContent: 'start' }}><button type="button" className="btn press" disabled={busy} onClick={() => save(true)}>{busy ? msg || 'Working…' : old?.live ? 'Save changes' : 'Put it in the shop'}</button><button type="button" className="btn line press" disabled={busy} onClick={() => save(false)}>Save hidden</button></div>}
        </div>
        <div className="show" style={{ '--bg': t.bg, '--ink': t.ink, '--on': t.onInk, '--word': t.word } as React.CSSProperties}>
          <Sweep bg={t.bg} /><Word as="div" text={f.name.trim() || 'Product'} />
          {cover && (photos[0] ? <span className="shot flat"><img src={photos[0].url} alt="" width={800} height={800} /></span> : <p className="crowdnote">Your product shows up here.</p>)}
          <Viewer hide={cover} label={`Preview of ${f.name || 'your product'}`} onReady={async v => { view.current = v; if (!old || !(old.model || old.form)) return; const { shapeOf } = await import('@/lib/three/kit.js'); try { const g = await shapeOf(old, false); if (view.current === v && !model) v.show(g, { colour: live.current.real, lamp: live.current.light, leaves: live.current.plant }) } catch { setBad('The saved 3D model could not be loaded.') } }} onFail={() => setMsg('This device cannot show 3D. You can still add photos.')} />
          <strong>{inr(num(f.price))}</strong>{solid && !cover && <button type="button" className="btn press" disabled={busy} onClick={tip}>Tip over</button>}
        </div>
      </form>
    </Admin>
  )
}
