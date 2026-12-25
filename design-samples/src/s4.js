import './s4.css'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { gsap, ScrollTrigger, smooth, switcher, portrait } from './ui.js'
import { THREE, makeRenderer, studio, loop, printed, bindCap, leafPlant, inr, damp, clamp } from './kit.js'
import { items, geo } from './catalog.js'
switcher(4); smooth()
const $ = i => document.getElementById(i), cv = $('gl'), r = makeRenderer(cv, { alpha: false, tone: THREE.ACESFilmicToneMapping }), s = new THREE.Scene(), cam = new THREE.PerspectiveCamera(26, 1, .1, 60)
s.environment = studio(r, [['#fff', 7, [4, 6, 6], [5, 5]], ['#dfeaff', 4, [-6, 3, 4], [4, 6]]], '#8f9698')
const noise = (w, h, f) => { const c = document.createElement('canvas'); c.width = w; c.height = h; const x = c.getContext('2d'), d = x.createImageData(w, h); f(d.data, w, h); x.putImageData(d, 0, 0); const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8; return t }
const wood = noise(1024, 256, (d, w, h) => { for (let y = 0; y < h; y++)for (let x = 0; x < w; x++) { const u = x / w * 6.2832, g = Math.sin((y + Math.sin(u * 2) * 9 + Math.sin(u * 5 + y * .03) * 4) * .33) * .5 + Math.sin(y * 1.7 + Math.sin(u * 3) * 3) * .25 + (Math.random() - .5) * .3, k = (y * w + x) * 4; d[k] = 172 + g * 20; d[k + 1] = 118 + g * 18; d[k + 2] = 76 + g * 14; d[k + 3] = 255 } }); wood.colorSpace = THREE.SRGBColorSpace; wood.repeat.set(5, .5)
const plaster = noise(512, 512, (d, w, h) => { const a = new Float32Array(w * h).map(Math.random); for (let p = 0; p < 3; p++)for (let i = 0; i < a.length; i++)a[i] = (a[i] + a[(i + 1) % a.length] + a[(i + w) % a.length] + a[(i + w + 7) % a.length]) / 4; for (let i = 0; i < a.length; i++) { const v = clamp(128 + (a[i] - .5) * 700, 0, 255); d[i * 4] = d[i * 4 + 1] = d[i * 4 + 2] = v; d[i * 4 + 3] = 255 } }); plaster.repeat.set(9, 4)
const wall = new THREE.Mesh(new THREE.PlaneGeometry(60, 22), new THREE.MeshStandardMaterial({ color: '#a9c4bd', roughness: .95, bumpMap: plaster, bumpScale: .7 })); wall.position.set(8, 3, -1.55); wall.receiveShadow = true; s.add(wall)
const shelf = new THREE.Mesh(new RoundedBoxGeometry(26, .26, 2.9, 4, .05), new THREE.MeshStandardMaterial({ map: wood, roughness: .62 })); shelf.position.set(7.6, -.13, -.1); shelf.castShadow = shelf.receiveShadow = true; s.add(shelf)
/* window light: real mullions off screen cast the pattern */
const sun = new THREE.DirectionalLight('#fff', 3); sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); sun.shadow.radius = 4; sun.shadow.normalBias = .03; Object.assign(sun.shadow.camera, { left: -9, right: 9, top: 8, bottom: -6, near: 1, far: 40 }); s.add(sun, sun.target)
const win = new THREE.Group(), bar = (w, h, x, y) => { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, .1), new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false })); m.position.set(x, y, 0); m.castShadow = true; win.add(m) }
bar(.22, 9, 0, 0); bar(.22, 9, -2.2, 0); bar(.22, 9, 2.2, 0); bar(9, .22, 0, 1.2); bar(9, .22, 0, -1.6); bar(6, 14, -6.6, 0); bar(6, 14, 6.6, 0); bar(20, 5, 0, 6.3); s.add(win)
const hemi = new THREE.HemisphereLight('#dff0ff', '#8d6a4b', 1); s.add(hemi)
const set = [['lehar', '#dfe6f2', 0, 1.06, .3], ['gaja', '#d8603a', 3.1, .92, .55], ['diya', '#fff0d8', 6.1, 1.12, 0], ['gamla', '#3f7a62', 8.9, .95, 0], ['chand', '#fff4e2', 11.6, .78, 2.1], ['billi', '#2c3350', 14.2, .82, -.35]]
const T = [], base = new THREE.MeshStandardMaterial({ map: wood, roughness: .6 }); let bag = 0
set.forEach(([k, c, x, sc, ry], i) => { const it = items[k], t = { it, x, i }; T[i] = t
  t.el = document.createElement('div'); t.el.className = 'tag'; t.el.innerHTML = `<div><b>${it.name}</b><span>${it.what}, ${inr(it.price)}</span></div><button class="press">Add</button>`; t.btn = t.el.querySelector('button'); t.btn.onclick = () => { document.querySelector('.bag').textContent = `Bag (${++bag})`; t.btn.textContent = 'Added' }; $('tags').append(t.el)
  geo(it).then(g => { const m = bindCap(new THREE.Mesh(g, printed(c, { rough: .6, layer: 56, amp: .2 }))); m.castShadow = m.receiveShadow = true; m.scale.setScalar(sc); m.position.set(x, 0, 0); m.rotation.y = ry; s.add(m); t.m = m; t.top = g.boundingBox.max.y * sc
    if (it.light) { const lift = k === 'chand' ? .34 : .2; m.position.y = lift; t.top += lift; const b = new THREE.Mesh(k === 'chand' ? new THREE.TorusGeometry(.42, .09, 16, 60) : new THREE.CylinderGeometry(.36, .42, .2, 48), base); b.position.set(x, k === 'chand' ? .3 : .1, 0); if (k === 'chand') { b.rotation.x = Math.PI / 2; const f = new THREE.Mesh(new THREE.CylinderGeometry(.42, .5, .22, 48), base); f.position.set(x, .11, 0); f.castShadow = f.receiveShadow = true; s.add(f) } b.castShadow = b.receiveShadow = true; s.add(b); t.L = new THREE.PointLight('#ffa552', 0, 9, 1.6); t.L.position.set(x, t.top * .55, .1); s.add(t.L); t.F = new THREE.PointLight('#ffb468', 0, 7, 1.7); t.F.position.set(x, t.top * .6, 1.5); s.add(t.F); m.castShadow = true }
    if (k === 'gamla') { const p = leafPlant('#4d8f5c', 13); p.position.set(x, .85, 0); p.scale.setScalar(1.15); s.add(p); t.top += .85 } }) })
/* one value drives everything: hour of day */
const keys = [ // t, sun colour, sun power, az, height, hemi, sky, env, exposure
  [0, '#ffd2a0', 3.6, -7.5, 4.2, .55, '#cfe4ff', .42, 1], [.38, '#fff6e6', 3.9, -3, 8, .9, '#e8f4ff', .6, 1], [.62, '#ff9a55', 3.8, 6.5, 3.2, .42, '#ffd9c4', .3, 1], [.76, '#e0567a', .7, 8, 2.2, .22, '#8d86d6', .12, 1], [.86, '#3a4a9a', .12, 8, 3, .17, '#5268c0', .055, 1.05], [1, '#3a4a9a', .1, 8, 3, .15, '#4a60b8', .05, 1.05]]
const ca = new THREE.Color(), cb = new THREE.Color(), st = { p: 0 }
ScrollTrigger.create({ trigger: '#day', start: 'top top', end: 'bottom bottom', onUpdate: q => { st.p = q.progress; document.documentElement.style.setProperty('--fg', q.progress > .7 ? '#ffe9cb' : '#17322f') } })
ScrollTrigger.create({ trigger: '#rest', start: 'top 80px', endTrigger: 'html', end: 'bottom top', toggleClass: { targets: 'header', className: 'solid' } })
const size = () => { const w = cv.clientWidth, h = cv.clientHeight; r.setSize(w, h, false); cam.aspect = w / h; cam.updateProjectionMatrix() }; addEventListener('resize', size); size()
const V = new THREE.Vector3(), h1 = document.querySelector('h1'), lead = document.querySelector('.lead'), night = document.querySelector('.night'); let p = 0, mx = 0, px = 0; addEventListener('pointermove', e => mx = e.clientX / innerWidth - .5)
function frame(dt) {
  p = damp(p, st.p, 7, dt); px = damp(px, mx, 3, dt); const nar = cam.aspect < .85
  let i = keys.findIndex(k => k[0] >= p); i = clamp(i, 1, keys.length - 1); const A = keys[i - 1], B = keys[i], f = clamp((p - A[0]) / (B[0] - A[0]), 0, 1), m = n => A[n] + (B[n] - A[n]) * f
  const go = clamp((p - .06) / .8, 0, 1), end = clamp((p - .86) / .12, 0, 1), e = end * end * (3 - 2 * end)
  const X = nar ? -.0 + go * 14.2 : -1.9 + go * 14.6, cx = X + (( nar ? 11.6 : 8.9) - X) * e, z = (nar ? 11.5 : 9.4) + e * (nar ? 5 : 3.6)
  cam.position.set(cx + px * .5, 1.75, z); cam.lookAt(cx + px * .1, nar ? 1.35 : 1.45 + e * .35, 0)
  sun.color.copy(ca.set(A[1])).lerp(cb.set(B[1]), f); sun.intensity = m(2); sun.position.set(cx + m(3), m(4) + 1.2, 9); sun.target.position.set(cx + .6, 1.3, -1); win.position.copy(sun.position).lerp(sun.target.position, .42); win.lookAt(sun.position)
  hemi.color.copy(ca.set(A[6])).lerp(cb.set(B[6]), f); hemi.intensity = m(5) * 1.5; s.environmentIntensity = m(7); r.toneMappingExposure = m(8)
  const on = clamp((p - .66) / .12, 0, 1); T.forEach(t => { if (t.L) { const k = on * (t.i === 2 ? 1 : clamp((p - .72) / .08, 0, 1)); t.L.intensity = k * 15; t.F.intensity = k * 7; t.m.material.userData.u.uLight.value = k * .95 }
    V.set(t.x, (t.top || 1.5) + .42, 0).project(cam); const sx = (V.x * .5 + .5) * innerWidth, sy = (-V.y * .5 + .5) * cv.clientHeight, near = Math.abs(V.x) < (nar ? .5 : .42) && p > .05 && e < .05; t.o = damp(t.o || 0, near ? 1 : 0, 9, dt); t.el.classList.toggle('on', near); t.el.style.opacity = t.o; t.el.style.visibility = t.o < .02 ? 'hidden' : 'visible'; const hw = t.el.offsetWidth / 2; t.el.style.transform = `translate(${clamp(sx - hw, 10, Math.max(10, innerWidth - hw * 2 - 10))}px,${Math.max(80, sy - 62) + (1 - t.o) * 14}px)` })
  const a = clamp(1 - p / .07, 0, 1); h1.style.opacity = lead.style.opacity = a; h1.style.transform = `translateX(${-(1 - a) * 90}px)`; night.style.opacity = e; night.style.transform = `translateY(${(1 - e) * 24}px)`
  const mins = 7 * 60 + p * 15.5 * 60, hh = mins / 60 | 0; $('clock').textContent = `${(hh + 11) % 12 + 1}:${String((mins % 60 / 5 | 0) * 5).padStart(2, '0')} ${hh < 12 ? 'am' : 'pm'}`
  r.render(s, cam)
}
const run = loop(r, frame); new IntersectionObserver(e => run.active = e[0].isIntersecting).observe(cv)
/* lamp cards photographed live from the same scene */
Promise.all(['diya', 'chand', 'jaali'].map(k => geo(items[k]))).then(gs => { const R = makeRenderer(document.createElement('canvas'), { alpha: false, tone: THREE.ACESFilmicToneMapping }); R.setPixelRatio(1); R.setSize(720, 900, false); const en = studio(R, [['#7f90ff', 2, [-5, 3, 3], [3, 5]], ['#ffb070', 1.5, [5, 2, 2], [2, 4]]], '#0b1020')
  gs.forEach((g, i) => { const k = ['diya', 'chand', 'jaali'][i], S = new THREE.Scene(); S.environment = en; S.background = new THREE.Color(['#33203a', '#16233f', '#2a1730'][i]); const c = new THREE.PerspectiveCamera(26, .8, .1, 30); c.position.set(.4, 1.9, 7.4); c.lookAt(0, .95, 0)
    const m = bindCap(new THREE.Mesh(g, printed(['#ffedcf', '#fff1dc', '#ffcf9a'][i], { layer: 56 }))), sc = 1.75 / g.boundingBox.max.y; m.scale.setScalar(sc); m.castShadow = i === 2; m.material.userData.u.uLight.value = [1.5, 1.35, .3][i]; const f = new THREE.Mesh(new THREE.PlaneGeometry(30, 30), new THREE.MeshStandardMaterial({ color: ['#6a4a6a', '#5a5480', '#86506a'][i], roughness: .8 })); f.rotation.x = -Math.PI / 2; f.receiveShadow = true; const w = f.clone(); w.rotation.x = 0; w.position.z = -2.2; const L = new THREE.PointLight('#ff9f4a', i === 2 ? 17 : 26, 12, 1.6); L.position.set(0, .95, 0); if (i === 2) { L.castShadow = true; L.shadow.mapSize.set(1024, 1024); L.shadow.radius = 9; L.shadow.normalBias = .03 } S.add(m, f, w, L); R.render(S, c)
    const li = document.createElement('li'); li.innerHTML = `<img alt="${items[k].what}, lit" src="${R.domElement.toDataURL('image/jpeg', .9)}"><div>${items[k].name}<b>${inr(items[k].price)}</b></div><span>${items[k].what}</span>`; $('cards').append(li) }); R.dispose(); ScrollTrigger.refresh() })
