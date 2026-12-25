import './ui.css'
import './add.css'
import gsap from 'gsap'
import { STLLoader } from 'three/examples/jsm/loaders/STLLoader.js'
import { ThreeMFLoader } from 'three/examples/jsm/loaders/3MFLoader.js'
import { OBJLoader } from 'three/examples/jsm/loaders/OBJLoader.js'
import { mergeGeometries, toCreasedNormals } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { THREE, makeRenderer, studio, loop, printed, bindCap, printDepth, damp, inr, reduced, glowOf } from './kit.js'
import { items, geo } from './catalog.js'
import { themesFor, pickFilament, colourFromPixels, gap } from './theme.js'
const $ = i => document.getElementById(i)
const FIL = [['Mango', '#ff8a0a'], ['Rani', '#f5247a'], ['Neem', '#12934a'], ['Neel', '#2348f5'], ['Doodh', '#fff6e6'], ['Koyla', '#2a2a30']]
const WHY = { Match: 'From the same colour family as the product.', Neighbour: 'A neighbouring colour, so the product glows against it.', Contrast: 'An opposite colour, so the product jumps forward.', Night: 'A dark page, so the lamp looks switched on.' }
const posted = [] // newest first: { bg, color }
const st = { color: FIL[0][1], fil: 0, themes: [], pick: 0, photo: null, glow: false }

/* ---------- 3D preview ---------- */
const cv = $('gl'), r = makeRenderer(cv); r.setClearColor(0, 0)
const S = new THREE.Scene(), cam = new THREE.PerspectiveCamera(26, 1, .1, 60), key = new THREE.DirectionalLight('#fff', 2.1), piv = new THREE.Group()
S.environment = studio(r, [['#fff', 9, [4, 6, 5], [4, 4]], ['#fff', 5, [-6, 3, 2], [3, 6]], ['#fff', 7, [0, 4, -7], [8, 2]]], '#7d7d7d'); S.environmentIntensity = .8
key.position.set(3, 7, 5); key.castShadow = true; key.shadow.mapSize.set(1024, 1024); key.shadow.radius = 6; key.shadow.normalBias = .03; Object.assign(key.shadow.camera, { left: -3, right: 3, top: 3, bottom: -3 })
const fl = new THREE.Mesh(new THREE.PlaneGeometry(20, 20), new THREE.ShadowMaterial({ opacity: .24 })); fl.rotation.x = -Math.PI / 2; fl.receiveShadow = true; S.add(key, piv, fl)
let mesh, U, top = 2, rot = .55, vr = 0, drag = null, W = 1, H = 1
new ResizeObserver(() => { W = cv.clientWidth || 1; H = cv.clientHeight || 1; r.setSize(W, H, false); cam.aspect = W / H; cam.updateProjectionMatrix() }).observe(cv)
const aim = () => { const need = W / H < 1 ? 8.6 / (W / H) : 8.6; cam.position.set(0, 2.3, Math.max(9.4, need)); cam.lookAt(0, .72, 0) }
loop(r, (dt, t) => { if (!drag) { rot += vr * dt; vr = damp(vr, 0, 2.2, dt) } piv.rotation.y = rot + (reduced ? 0 : Math.sin(t * .55) * .28); aim(); r.render(S, cam) })
cv.onpointerdown = e => { drag = e.clientX; cv.setPointerCapture(e.pointerId) }; cv.onpointermove = e => { if (drag === null) return; vr = (e.clientX - drag) * .5; rot += (e.clientX - drag) * .009; drag = e.clientX }; cv.onpointerup = cv.onpointercancel = () => drag = null

const lights = () => { if (U) { U.uLight.value = st.glow ? .8 : 0; glowOf(U, st.color) } key.intensity = st.glow ? .7 : 2.1; S.environmentIntensity = st.glow ? .3 : .8 }
/* centre it, stand it on the bed and bring any size to the same frame */
function settle(g) {
  g.computeBoundingBox(); const b = g.boundingBox, h = b.max.y - b.min.y, w = Math.max(b.max.x - b.min.x, b.max.z - b.min.z)
  g.translate(-(b.min.x + b.max.x) / 2, -b.min.y, -(b.min.z + b.max.z) / 2); const s = 2.2 / Math.max(h, w * .8, 1e-6); g.scale(s, s, s); g.computeBoundingBox(); return g
}
function show(g) {
  if (mesh) { piv.remove(mesh); if (mesh.userData.own) mesh.geometry.dispose(); mesh.material.dispose() }
  mesh = printDepth(bindCap(new THREE.Mesh(g, printed(st.color, { silk: .4, rough: .36, layer: 50 })))); mesh.castShadow = mesh.receiveShadow = true
  U = mesh.material.userData.u; top = g.boundingBox.max.y + .03; piv.add(mesh); rot = .55; vr = 0
  U.uSwap.value = 99; U.uPrint.value = reduced ? 99 : 0; if (!reduced) gsap.to(U.uPrint, { value: top, duration: 1.7, ease: 'power1.inOut', onComplete() { this.targets()[0].value = 99 } }); lights()
}
/* size, volume and a filament estimate: 1.2 mm walls and 15% infill, PLA at 1.24 g per cm3 */
function measure(g) {
  const p = g.attributes.position, ix = g.index, n = ix ? ix.count : p.count, a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3(), q = new THREE.Vector3(); let vol = 0, area = 0
  for (let i = 0; i < n; i += 3) { const f = k => ix ? ix.getX(i + k) : i + k; a.fromBufferAttribute(p, f(0)); b.fromBufferAttribute(p, f(1)); c.fromBufferAttribute(p, f(2)); vol += a.dot(q.crossVectors(b, c)) / 6; area += q.subVectors(b, a).cross(c.sub(a)).length() / 2 }
  vol = Math.abs(vol); const wall = Math.min(vol, area * 1.2), gr = (wall + (vol - wall) * .15) / 1000 * 1.24
  g.computeBoundingBox(); const s = g.boundingBox.getSize(new THREE.Vector3()); return { mm: [s.x, s.z, s.y].map(v => Math.round(v)), g: gr }
}
const facts = m => $('facts').textContent = m ? `${m.mm.join(' × ')} mm, about ${m.g < 10 ? Math.max(1, Math.round(m.g)) : Math.round(m.g / 5) * 5} g of filament` : ''

/* ---------- theme ---------- */
let shown = null
function wear(t) {
  const d = document.documentElement.style; d.setProperty('--ink', t.ink); d.setProperty('--bg', t.bg); d.setProperty('--on', t.onInk)
  if (shown) { $('bgA').style.background = shown.bg; $('bgB').style.background = t.bg; gsap.killTweensOf('#bgB'); reduced ? gsap.set('#bgB', { clipPath: 'none' }) : gsap.fromTo('#bgB', { clipPath: 'inset(100% 0 0 0)' }, { clipPath: 'inset(0% 0 0 0)', duration: .9, ease: 'power2.inOut' }) } else $('bgB').style.background = t.bg
  gsap.to('#word', { color: t.word, duration: .6 }); shown = t
  $('tname').textContent = `${t.name}${st.pick === 0 ? ', chosen automatically' : ', your choice'}`
  $('why').textContent = WHY[t.kind] + (st.pick === 0 && posted.length ? ' It also differs from your last products.' : '')
  document.querySelectorAll('.th').forEach((b, i) => b.setAttribute('aria-pressed', i === st.pick))
}
function retheme() {
  st.themes = themesFor(st.color, posted.map(p => p.bg), { glow: st.glow }); st.pick = 0; $('themes').replaceChildren(...st.themes.map((t, i) => { const b = document.createElement('button'); b.type = 'button'; b.className = 'th press'; b.style.cssText = `--b:${t.bg};--i:${t.ink};--c:${st.color}`; b.innerHTML = 'Aa<i></i>'; b.setAttribute('aria-label', t.name + ' theme'); b.onclick = () => { st.pick = i; wear(t) }; return b })); wear(st.themes[0])
}
function setColour(color) {
  const old = st.color; st.color = color; st.fil = FIL.findIndex(f => f[1] === color)
  if (mesh && old !== color) { glowOf(U, color); U.uOld.value.set(old); mesh.material.color.set(color); U.uInfill.value.set(color); gsap.killTweensOf(U.uSwap); U.uPrint.value < top - .05 || reduced ? U.uSwap.value = 99 : gsap.fromTo(U.uSwap, { value: 0 }, { value: top + .1, duration: .9, ease: 'power2.inOut', onComplete: () => U.uSwap.value = 99 }) }
  $('cname').textContent = st.fil >= 0 ? FIL[st.fil][0] : 'From your file'; spools(); retheme()
}
function spools() {
  const list = FIL.map(f => [...f]); if (st.photo) list.push(['Colour from your file', st.photo, 1])
  $('spools').replaceChildren(...list.map(([n, c, ph]) => { const b = document.createElement('button'); b.type = 'button'; b.className = 'spool' + (ph ? ' photo' : ''); b.style.setProperty('--c', c); b.setAttribute('aria-label', n); b.setAttribute('aria-pressed', c === st.color); b.onclick = () => setColour(c); return b }))
}
const autoFil = () => st.glow ? '#fff6e6' : FIL[pickFilament(FIL.map(f => f[1]), posted.map(p => p.color))][1]
function word() { const n = $('name').value.trim() || 'Product'; $('word').textContent = n; $('word').style.setProperty('--fit', Math.min(34, 132 / Math.max(n.length, 3)) + 'cqw'); $('pprice').textContent = inr(+$('price').value.replace(/\D/g, '') || 0) }
$('name').oninput = $('price').oninput = word
const say = (t, bad) => { $('note').textContent = t; $('note').classList.toggle('bad', !!bad) }

/* ---------- files ---------- */
const flatten = o => { const L = []; let col = null; o.updateMatrixWorld(true); o.traverse(m => { if (!m.isMesh) return; const g = (m.geometry.index ? m.geometry.toNonIndexed() : m.geometry.clone()).applyMatrix4(m.matrixWorld), k = new THREE.BufferGeometry(); k.setAttribute('position', g.attributes.position); L.push(k); const mc = [m.material].flat()[0]?.color; if (mc && !col) { const h = '#' + mc.getHexString(); if (gap(h, '#ffffff') > .04) col = h } }); return [L.length ? mergeGeometries(L) : null, col] }
async function model(f) {
  const ext = f.name.split('.').pop().toLowerCase(); let g, col = null
  if (ext === 'stl') { const s = new STLLoader().parse(await f.arrayBuffer()); g = new THREE.BufferGeometry(); g.setAttribute('position', s.attributes.position) }
  else if (ext === '3mf') [g, col] = flatten(new ThreeMFLoader().parse(await f.arrayBuffer()))
  else [g] = flatten(new OBJLoader().parse(await f.text()))
  const p = g?.attributes.position; if (!p || p.count < 12 || !Number.isFinite(p.array.reduce((a, b) => a + b, 0))) throw Error('empty')
  g.rotateX(-Math.PI / 2) // print files point up along Z
  const m = measure(g); settle(g); g = p.count < 900000 ? toCreasedNormals(g, .6) : (g.computeVertexNormals(), g); g.computeBoundingBox(); return { g, m, col }
}
async function photo(f) {
  const im = await createImageBitmap(f), k = 110 / Math.max(im.width, im.height), w = Math.max(8, Math.round(im.width * k)), h = Math.max(8, Math.round(im.height * k)), c = document.createElement('canvas'); c.width = w; c.height = h
  const x = c.getContext('2d', { willReadFrequently: true }); x.drawImage(im, 0, 0, w, h); return colourFromPixels(x.getImageData(0, 0, w, h).data, w, h)
}
const nice = n => { n = n.replace(/\.[^.]+$/, '').replace(/\bv?\d+\b/gi, ' ').replace(/[_\-.]+/g, ' ').replace(/ v?\d+$/i, '').trim().slice(0, 14).trim(); return n ? n[0].toUpperCase() + n.slice(1) : 'Product' }
let turnG = null
async function take(files) {
  files = [...files]; const mf = files.find(f => /\.(stl|3mf|obj)$/i.test(f.name)), ph = files.find(f => /^image\//.test(f.type) || /\.(jpe?g|png|webp)$/i.test(f.name))
  if (!mf && !ph) return say('That file type will not work here. Use STL, 3MF, OBJ, JPG or PNG.', 1)
  if (mf && mf.size > 80e6) return say('That model is over 80 MB. Export a lighter version and try again.', 1)
  say('Reading your file…'); await new Promise(r => setTimeout(r, 40))
  try {
    let col = null, msg = ''
    if (mf) { const o = await model(mf); turnG = o.g; $('name').value = nice(mf.name); word(); show(o.g); mesh.userData.own = 1; facts(o.m); col = o.col; tries(-1) }
    if (ph) { const c = await photo(ph); if (c) { col = c; msg = mf ? 'Colour taken from your photo.' : 'Colour taken from your photo. The 3D model stays the same.' } else msg = 'The product colour was not clear in that photo, so a filament was chosen instead.' }
    st.photo = col; if (!msg) msg = col ? 'Colour taken from the model file.' : 'This file has no colour in it, so the filament least like your last products was chosen.'
    setColour(col || autoFil()); say(msg)
  } catch (e) { console.warn(e); say('That file could not be read. Export it again from your slicer or design app.', 1) }
}
$('file').onchange = e => { take(e.target.files); e.target.value = '' }
const dr = $('drop'); for (const n of ['dragenter', 'dragover']) addEventListener(n, e => { e.preventDefault(); dr.classList.add('over') }); addEventListener('dragleave', e => { if (!e.relatedTarget) dr.classList.remove('over') }); addEventListener('drop', e => { e.preventDefault(); dr.classList.remove('over'); if (e.dataTransfer.files.length) take(e.dataTransfer.files) })
$('turn').onclick = () => { if (!mesh) return; const g = mesh.geometry.clone(); g.rotateX(Math.PI / 2); settle(g); show(g); mesh.userData.own = 1 }

/* ---------- ready-made models to try ---------- */
const DEMO = [['gaja', 120], ['ashta', 60], ['lehar', 160], ['jaali', 90], ['billi', 110], ['diya', 180]]
const lamp = v => { st.glow = $('lamp').checked = v; lights() }; $('lamp').onchange = e => { lamp(e.target.checked); retheme() }
const tries = n => [...$('try').children].forEach((b, i) => b.setAttribute('aria-pressed', i === n))
async function demo(n, first) {
  const [k, mm] = DEMO[n], it = items[k]; tries(n); say(''); const g = (await geo(it, true)).clone(); g.computeBoundingBox(); const big = g.clone(), s = mm / (g.boundingBox.max.y - g.boundingBox.min.y); big.scale(s, s, s); facts(measure(big)); big.dispose()
  $('name').value = it.name; $('price').value = it.price; word(); st.photo = null; lamp(!!it.light); const c = first ? FIL[0][1] : autoFil(); st.color = c; show(settle(g)); mesh.userData.own = 1; setColour(c)
}
DEMO.forEach(([k], i) => { const b = document.createElement('button'); b.type = 'button'; b.className = 'press'; b.textContent = items[k].name; b.onclick = () => demo(i); $('try').append(b) })

/* ---------- post: the shop picture is made from the 3D model ---------- */
$('post').onclick = () => {
  if (!mesh) return; for (const [id, ok, m] of [['name', $('name').value.trim(), 'Give the product a name first.'], ['price', +$('price').value.replace(/\D/g, '') > 0, 'Add a price before you post.']]) if (!ok) { say(m, true); $(id).focus(); return }
  const t = st.themes[st.pick], pv = U.uPrint.value, sw = U.uSwap.value; U.uPrint.value = 99; U.uSwap.value = 99; r.setPixelRatio(1); r.setSize(560, 620, false); cam.aspect = 560 / 620; cam.position.set(0, 2.1, 10.2); cam.lookAt(0, .95, 0); cam.updateProjectionMatrix(); piv.rotation.y = .55; r.render(S, cam)
  const img = new Image(); img.src = cv.toDataURL('image/webp', .9); img.alt = ''; r.setPixelRatio(Math.min(devicePixelRatio, 1.75)); r.setSize(W, H, false); cam.aspect = W / H; cam.updateProjectionMatrix(); U.uPrint.value = pv; U.uSwap.value = sw; aim(); r.render(S, cam)
  const li = document.createElement('li'), b = document.createElement('b'), s = document.createElement('span'); s.className = 'pr'; li.style.cssText = `--t:${t.bg};--ti:${t.ink}`; b.textContent = $('word').textContent; s.textContent = $('pprice').textContent; li.append(b, img, s); $('tiles').prepend(li); $('empty').hidden = true
  if (!reduced) gsap.from(li, { scale: .92, opacity: 0, duration: .45, ease: 'power3.out' }); posted.unshift({ bg: t.bg, color: st.color }); say(`${b.textContent} is in your shop below. Now try another model.`)
}
spools(); word(); demo(0, true)
