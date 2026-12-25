import './s1.css'
import { gsap, ScrollTrigger, smooth, switcher, portrait } from './ui.js'
import { THREE, makeRenderer, studio, loop, printed, bindCap, printDepth, sculpture, wireMat, forms, nozzle, inr, damp, clamp, reduced } from './kit.js'
switcher(1); smooth()
const cv = document.getElementById('gl'), r = makeRenderer(cv), scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(28, 1, .1, 60)
scene.environment = studio(r, [['#fff1dc', 11, [5, 5, 4], [3, 5]], ['#bff5e6', 3.2, [-6, 2, -2], [3, 7]], ['#ffc27a', 4.5, [5, 1, -6], [5, 3]], ['#ffffff', 3, [0, 8, 0], [5, 5]]], '#0b2a2c')
scene.environmentIntensity = .85
const key = new THREE.DirectionalLight('#fff0d8', 2.4); key.position.set(4, 7, 5); key.castShadow = true; key.shadow.mapSize.set(1536, 1536); key.shadow.radius = 5; key.shadow.normalBias = .03; Object.assign(key.shadow.camera, { left: -3, right: 3, top: 3, bottom: -3, far: 20 }); scene.add(key)
const floor = new THREE.Mesh(new THREE.PlaneGeometry(40, 40), new THREE.ShadowMaterial({ opacity: .38 })); floor.rotation.x = -Math.PI / 2; floor.receiveShadow = true; scene.add(floor)
const bg = { c: new THREE.Color('#05292c') }
const rig = { az: -.95, el: .16, dist: 9.3, ty: 1.12, sx: -.17, sy: 0, print: 1.5, spin: 0 }
const turn = new THREE.Group(); scene.add(turn)
const P = [
  { id: 'elephant', name: 'Gaja', price: 899, col: '#ff9a1f', d: 'Elephant with a raised trunk. Holds rings, keys or your phone cable.', s: 1 },
  { id: 'octopus', name: 'Ashta', price: 649, col: '#ff5a6e', d: 'Eight arms, zero deadlines. Sits on a monitor or a bookshelf.', s: 1.05 },
  { id: 'moon', name: 'Chand', price: 1299, col: '#f4ead6', d: 'Moon lamp with craters you can feel. Warm LED, USB-C.', s: 1.02, form: 'moon', light: .8 },
  { id: 'cat', name: 'Billi', price: 549, col: '#cfe3da', d: 'A cat that never needs feeding. Bookend weight inside.', s: 1.05 },
  { id: 'gyroid', name: 'Jaali', price: 1099, col: '#19b59b', d: 'A lattice no mould can make. Drop a tealight LED in the middle.', s: 1.02 }]
let active = 0, shopMode = false
const noz = nozzle(); turn.add(noz); let wire
async function load(i) {
  const p = P[i]; if (p.mesh) return p; p.mesh = 1
  const g = p.form ? { solid: forms[p.form]() } : await sculpture(p.id + (innerWidth < 800 && i ? '-lite' : '')), m = printDepth(bindCap(new THREE.Mesh(g.solid, printed(p.col, { silk: .45, rough: .38, layer: 56, amp: .22 }))))
  m.castShadow = m.receiveShadow = true; m.scale.setScalar(p.s); p.h = g.solid.boundingBox.max.y + .06; p.u = m.material.userData.u; p.u.uPrint.value = 0; p.u.uLight.value = p.light || 0; m.visible = false; turn.add(m); p.mesh = m
  const pos = g.solid.attributes.position, n = 48, bins = Array.from({ length: n }, () => []); for (let k = 0; k < pos.count; k += 3) { const b = clamp(pos.getY(k) / p.h * n | 0, 0, n - 1); bins[b].push([pos.getX(k), pos.getZ(k)]) }
  p.path = bins.map(b => b.sort((a, c) => Math.atan2(a[1], a[0]) - Math.atan2(c[1], c[0])))
  if (!i) { wire = new THREE.LineSegments(g.wire, wireMat('#8ff0dc', .42)); m.add(wire); wire.renderOrder = 2 }
  return p
}
load(0).then(p => { p.u.uPrint.value = reduced ? rig.print : .02; p.mesh.visible = true; cv.classList.add('on'); [1, 2, 3, 4].reduce((q, i) => q.then(() => load(i)), new Promise(s => setTimeout(s, 1200))) })

/* shop list */
const list = document.getElementById('list'), $ = id => document.getElementById(id)
P.forEach((p, i) => { const li = document.createElement('li'), b = document.createElement('button'); b.textContent = p.name; b.onclick = () => pick(i); b.onpointerenter = e => e.pointerType === 'mouse' && pick(i); b.onfocus = () => pick(i); li.append(b); list.append(li) })
function pick(i) { active = i;[...list.querySelectorAll('button')].forEach((b, k) => b.setAttribute('aria-pressed', k === i)); $('pdesc').textContent = P[i].d; $('pprice').textContent = inr(P[i].price); $('add').textContent = 'Add to bag' }
pick(0); let bag = 0; $('add').onclick = () => { document.querySelector('.bag').textContent = `Bag (${++bag})`; $('add').textContent = 'Added' }
const drop = document.querySelector('.drop'), inp = drop.querySelector('input'); inp.onchange = () => $('fname').textContent = inp.files[0]?.name ?? 'Drop a file here, or tap to choose'
drop.ondragover = e => { e.preventDefault(); drop.classList.add('over') }; drop.ondragleave = () => drop.classList.remove('over'); drop.ondrop = e => { e.preventDefault(); drop.classList.remove('over'); inp.files = e.dataTransfer.files; inp.onchange() }

/* scroll story */
const pt = portrait(), st = (t, start, end) => ({ trigger: t, start, end, scrub: true })
const col = (c, t, s = 'top bottom', e = 'top top') => { const k = new THREE.Color(c); gsap.to(bg.c, { r: k.r, g: k.g, b: k.b, ease: 'none', immediateRender: false, scrollTrigger: st(t, s, e) }) }
const go = (v, t, s = 'top bottom', e = 'top top') => gsap.to(rig, { ...v, ease: 'none', immediateRender: false, overwrite: false, scrollTrigger: st(t, s, e) })
gsap.fromTo('h1', { '--w': '100%' }, { '--w': '55%', ease: 'none', scrollTrigger: st('.hero', 'top top', 'bottom top') })
go({ az: -.42, el: .1, dist: 7.6, print: 2.36, sx: pt ? 0 : .17, sy: pt ? .17 : 0 }, '#b1', 'top bottom', 'center center'); col('#0b3d52', '#b1')
go({ az: .5, el: .52, dist: 7.4, print: 1.32, sx: pt ? 0 : -.2, sy: pt ? .17 : 0 }, '#b2', 'top bottom', 'center center'); col('#4a1230', '#b2')
go({ az: .45, el: .1, dist: 9, print: 2.36, sx: pt ? 0 : -.2, sy: pt ? .2 : .06 }, '#shop'); col('#2b1650', '#shop')
go({ az: -.55, print: .98, dist: pt ? 11 : 9, sx: pt ? 0 : -.26, sy: pt ? .3 : 0 }, '#custom', 'top bottom', 'top center'); col('#0a4a3c', '#custom')
ScrollTrigger.create({ trigger: '#shop', start: 'top 55%', endTrigger: '#custom', end: 'top 45%', onToggle: s => shopMode = s.isActive })

/* pointer parallax + drag to spin */
let mx = 0, my = 0, px = 0, py = 0; addEventListener('pointermove', e => { mx = e.clientX / innerWidth - .5; my = e.clientY / innerHeight - .5 })
const size = () => { const w = innerWidth, h = cv.clientHeight; r.setSize(w, h, false); cam.aspect = w / h; cam.updateProjectionMatrix() }; addEventListener('resize', size); size()
let prevShown = 0
loop(r, (dt, t) => {
  px = damp(px, mx, 3, dt); py = damp(py, my, 3, dt)
  const want = shopMode ? active : 0, cur = P[prevShown], tgt = P[want]
  P.forEach((p, i) => { if (!p.u) return; const v = p.u.uPrint; if (i !== want) { v.value = damp(v.value, -.1, 11, dt); if (v.value < .04) p.mesh.visible = false } else if (P.every((q, k) => k === want || !q.u || !q.mesh.visible)) { p.mesh.visible = true; if (v.value < 0) v.value = 0; const goal = shopMode ? p.h : rig.print; v.value = damp(v.value, goal, shopMode ? 2.6 : 3.4, dt) } })
  const A = P.find(p => p.u && p.mesh.visible) ?? tgt
  if (A.u) { const y = A.u.uPrint.value, live = y < A.h - .08 && y > .02; if (wire) { wire.material.userData.u.uPrint.value = P[0].u.uPrint.value; wire.visible = !shopMode }
    noz.visible = live; A.u.uHotOn.value = damp(A.u.uHotOn.value, live ? 1 : 0, 5, dt)
    if (live) { const b = A.path[clamp(y / A.h * 48 | 0, 0, 47)]; if (b.length) { const q = b[(t * .22 % 1) * b.length | 0]; noz.position.x = damp(noz.position.x, q[0] * A.s, 9, dt); noz.position.z = damp(noz.position.z, q[1] * A.s, 9, dt) } noz.position.y = y * A.s + .012 } }
  turn.rotation.y = shopMode ? turn.rotation.y + dt * .28 : damp(turn.rotation.y % 6.2832, 0, 3, dt)
  const d = rig.dist * (cam.aspect < .85 ? 1.6 : 1), az = rig.az + px * .22, el = clamp(rig.el - py * .1, .02, 1.2)
  cam.position.set(Math.sin(az) * Math.cos(el) * d, rig.ty + Math.sin(el) * d, Math.cos(az) * Math.cos(el) * d); cam.lookAt(0, rig.ty, 0)
  const w = innerWidth, h = cv.clientHeight, heroY = cam.aspect < .85 && scrollY < innerHeight ? .14 * (1 - scrollY / innerHeight) : 0; cam.setViewOffset(w, h, (cam.aspect < .85 ? 0 : rig.sx) * w, rig.sy * h + heroY * h, w, h)
  document.body.style.backgroundColor = '#' + bg.c.getHexString(); r.render(scene, cam)
})
