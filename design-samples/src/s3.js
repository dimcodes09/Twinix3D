import './s3.css'
import * as C from 'cannon-es'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { gsap, smooth, switcher, portrait } from './ui.js'
import { THREE, makeRenderer, studio, loop, printed, bindCap, inr, damp, clamp, reduced } from './kit.js'
import { items, geo } from './catalog.js'
switcher(3); smooth()
const $ = i => document.getElementById(i), cv = $('gl'), r = makeRenderer(cv), s = new THREE.Scene(), cam = new THREE.PerspectiveCamera(30, 1, .1, 80)
s.environment = studio(r, [['#fff', 9, [4, 7, 4], [4, 4]], ['#fff', 5, [-6, 4, 2], [3, 6]], ['#fff', 5, [0, 4, -7], [8, 2]]], '#8a8f9c'); s.environmentIntensity = .7
const sun = new THREE.DirectionalLight('#fff6ea', 2.5); sun.position.set(-4, 11, 4); sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); sun.shadow.radius = 5; sun.shadow.normalBias = .04; Object.assign(sun.shadow.camera, { left: -7, right: 7, top: 7, bottom: -7, far: 30 }); s.add(sun)
const pt = portrait(), BW = pt ? 5.6 : 8.6, BD = pt ? 7 : 6.4, off = pt ? 0 : 1.7
const tx = document.createElement('canvas'); tx.width = 1024; tx.height = Math.round(1024 * BD / BW); { const c = tx.getContext('2d'), u = 1024 / (BW * 2); c.fillStyle = '#1f3dff'; c.fillRect(0, 0, 1024, tx.height); for (let i = 0; i * u < 1100; i++) { c.strokeStyle = i % 4 ? '#ffffff30' : '#ffffff80'; c.lineWidth = i % 4 ? 1.5 : 2.5; c.beginPath(); c.moveTo(i * u, 0); c.lineTo(i * u, 2000); c.moveTo(0, i * u); c.lineTo(1024, i * u); c.stroke() } c.font = '800 34px "Gabarito Variable"' }
document.fonts.load('800 34px "Gabarito Variable"').then(() => { const c = tx.getContext('2d'), h = tx.height; c.fillStyle = '#fff'; c.fillText('TWINIX 3D   220 × 220 mm', 30, h - 30); tex.needsUpdate = true })
const tex = new THREE.CanvasTexture(tx); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 8
const bed = new THREE.Group(); bed.position.x = off; s.add(bed)
const plate = new THREE.Mesh(new RoundedBoxGeometry(BW + .5, .3, BD + .5, 5, .12), new THREE.MeshStandardMaterial({ color: '#c3cbdc', metalness: .5, roughness: .4 })); plate.position.y = -.17; plate.castShadow = plate.receiveShadow = true
const top = new THREE.Mesh(new THREE.PlaneGeometry(BW, BD), new THREE.MeshStandardMaterial({ map: tex, roughness: .7 })); top.rotation.x = -Math.PI / 2; top.position.y = .001; top.receiveShadow = true; bed.add(plate, top)
const gnd = new THREE.Mesh(new THREE.PlaneGeometry(80, 80), new THREE.ShadowMaterial({ opacity: .16 })); gnd.rotation.x = -Math.PI / 2; gnd.position.y = -1; gnd.receiveShadow = true; s.add(gnd)
const W = new C.World({ gravity: new C.Vec3(0, -16, 0) }); W.allowSleep = true; W.defaultContactMaterial.restitution = .28; W.defaultContactMaterial.friction = .5
const wall = (x, z, ry) => { const b = new C.Body({ mass: 0, shape: new C.Plane() }); b.position.set(x, 0, z); b.quaternion.setFromEuler(0, ry, 0); W.addBody(b) }, fb = new C.Body({ mass: 0, shape: new C.Plane() }); fb.quaternion.setFromEuler(-Math.PI / 2, 0, 0); W.addBody(fb)
wall(off - BW / 2, 0, Math.PI / 2); wall(off + BW / 2, 0, -Math.PI / 2); wall(0, -BD / 2, 0); wall(0, BD / 2, Math.PI)
const cols = { gaja: '#ff9a1a', ashta: '#ff4f86', billi: '#fff4e0', chand: '#f7ead0', jaali: '#15b48c', lehar: '#c7a4ff', gamla: '#ff5a36', diya: '#ffd23d' }
const O = [], keys = Object.keys(items); let spin = 0; let sel = null, grab = null, bag = 0
const drop = o => { o.b.type = C.Body.DYNAMIC; o.b.collisionResponse = true; o.b.wakeUp() }
Promise.all(keys.map(k => geo(items[k], true))).then(gs => gs.forEach((g0, i) => {
  const k = keys[i], g = g0, b = g.boundingBox, sc = (k === 'gaja' ? 1.75 : k === 'gamla' ? 1.1 : 1.5) / b.max.y * (pt ? .78 : .88), c = b.getCenter(new THREE.Vector3()), h = b.getSize(new THREE.Vector3()).multiplyScalar(sc / 2)
  const m = bindCap(new THREE.Mesh(g, printed(cols[k], { rough: .5, layer: 48, amp: .2 }))); m.castShadow = m.receiveShadow = true; m.scale.setScalar(sc); m.position.copy(c).multiplyScalar(-sc); if (items[k].light) m.material.userData.u.uLight.value = .18
  const G = new THREE.Group(); G.add(m); s.add(G); const hit = new THREE.Mesh(new THREE.BoxGeometry(h.x * 2, h.y * 2, h.z * 2), new THREE.MeshBasicMaterial({ visible: false })); G.add(hit)
  const B = new C.Body({ mass: 1, linearDamping: .12, angularDamping: .35, sleepSpeedLimit: .25 }); if (k === 'chand' || k === 'jaali') B.addShape(new C.Sphere(h.y)); else if (items[k].form) B.addShape(new C.Cylinder(h.x * .92, h.x * .8, h.y * 2, 14)); else if (k === 'ashta') { B.addShape(new C.Cylinder(h.x * .85, h.x * .85, h.y * .42, 12), new C.Vec3(0, -h.y * .79, 0)); B.addShape(new C.Sphere(h.x * .4), new C.Vec3(0, h.y - h.x * .4, 0)) } else B.addShape(new C.Box(new C.Vec3(h.x * (k === 'gaja' ? .62 : .75), h.y, h.z * .8)))
  const col = pt ? 2 : 4; B.position.set(off + ((i % col) - (col - 1) / 2) * (BW / col) * .92, reduced ? h.y + .02 : 3 + (i * 5 % 8) * .8, (pt ? (i / 2 | 0) - 1.5 : (i / 4 | 0) - .5) * (pt ? 1.7 : 3)); B.quaternion.setFromEuler(reduced ? 0 : (i % 3 - 1) * .12, [.5, -.4, -.3, 0, 0, 0, 0, 0][i], reduced ? 0 : .08); W.addBody(B)
  const o = { k, it: items[k], G, b: B, hit, h }; hit.userData.o = o; O[i] = o
  const bt = document.createElement('button'); bt.innerHTML = `<i style="--c:${cols[k]}"></i>${items[k].name}`; bt.onclick = () => pick(o); $('rail').append(bt)
}))
function pick(o) { if (sel === o) return; if (sel) drop(sel); sel = o; o.b.type = C.Body.KINEMATIC; o.b.collisionResponse = false; o.b.velocity.setZero(); o.b.angularVelocity.setZero(); o.t0 = spin; $('n').textContent = o.it.name; $('w').textContent = o.it.what; $('add').textContent = `Add to bag, ${inr(o.it.price)}`; $('sheet').classList.add('on'); $('sheet').setAttribute('aria-hidden', false) }
function put() { if (!sel) return; sel.b.velocity.set(0, 0, 0); sel.b.angularVelocity.set(1, 2, .5); drop(sel); sel = null; $('sheet').classList.remove('on'); $('sheet').setAttribute('aria-hidden', true) }
$('close').onclick = put; addEventListener('keydown', e => e.key === 'Escape' && put()); $('add').onclick = () => { document.querySelector('.bag').textContent = `Bag (${++bag})`; $('add').textContent = 'Added' }
document.querySelectorAll('.sizes button').forEach((b, i, a) => b.onclick = () => { a.forEach(x => x.setAttribute('aria-pressed', x === b)); if (sel) gsap.to(sel.G.scale, { x: [.75, 1, 1.25][i], y: [.75, 1, 1.25][i], z: [.75, 1, 1.25][i], duration: .5, ease: 'back.out(2)' }) })
$('shake').onclick = () => { if (!reduced) gsap.fromTo(bed.position, { x: off - .14 }, { x: off, duration: .7, ease: 'elastic.out(1.4,.18)' }); O.forEach(o => { if (o === sel) return; o.b.wakeUp(); o.b.velocity.set((Math.random() - .5) * 5, 5 + Math.random() * 3.5, (Math.random() - .5) * 5); o.b.angularVelocity.set((Math.random() - .5) * 9, (Math.random() - .5) * 9, (Math.random() - .5) * 9) }) }
const rc = new THREE.Raycaster(), v2 = new THREE.Vector2(), pl = new THREE.Plane(new THREE.Vector3(0, 1, 0), -1.7), hitP = new THREE.Vector3()
const cast = e => { const q = cv.getBoundingClientRect(); v2.set((e.clientX - q.left) / q.width * 2 - 1, 1 - (e.clientY - q.top) / q.height * 2); rc.setFromCamera(v2, cam) }
cv.onpointerdown = e => { if (grab) return; cast(e); const h = rc.intersectObjects(O.filter(o => o !== sel).map(o => o.hit))[0]; if (!h) { put(); return } grab = { o: h.object.userData.o, x: e.clientX, y: e.clientY, t: e.timeStamp, id: e.pointerId, mv: 0 }; rc.ray.intersectPlane(pl, hitP); grab.p = hitP.clone(); cv.setPointerCapture(e.pointerId); cv.classList.add('g') }
cv.onpointermove = e => { if (!grab) { return } if (e.pointerId !== grab.id) return; cast(e); if (rc.ray.intersectPlane(pl, hitP)) grab.p.copy(hitP); grab.mv = Math.max(grab.mv, Math.hypot(e.clientX - grab.x, e.clientY - grab.y)) }
cv.onpointerup = cv.onpointercancel = e => { if (!grab || e.pointerId !== grab.id) return; const g = grab; grab = null; cv.classList.remove('g'); if (g.mv < 7 && e.timeStamp - g.t < 400) pick(g.o) }
const size = () => { const w = cv.clientWidth, h = cv.clientHeight; r.setSize(w, h, false); cam.aspect = w / h; cam.updateProjectionMatrix() }; addEventListener('resize', size); size()
const camP = new THREE.Vector3(), tp = new THREE.Vector3(), tq = new THREE.Quaternion(), eu = new THREE.Euler()
let mx = 0; addEventListener('pointermove', e => mx = e.clientX / innerWidth - .5)
const run = loop(r, (dt, t) => {
  spin += dt
  if (grab) { const b = grab.o.b; b.wakeUp(); const lim = (v, a, c) => clamp(v, a, c); const gx = lim(grab.p.x, off - BW / 2 + .5, off + BW / 2 - .5), gz = lim(grab.p.z, -BD / 2 + .5, BD / 2 - .5); if (grab.mv > 6) { b.velocity.set((gx - b.position.x) * 13, (1.7 - b.position.y) * 13, (gz - b.position.z) * 13); b.angularVelocity.scale(.92, b.angularVelocity) } }
  W.step(1 / 60, dt, 3)
  for (const o of O) { if (!o) continue
    if (o === sel) { tp.set(pt ? 0 : off - .9, pt ? 4.6 : 3.5, pt ? .4 : 1.6); o.b.position.set(damp(o.b.position.x, tp.x, 6, dt), damp(o.b.position.y, tp.y, 6, dt), damp(o.b.position.z, tp.z, 6, dt)); eu.set(-.35, Math.sin((spin - o.t0) * .9) * .7, 0); tq.setFromEuler(eu); const q = new THREE.Quaternion().copy(o.b.quaternion).slerp(tq, 1 - Math.exp(-7 * dt)); o.b.quaternion.set(q.x, q.y, q.z, q.w) }
    else if (o.b.position.y < -4 || Math.abs(o.b.position.x - off) > BW) { o.b.position.set(off, 6, 0); o.b.velocity.setZero() }
    o.G.position.copy(o.b.position); o.G.quaternion.copy(o.b.quaternion) }
  camP.set(mx * .9, pt ? 21 : 11.6, pt ? 12 : 11.6); cam.position.lerp(camP, 1 - Math.exp(-3 * dt)); if (!run0) { cam.position.copy(camP); run0 = 1 } cam.lookAt(pt ? 0 : .3, pt ? 0 : .15, pt ? -.1 : .35); r.render(s, cam)
}); var run0 = 0
new IntersectionObserver(e => run.active = e[0].isIntersecting).observe(cv)
