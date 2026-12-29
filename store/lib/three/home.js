/* Home page: one canvas draws the big product and every live tile. */
import gsap from 'gsap'
import { THREE, makeRenderer, studio, loop, piece, bed, nozzle, follow, leafPlant, pageLight, aim, centre, clamp, damp, fitting, reduced, shapeOf, LIGHT, DIM, shadowOf } from './kit.js'

const breathe = () => new Promise(ok => setTimeout(ok)) // lets the page answer a tap between two heavy steps
export async function createHome({ canvas, stage, tiles, onShown, gone = () => false }) {
  const r = makeRenderer(canvas); r.setClearColor(0, 0); r.autoClear = false; await breathe()
  const env = studio(r), small = innerWidth < 800, fine = matchMedia('(hover: hover) and (pointer: fine)').matches; await breathe()
  if (gone()) { r.dispose(); throw Error('left the page') }
  const set = fov => {
    const s = new THREE.Scene(), c = new THREE.PerspectiveCamera(fov, 1, .1, 60), k = new THREE.DirectionalLight('#fff', LIGHT.key)
    s.environment = env; s.environmentIntensity = LIGHT.env; k.position.set(3, 7, 5); s.add(k); return { s, c, k }
  }
  const dim = (v, on) => { const l = on ? DIM : LIGHT; v.k.intensity = l.key; v.s.environmentIntensity = l.env }
  let until = 0; const wake = ms => { until = Math.max(until, performance.now() + ms) } // draws at full speed for a while

  /* ---------- the big product ---------- */
  const hero = set(26), pivot = new THREE.Group(), noz = nozzle(), entry = { turn: 0, lift: 9 }, floor = bed()
  shadowOf(r, hero.k)
  hero.s.add(pivot, noz, floor); noz.visible = false
  let one, u, top = 2, rot = .55, spin = 0, now = '#fff', drag = null, dead = false, turn = 0, shown = false, head = 0, since = 0
  const lean = { x: 0, y: 0, wantX: 0, wantY: 0, tilt: 0 }, made = new Map()
  async function pieceOf(p) {
    if (!made.has(p.slug)) made.set(p.slug, shapeOf(p).then(async g => {
      const o = piece(g, '#fff', { layer: 56 }); o.scale.setScalar(fitting(g.boundingBox)); centre(o, g.boundingBox); o.lamp(!!p.light, '#fff')
      await r.compileAsync(o, hero.c, hero.s); return o // the graphics chip prepares it beside the page
    }).catch(e => { made.delete(p.slug); throw e }))
    return made.get(p.slug)
  }
  const down = e => { drag = [e.clientX, e.clientY]; stage.setPointerCapture(e.pointerId); wake(4000) }
  const move = e => {
    if (drag) { const dx = e.clientX - drag[0]; spin = dx * .5; rot += dx * .009; if (e.pointerType === 'mouse') lean.tilt = clamp(lean.tilt + (e.clientY - drag[1]) * .0035, -.13, .6); drag = [e.clientX, e.clientY]; wake(2500) }
    else if (fine && !reduced) { lean.wantX = e.clientX / innerWidth * 2 - 1; lean.wantY = e.clientY / innerHeight * 2 - 1 }
  }
  const up = () => { drag = null }, rest = () => { lean.wantX = lean.wantY = 0 }
  stage.addEventListener('pointerdown', down); stage.addEventListener('pointermove', move); stage.addEventListener('pointerup', up); stage.addEventListener('pointercancel', up); stage.addEventListener('pointerleave', rest)

  /* ---------- tiles ---------- */
  const views = tiles.map(({ el, item, hex }, i) => {
    const v = set(24); v.el = el; v.rot = [.4, -.2, .7, .1, .55, -.1, .3, .6][i % 8]; v.spin = .25
    v.over = () => { v.hover = 1 }; v.out = () => { v.hover = 0 }; el.addEventListener('pointerenter', v.over); el.addEventListener('pointerleave', v.out)
    v.io = new IntersectionObserver(async e => {
      if (!e[0].isIntersecting) return
      v.io.disconnect(); const g = await shapeOf(item, true).catch(() => null); if (!g || dead) return
      const m = piece(g, hex, { layer: 50 }), b = g.boundingBox, s = 2 / Math.max(b.max.y, (b.max.x - b.min.x) * .85)
      m.scale.setScalar(s); centre(m, b); m.position.y = -b.max.y * s / 2; v.g = new THREE.Group(); v.g.add(m)
      if (item.plant) { const p = leafPlant(); m.scale.multiplyScalar(.64); centre(m, b); m.position.y = -.98; p.scale.setScalar(.84); p.position.y = m.position.y + b.max.y * m.scale.x * .8; v.g.add(p) }
      m.lamp(!!item.light, hex); if (item.light) dim(v, true); pageLight(el, () => [m.room])(1)
      await r.compileAsync(v.g, v.c, v.s).catch(() => {}); if (dead) return m.free()
      v.one = m; v.s.add(v.g); el.classList.add('live'); wake(2200)
      if (!reduced) { m.u.uPrint.value = 0; gsap.to(m.u.uPrint, { value: m.top, duration: 1.7, ease: 'power1.inOut', onComplete: () => { m.u.uHotOn.value = 0 } }) } else m.grow()
    }, { rootMargin: '0px 0px -8% 0px' }); v.io.observe(el)
    return v
  })

  const size = () => { r.setSize(innerWidth, canvas.clientHeight, false); wake(500) }, scrolled = () => wake(400); addEventListener('resize', size); addEventListener('scroll', scrolled, { passive: true }); size()
  function frame(v, el, W, H) {
    const b = el.getBoundingClientRect(); if (b.bottom < 0 || b.top > H || b.width < 1) return false
    r.setViewport(b.left, H - b.bottom, b.width, b.height); r.setScissor(b.left, Math.max(0, H - b.bottom), b.width, b.height)
    v.c.aspect = b.width / b.height; v.c.updateProjectionMatrix(); return true
  }
  const light = pageLight(stage, () => [floor.userData.room, one?.room])
  const run = loop(r, (dt, t) => {
    const H = canvas.clientHeight, W = innerWidth
    canvas.style.transform = `translateY(${scrollY}px)`; r.setScissorTest(false); r.clear(); r.setScissorTest(true)
    if (!drag) { rot += spin * dt; spin = damp(spin, 0, 2.2, dt); lean.tilt = damp(lean.tilt, 0, 1.1, dt) }
    lean.x = damp(lean.x, lean.wantX, 3.5, dt); lean.y = damp(lean.y, lean.wantY, 3.5, dt); since += dt
    const narrow = W / innerHeight < .85; aim(hero.c, 2.3, narrow ? 17.2 : 9.6, narrow ? .45 : .72, lean.tilt + lean.y * .035)
    if (one) {
      pivot.rotation.y = rot - entry.turn + lean.x * .13 + (reduced ? 0 : Math.sin(since * .55) * .28); light(dt); one.grow()
      const y = u.uPrint.value, live = y > .03 && y < top - .03; u.uHotOn.value = live ? 1 : Math.max(0, u.uHotOn.value - dt * 4)
      noz.visible = entry.lift < 5; if (noz.visible) { head += dt * 9; follow(noz, one, pivot, head, dt); noz.position.y = clamp(y, 0, top - .03) * one.scale.x + entry.lift }
    }
    if (frame(hero, stage, W, H)) r.render(hero.s, hero.c)
    if (!shown && one) { shown = true; onShown?.() } // the picture makes way as the print head comes down
    for (const v of views) {
      if (!v.one || !frame(v, v.el, W, H)) continue
      v.spin = damp(v.spin, v.hover ? 2.2 : reduced ? 0 : .25, 4, dt); v.rot += v.spin * dt; v.g.rotation.y = v.rot; v.one.u.uNoz.value = t * 9; v.one.grow()
      const wide = v.c.aspect > 1.4, slim = v.el.clientWidth < 220
      v.c.position.set(0, 1.5, wide ? 6.5 : slim ? 9.1 : 7.5); v.c.lookAt(wide ? -.7 : 0, slim ? .28 : .02, 0); r.render(v.s, v.c)
    }
  }, () => small && performance.now() > until)

  return {
    load: pieceOf,
    async leave() { if (!one || reduced) return; wake(1500); gsap.killTweensOf(entry); gsap.to(entry, { lift: 6, duration: .4, ease: 'power2.in' }); await gsap.to(u.uPrint, { value: -.05, duration: .42, ease: 'power2.in', overwrite: true }) },
    async enter(p, hex) {
      const my = ++turn, next = await pieceOf(p); if (dead || my !== turn) return // a newer choice wins
      if (one) pivot.remove(one)
      one = next; u = one.u; top = one.top; now = hex; wake(4200)
      gsap.killTweensOf([u.uPrint, u.uSwap, entry]); one.mesh.material.color.set(hex); u.uInfill.value.set(hex); u.uSwap.value = 99; u.uPrint.value = reduced ? top : 0; noz.colour(hex)
      one.lamp(!!p.light, hex); dim(hero, !!p.light); floor.material.opacity = (p.light ? DIM : LIGHT).bed; pivot.add(one); spin = 0; rot = .55; since = 0; entry.lift = 9
      if (reduced) { entry.turn = 0; return }
      /* the head comes down, prints, and goes back up */
      gsap.fromTo(entry, { turn: 2.6 }, { turn: 0, duration: 2.4, ease: 'power3.out' }); gsap.fromTo(entry, { lift: 3 }, { lift: 0, duration: .5, ease: 'power3.out' })
      gsap.to(u.uPrint, { value: top, duration: 2.1, delay: .26, ease: 'power1.inOut' }); gsap.to(entry, { lift: 6, duration: .9, delay: 2.3, ease: 'power2.in' })
    },
    colour(hex) {
      if (!one || hex === now) return
      wake(1600); u.uOld.value.set(now); now = hex; one.mesh.material.color.set(hex); u.uInfill.value.set(hex); one.lamp(u.uLight.value > 0, hex); noz.colour(hex); gsap.killTweensOf(u.uSwap)
      if (u.uPrint.value < top - .05 || reduced) u.uSwap.value = 99
      else gsap.fromTo(u.uSwap, { value: 0 }, { value: top + .1, duration: 1, ease: 'power2.inOut', onComplete: () => { u.uSwap.value = 99 } })
    },
    destroy() {
      dead = true; run.end(); removeEventListener('resize', size); removeEventListener('scroll', scrolled); if (u) gsap.killTweensOf([u.uPrint, u.uSwap, entry])
      stage.removeEventListener('pointerdown', down); stage.removeEventListener('pointermove', move); stage.removeEventListener('pointerup', up); stage.removeEventListener('pointercancel', up); stage.removeEventListener('pointerleave', rest)
      for (const v of views) { v.io.disconnect(); if (v.one) { gsap.killTweensOf(v.one.u.uPrint); v.one.free() } v.el.removeEventListener('pointerenter', v.over); v.el.removeEventListener('pointerleave', v.out); v.el.classList.remove('live') }
      made.forEach(m => m.then(o => o.free(), () => {})); noz.free(); env.dispose(); r.dispose()
    },
  }
}
