/* Home page: one canvas draws the big product and every live tile. */
import gsap from 'gsap'
import { THREE, makeRenderer, studio, loop, printed, bindCap, printDepth, nozzle, leafPlant, damp, reduced, glowOf, shapeOf } from './kit.js'

export function createHome({ canvas, stage, tiles, onShown }) {
  const r = makeRenderer(canvas); r.setClearColor(0, 0); r.autoClear = false
  const env = studio(r, [['#fff', 9, [4, 6, 5], [4, 4]], ['#fff', 5, [-6, 3, 2], [3, 6]], ['#fff', 7, [0, 4, -7], [8, 2]]], '#7d7d7d')
  const set = fov => {
    const s = new THREE.Scene(), c = new THREE.PerspectiveCamera(fov, 1, .1, 60), k = new THREE.DirectionalLight('#fff', 2.1)
    s.environment = env; s.environmentIntensity = .8; k.position.set(3, 7, 5); s.add(k); return { s, c, k }
  }
  const lamp = (v, on) => { v.k.intensity = on ? .7 : 2.1; v.s.environmentIntensity = on ? .3 : .8 }

  /* ---------- the big product ---------- */
  const hero = set(26), pivot = new THREE.Group(), noz = nozzle(), entry = { turn: 0 }
  hero.k.castShadow = true; hero.k.shadow.mapSize.set(1024, 1024); hero.k.shadow.radius = 6; hero.k.shadow.normalBias = .03
  Object.assign(hero.k.shadow.camera, { left: -3, right: 3, top: 3, bottom: -3 })
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(20, 20), new THREE.ShadowMaterial({ opacity: .24 })); floor.rotation.x = -Math.PI / 2; floor.receiveShadow = true
  hero.s.add(pivot, noz, floor); noz.visible = false
  let mesh, u, top = 2, rot = .6, spin = 0, now = '#fff', drag = null, dead = false, turn = 0, shown = false
  const made = new Map()
  async function meshOf(p) {
    if (!made.has(p.slug)) {
      const g = await shapeOf(p), m = printDepth(bindCap(new THREE.Mesh(g, printed('#fff', { silk: .4, rough: .36, layer: 56 })))), b = g.boundingBox
      m.castShadow = m.receiveShadow = true; m.scale.setScalar(2.2 / Math.max(b.max.y, (b.max.x - b.min.x) * .8)); m.userData.top = b.max.y + .03; made.set(p.slug, m)
    }
    return made.get(p.slug)
  }
  const down = e => { drag = e.clientX; stage.setPointerCapture(e.pointerId) }
  const move = e => { if (drag === null) return; spin = (e.clientX - drag) * .5; rot += (e.clientX - drag) * .009; drag = e.clientX }
  const up = () => { drag = null }
  stage.addEventListener('pointerdown', down); stage.addEventListener('pointermove', move); stage.addEventListener('pointerup', up); stage.addEventListener('pointercancel', up)

  /* ---------- tiles ---------- */
  const views = tiles.map(({ el, item, hex }, i) => {
    const v = set(24); v.el = el; v.rot = [.4, -.2, .7, .1, .55, -.1, .3, .6][i % 8]; v.spin = .25
    v.over = () => { v.hover = 1 }; v.out = () => { v.hover = 0 }; el.addEventListener('pointerenter', v.over); el.addEventListener('pointerleave', v.out)
    v.io = new IntersectionObserver(async e => {
      if (!e[0].isIntersecting) return
      v.io.disconnect(); const g = await shapeOf(item, true).catch(() => null); if (!g || dead) return
      const m = bindCap(new THREE.Mesh(g, printed(hex, { silk: .35, layer: 50 }))), b = g.boundingBox, s = 2 / Math.max(b.max.y, (b.max.x - b.min.x) * .85), mu = m.material.userData.u
      m.scale.setScalar(s); m.position.y = -b.max.y * s / 2; v.g = new THREE.Group(); v.g.add(m)
      if (item.plant) { const p = leafPlant('#1f7a45'); m.scale.multiplyScalar(.68); m.position.y = -.66; p.scale.setScalar(.78); p.position.y = m.position.y + .95; v.g.add(p) }
      v.s.add(v.g); if (item.light) { mu.uLight.value = .8; glowOf(mu, hex); lamp(v, true) }
      el.classList.add('live')
      if (!reduced) { mu.uPrint.value = 0; gsap.to(mu.uPrint, { value: b.max.y + .05, duration: 1.7, ease: 'power1.inOut' }) }
    }, { rootMargin: '0px 0px -8% 0px' }); v.io.observe(el)
    return v
  })

  /* shapes made by a formula are worked out now, while the big product is still loading, so scrolling never waits for them */
  ;(async () => { for (const { item } of tiles) if (item.form) { await new Promise(ok => setTimeout(ok)); if (dead) return; await shapeOf(item, true).catch(() => {}) } })()

  const size = () => r.setSize(innerWidth, canvas.clientHeight, false); addEventListener('resize', size); size()
  function frame(v, el, W, H) {
    const b = el.getBoundingClientRect(); if (b.bottom < 0 || b.top > H || b.width < 1) return false
    r.setViewport(b.left, H - b.bottom, b.width, b.height); r.setScissor(b.left, Math.max(0, H - b.bottom), b.width, b.height)
    v.c.aspect = b.width / b.height; v.c.updateProjectionMatrix(); return true
  }
  const run = loop(r, (dt, t) => {
    const H = canvas.clientHeight, W = innerWidth
    canvas.style.transform = `translateY(${scrollY}px)`; r.setScissorTest(false); r.clear(); r.setScissorTest(true)
    if (drag === null) { rot += spin * dt; spin = damp(spin, 0, 2.2, dt) }
    const narrow = W / innerHeight < .85; hero.c.position.set(0, 2.3, narrow ? 16.5 : 9.6); hero.c.lookAt(0, narrow ? .45 : .72, 0)
    if (mesh) {
      pivot.rotation.y = rot - entry.turn + (reduced ? 0 : Math.sin(t * .55) * .28)
      const y = u.uPrint.value, live = y > .03 && y < top - .03; noz.visible = live; u.uHotOn.value = live ? 1 : 0
      if (live) noz.position.set(Math.cos(t * 9) * .5, y * mesh.scale.x, Math.sin(t * 9) * .4)
    }
    if (frame(hero, stage, W, H)) r.render(hero.s, hero.c)
    if (!shown && mesh && u.uPrint.value > top * .12) { shown = true; onShown?.() } // the 3D is really on screen now
    for (const v of views) {
      if (!v.g || !frame(v, v.el, W, H)) continue
      v.spin = damp(v.spin, v.hover ? 2.2 : reduced ? 0 : .25, 4, dt); v.rot += v.spin * dt; v.g.rotation.y = v.rot
      const wide = v.c.aspect > 1.4, slim = v.el.clientWidth < 220
      v.c.position.set(0, 1, wide ? 6.6 : slim ? 9.2 : 7.6); v.c.lookAt(wide ? -.7 : 0, slim ? .28 : .06, 0); r.render(v.s, v.c)
    }
  })

  return {
    load: meshOf,
    async leave() { if (mesh && !reduced) await gsap.to(u.uPrint, { value: -.05, duration: .42, ease: 'power2.in' }) },
    async enter(p, hex) {
      const my = ++turn, next = await meshOf(p); if (dead || my !== turn) return // a newer choice wins
      if (mesh) pivot.remove(mesh)
      mesh = next; u = mesh.material.userData.u; top = mesh.userData.top; now = hex
      gsap.killTweensOf([u.uPrint, u.uSwap, entry]); mesh.material.color.set(hex); u.uInfill.value.set(hex); u.uSwap.value = 99; u.uPrint.value = reduced ? top : 0
      u.uLight.value = p.light ? .8 : 0; glowOf(u, hex); lamp(hero, !!p.light); pivot.add(mesh); spin = 0; rot = .55
      if (!reduced) { gsap.to(u.uPrint, { value: top, duration: 2.1, ease: 'power1.inOut' }); gsap.fromTo(entry, { turn: 2.6 }, { turn: 0, duration: 2.2, ease: 'power3.out' }) }
    },
    colour(hex) {
      if (!mesh || hex === now) return
      u.uOld.value.set(now); now = hex; mesh.material.color.set(hex); u.uInfill.value.set(hex); glowOf(u, hex); gsap.killTweensOf(u.uSwap)
      if (u.uPrint.value < top - .05 || reduced) u.uSwap.value = 99
      else gsap.fromTo(u.uSwap, { value: 0 }, { value: top + .1, duration: 1, ease: 'power2.inOut', onComplete: () => { u.uSwap.value = 99 } })
    },
    destroy() {
      dead = true; run.active = false; removeEventListener('resize', size); if (u) gsap.killTweensOf([u.uPrint, u.uSwap, entry])
      stage.removeEventListener('pointerdown', down); stage.removeEventListener('pointermove', move); stage.removeEventListener('pointerup', up); stage.removeEventListener('pointercancel', up)
      for (const v of views) { v.io.disconnect(); v.el.removeEventListener('pointerenter', v.over); v.el.removeEventListener('pointerleave', v.out); v.el.classList.remove('live') }
      made.forEach(m => m.material.dispose()); r.dispose()
    },
  }
}
