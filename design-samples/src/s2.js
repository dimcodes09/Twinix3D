import './s2.css'
import { gsap, ScrollTrigger, smooth, switcher } from './ui.js'
import { THREE, makeRenderer, studio, loop, printed, bindCap, printDepth, nozzle, leafPlant, inr, damp, clamp, reduced, glowOf } from './kit.js'
import { items, geo } from './catalog.js'
import { themesFor } from './theme.js'
switcher(2); smooth()
const $ = i => document.getElementById(i)
const fil = [['Mango', '#ff8a0a'], ['Rani', '#f5247a'], ['Neem', '#12934a'], ['Neel', '#2348f5'], ['Doodh', '#fff6e6'], ['Koyla', '#2a2a30']]
const own = [0, 1, 2, 5, 3, 4], memo = {} // each product opens in its own filament, and the page theme follows by itself
const th = () => { const l = !!seq[pi].light; return memo[ci + l] ??= themesFor(fil[ci][1], [], { glow: l })[0] }
const seq = ['gaja', 'ashta', 'lehar', 'billi', 'jaali', 'diya'].map(k => items[k])
let pi = 0, ci = 0, busy = false, bag = 0
const cv = $('gl'), r = makeRenderer(cv); r.setClearColor(0, 0); r.autoClear = false
const env = studio(r, [['#fff', 9, [4, 6, 5], [4, 4]], ['#ffffff', 5, [-6, 3, 2], [3, 6]], ['#ffffff', 7, [0, 4, -7], [8, 2]]], '#7d7d7d')
const mk = fov => { const s = new THREE.Scene(); s.environment = env; s.environmentIntensity = .8; const c = new THREE.PerspectiveCamera(fov, 1, .1, 60), k = new THREE.DirectionalLight('#fff', 2.1); k.position.set(3, 7, 5); s.add(k); return { s, c, k } }
const H = mk(26), piv = new THREE.Group(), noz = nozzle(); H.s.add(piv, noz)
H.k.castShadow = true; H.k.shadow.mapSize.set(1024, 1024); H.k.shadow.radius = 6; H.k.shadow.normalBias = .03; Object.assign(H.k.shadow.camera, { left: -3, right: 3, top: 3, bottom: -3 })
const fl = new THREE.Mesh(new THREE.PlaneGeometry(20, 20), new THREE.ShadowMaterial({ opacity: .24 })); fl.rotation.x = -Math.PI / 2; fl.receiveShadow = true; H.s.add(fl)
let mesh, U, top = 2, rot = .6, vr = 0, tilt = 0
const meshes = new Map()
async function getMesh(it) { if (!meshes.has(it)) { const g = await geo(it), m = printDepth(bindCap(new THREE.Mesh(g, printed('#fff', { silk: .4, rough: .36, layer: 56 })))); m.castShadow = m.receiveShadow = true; const b = g.boundingBox, s = 2.2 / Math.max(b.max.y, (b.max.x - b.min.x) * .8); m.scale.setScalar(s); m.userData.h = b.max.y + .03; meshes.set(it, m) } return meshes.get(it) }
const letters = t => { $('word').setAttribute('aria-label', t); $('word').innerHTML = `<div aria-hidden="true">${[...t].map(c => `<span>${c}</span>`).join('')}</div>` }
function ink() { const f = fil[ci], t = th(), d = document.documentElement.style; d.setProperty('--ink', t.ink); d.setProperty('--bg', t.bg); d.setProperty('--on', t.onInk); d.setProperty('--fil', f[1]); $('cname').textContent = f[0];[...document.querySelectorAll('.spool')].forEach((b, i) => b.setAttribute('aria-pressed', i === ci)) }
function text() { const it = seq[pi]; $('what').textContent = it.what; $('price').textContent = inr(it.price); $('add').textContent = 'Add to bag' }
let worn = null
function sweep(ms = 1) { const t = th(); if (t === worn) return; if (worn) { $('bgA').style.background = worn.bg; $('bgB').style.background = t.bg; gsap.killTweensOf('#bgB'); reduced ? gsap.set('#bgB', { clipPath: 'none' }) : gsap.fromTo('#bgB', { clipPath: 'inset(100% 0 0 0)' }, { clipPath: 'inset(0% 0 0 0)', duration: ms, ease: 'power2.inOut' }) } else $('bgB').style.background = t.bg; gsap.to('#word', { color: t.word, duration: worn ? .8 : 0 }); worn = t }
async function product(n) {
  if (busy) return; busy = true; pi = (n + seq.length) % seq.length; const next = await getMesh(seq[pi])
  if (mesh) { const o = mesh; gsap.to('#word span', { yPercent: -60, opacity: 0, stagger: .025, duration: .28, ease: 'power2.in' }); await gsap.to(U.uPrint, { value: -.05, duration: .42, ease: 'power2.in' }); piv.remove(o); ci = own[pi]; ink(); sweep() }
  mesh = next; U = mesh.material.userData.u; top = mesh.userData.h; mesh.material.color.set(fil[ci][1]); U.uInfill.value.set(fil[ci][1]); U.uSwap.value = 99; U.uPrint.value = reduced ? top : 0; { const l = seq[pi].light; U.uLight.value = l ? .8 : 0; glowOf(U, fil[ci][1]); H.k.intensity = l ? .7 : 2.1; H.s.environmentIntensity = l ? .3 : .8 } piv.add(mesh); text(); letters(seq[pi].name)
  gsap.fromTo('#word span', { yPercent: 55, opacity: 0 }, { yPercent: 0, opacity: 1, stagger: .05, duration: .7, ease: 'back.out(1.6)' })
  busy = false; gsap.to(U.uPrint, { value: top, duration: 2.1, ease: 'power1.inOut' }); vr = 0; gsap.fromTo(piv.userData, { in: 2.6 }, { in: 0, duration: 2.2, ease: 'power3.out' }); rot = .55
}
function colour(n) {
  if (n === ci || !U) return; const old = fil[ci]; ci = n; const f = fil[n]; ink()
  glowOf(U, f[1]); U.uOld.value.set(old[1]); mesh.material.color.set(f[1]); U.uInfill.value.set(f[1]); gsap.killTweensOf(U.uSwap)
  if (U.uPrint.value < top - .05) U.uSwap.value = 99; else gsap.fromTo(U.uSwap, { value: 0 }, { value: top + .1, duration: 1, ease: 'power2.inOut', onComplete: () => U.uSwap.value = 99 })
  sweep()
}
fil.forEach((f, i) => { const b = document.createElement('button'); b.type = 'button'; b.className = 'spool'; b.style.setProperty('--c', f[1]); b.setAttribute('aria-label', f[0]); b.onclick = () => colour(i); $('spools').append(b) })
ink(); sweep(); letters('Gaja'); text(); product(0)
$('next').onclick = () => product(pi + 1); $('prev').onclick = () => product(pi - 1); $('add').onclick = () => { document.querySelector('.bag').textContent = 'Bag ' + ++bag; $('add').textContent = 'Added' }
let drag = null; $('stage').onpointerdown = e => { drag = [e.clientX, e.clientX]; e.target.setPointerCapture(e.pointerId) }; $('stage').onpointermove = e => { if (!drag) return; vr = (e.clientX - drag[1]) * .5; rot += (e.clientX - drag[1]) * .009; drag[1] = e.clientX }; $('stage').onpointerup = $('stage').onpointercancel = () => drag = null

/* live 3D tiles */
const used = [], tiles = [['jaali', '#ffd84d'], ['ashta', '#f5247a'], ['chand', '#fff3da'], ['gamla', '#ff6a3c'], ['billi', '#fff3e2'], ['gaja', '#2348f5'], ['lehar', '#8a3ff0'], ['diya', '#ffe2b8']].map(([k, c]) => { const t = themesFor(c, used, { glow: !!items[k].light })[0]; used.unshift(t.bg); return [k, t.bg, c, t.ink] })
const T = tiles.map(([k, bg, c, ti]) => { const it = items[k], b = document.createElement('button'); b.className = 'tile press'; b.style.setProperty('--t', bg); b.style.setProperty('--ti', ti); b.innerHTML = `<div><b>${it.name}</b><span>${it.what}</span></div><i>${inr(it.price)}</i>`; $('grid').append(b)
  const v = mk(24); v.el = b; v.rot = Math.random() * 1 - .3; v.spin = .25; b.onpointerenter = () => v.hover = 1; b.onpointerleave = () => v.hover = 0; b.onclick = () => { document.querySelector('.bag').textContent = 'Bag ' + ++bag }
  new IntersectionObserver((e, o) => { if (e[0].isIntersecting) { o.disconnect(); geo(it, true).then(g => { const m = bindCap(new THREE.Mesh(g, printed(c, { silk: .35, layer: 50 }))), bb = g.boundingBox, s = 2 / Math.max(bb.max.y, (bb.max.x - bb.min.x) * .85); m.scale.setScalar(s); m.position.y = -bb.max.y * s / 2; v.g = new THREE.Group(); v.g.add(m); if (k === 'gamla') { const p = leafPlant('#1f7a45'); m.scale.multiplyScalar(.68); m.position.y = -.66; p.scale.setScalar(.78); p.position.y = m.position.y + .95; v.g.add(p); } v.s.add(v.g); const u = m.material.userData.u; if (it.light) { u.uLight.value = .8; glowOf(u, c); v.k.intensity = .7; v.s.environmentIntensity = .3 } u.uPrint.value = 0; gsap.to(u.uPrint, { value: bb.max.y + .05, duration: 1.7, ease: 'power1.inOut' }) }) } }, { rootMargin: '0px 0px -8% 0px' }).observe(b); return v })
const path = document.querySelector('#strand path'), L = path.getTotalLength(); path.style.strokeDasharray = L * 1.6; gsap.fromTo(path, { strokeDashoffset: L * 1.6 }, { strokeDashoffset: 0, ease: 'none', scrollTrigger: { trigger: '#all', start: 'top 80%', end: 'bottom 90%', scrub: true } })

const size = () => r.setSize(innerWidth, cv.clientHeight, false); addEventListener('resize', size); size()
function view(v, el, W, HH) { const b = el.getBoundingClientRect(); if (b.bottom < 0 || b.top > HH || b.width < 1) return false; r.setViewport(b.left, HH - b.bottom, b.width, b.height); r.setScissor(b.left, Math.max(0, HH - b.bottom), b.width, b.height); v.c.aspect = b.width / b.height; v.c.updateProjectionMatrix(); return true }
loop(r, (dt, t) => {
  const HH = cv.clientHeight, W = innerWidth; cv.style.transform = `translateY(${scrollY}px)`; r.setScissorTest(false); r.clear(); r.setScissorTest(true)
  if (!drag) { rot += vr * dt; vr = damp(vr, 0, 2.2, dt) }
  const nar = W / innerHeight < .85; H.c.position.set(0, 2.3, nar ? 16.5 : 9.6); H.c.lookAt(0, nar ? .45 : .72, 0)
  if (mesh) { piv.rotation.y = rot - (piv.userData.in || 0) + Math.sin(t * .55) * .28; const y = U.uPrint.value, live = y > .03 && y < top - .03; noz.visible = live; U.uHotOn.value = live ? 1 : 0; if (live) { const s = mesh.scale.x; noz.position.set(Math.cos(t * 9) * .5, y * s, Math.sin(t * 9) * .4) } }
  if (view(H, $('stage'), W, HH)) r.render(H.s, H.c)
  for (const v of T) { if (!v.g || !view(v, v.el, W, HH)) continue; v.spin = damp(v.spin, v.hover ? 2.2 : .25, 4, dt); v.rot += v.spin * dt; v.g.rotation.y = v.rot; const wide = v.c.aspect > 1.4; v.c.position.set(0, 1, wide ? 6.6 : v.el.clientWidth < 220 ? 9.2 : 7.6); v.c.lookAt(wide ? -.7 : 0, v.el.clientWidth < 220 ? .28 : .06, 0); r.render(v.s, v.c) }
})
