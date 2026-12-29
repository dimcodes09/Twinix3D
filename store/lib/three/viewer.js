/* One product on a printed stage: spin, recolour, light up, take its picture. */
import gsap from 'gsap'
import { THREE, makeRenderer, studio, loop, piece, bed, leafPlant, pageLight, aim, clamp, damp, fitting, reduced, LIGHT, DIM, LOOKS, TONE, shadowOf } from './kit.js'

/* centre it, stand it on the bed and bring any size to the same frame */
export function settle(g) {
  g.computeBoundingBox()
  const b = g.boundingBox, x = -(b.min.x + b.max.x) / 2, y = -b.min.y, z = -(b.min.z + b.max.z) / 2, s = fitting(b), f = g.userData.footing
  g.translate(x, y, z); g.scale(s, s, s); g.computeBoundingBox()
  if (f) g.userData = { ...g.userData, footing: { ...f, cx: (f.cx + x) * s, cz: (f.cz + z) * s, foot: (f.foot + y) * s, half: f.half * s, tall: f.tall * s, path: f.path.map(v => v * s) } }
  return g
}
/* how the pictures are framed. The page lays them exactly over the 3D (globals.css, .show > .shot), so one can fade into the other */
/* the page lays the shine over the colour with "screen", which makes faint light far too strong. This is what it needs to get the same as adding light */
const line = v => v <= .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4, glow8 = v => v <= .0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - .055, MID = .25
const SOFT = Uint8ClampedArray.from({ length: 256 }, (_, i) => 255 * (glow8(Math.min(1, MID + line(i / 255))) - glow8(MID)) / (1 - glow8(MID)))
const EYE = { y: 2.3, far: 9.4, look: .92, plant: 1.02, zoom: 1.2 }, POSE = .55

export function createViewer(canvas) {
  const r = makeRenderer(canvas); r.setClearColor(0, 0)
  const scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(26, 1, .1, 60), key = new THREE.DirectionalLight('#fff', LIGHT.key), pivot = new THREE.Group(), floor = bed()
  scene.environment = studio(r); scene.environmentIntensity = LIGHT.env
  key.position.set(3, 7, 5); shadowOf(r, key)
  scene.add(key, pivot, floor)

  let one, plant, u, top = 2, rot = POSE, spin = 0, drag = null, W = 1, H = 1, lit = false, now = '#ffffff', since = 0, tilt = 0, until = 0, look = 'pla', turns = 0
  const small = innerWidth < 800, wake = ms => { until = Math.max(until, performance.now() + ms) }
  const fit = () => { r.setSize(W, H, false); cam.aspect = W / H; cam.zoom = 1; cam.updateProjectionMatrix() }
  const stand = () => aim(cam, EYE.y, Math.max(EYE.far, W / H < 1 ? 8.6 / (W / H) : 8.6), plant ? EYE.plant : EYE.look, tilt)
  /* tells the page where the product stands, for the line that shows how tall it is */
  const rule = () => {
    if (!one) return; const k = tilt, f = one.mesh.geometry.userData.footing, s = one.scale.x, v = new THREE.Vector3(), box = canvas.parentElement?.style; tilt = 0; stand(); cam.updateMatrixWorld(); tilt = k
    const at = (x, y) => v.set(x, y, 0).project(cam), pc = n => (n * 100).toFixed(2) + '%'; box?.setProperty('--rule-top', pc((1 - at(0, f.tall * s).y) / 2)); box?.setProperty('--rule-foot', pc((1 - at(0, 0).y) / 2)); box?.setProperty('--rule-x', pc((1 + at(Math.max(...f.path) * s, f.tall * s / 2).x) / 2))
  }
  const ro = new ResizeObserver(() => { W = canvas.clientWidth || 1; H = canvas.clientHeight || 1; fit(); stand(); rule(); r.render(scene, cam) }); ro.observe(canvas)
  const light = pageLight(canvas, () => [floor.userData.room, one?.room])
  const run = loop(r, dt => {
    if (!drag) { rot += spin * dt; spin = damp(spin, 0, 2.2, dt); tilt = damp(tilt, 0, 1.1, dt) } since += dt
    if (one) { light(dt); one.u.uNoz.value -= dt * 9; one.grow() }
    pivot.rotation.y = rot + (reduced ? 0 : Math.sin(since * .55) * .28); stand(); r.render(scene, cam)
  }, () => small && performance.now() > until)
  const io = new IntersectionObserver(e => { run.active = e[0].isIntersecting }); io.observe(canvas) // rest while off screen

  const down = e => { drag = [e.clientX, e.clientY]; canvas.setPointerCapture(e.pointerId); wake(4000) }
  const move = e => { if (!drag) return; const dx = e.clientX - drag[0]; spin = dx * .5; rot += dx * .009; if (e.pointerType === 'mouse') tilt = clamp(tilt + (e.clientY - drag[1]) * .0035, -.13, .6); drag = [e.clientX, e.clientY]; wake(2500) }
  const up = () => { drag = null }
  canvas.addEventListener('pointerdown', down); canvas.addEventListener('pointermove', move); canvas.addEventListener('pointerup', up); canvas.addEventListener('pointercancel', up)

  const lights = () => { one?.lamp(lit, now); const l = lit ? DIM : LIGHT; key.intensity = l.key; scene.environmentIntensity = l.env; floor.material.opacity = l.bed }

  const api = {
    /* print: it grows from the bed. scan: it is there at once, and one warm line runs up it. The second is for pages that already show its picture */
    show(g, { colour = now, lamp = false, leaves = false, print = true, scan = false } = {}) {
      if (one) { gsap.killTweensOf([u.uPrint, u.uSwap]); pivot.clear(); one.mesh.geometry.dispose(); one.free() }
      now = colour; lit = lamp; one = piece(settle(g.clone()), colour, { layer: 50, ...LOOKS[look] }); u = one.u; top = one.top; pivot.add(one); rot = POSE; spin = 0; since = 0; tilt = 0; plant = null; wake(2600)
      if (leaves) { plant = leafPlant(); one.scale.setScalar(.76); plant.position.y = top * .76 * .8; pivot.add(plant) }
      const grows = print && !scan && !reduced; u.uHotOn.value = grows ? 1 : 0; u.uPrint.value = grows ? 0 : 99; if (grows && plant) plant.scale.set(.2, 0, .2); lights(); rule()
      /* hidden until the graphics chip is ready, so the page never stalls on it. Resolves when it can be seen */
      const my = ++turns; pivot.visible = false
      return r.compileAsync(scene, cam).catch(() => {}).then(() => {
        if (my !== turns) return; pivot.visible = true; since = 0; wake(2600)
        if (grows) { gsap.to(u.uPrint, { value: top, duration: 1.7, ease: 'power1.inOut', onComplete() { this.targets()[0].value = 99 } }); if (plant) gsap.to(plant.scale, { x: 1, y: 1, z: 1, delay: 1.35, duration: .7, ease: 'back.out(1.5)' }) }
        else if (scan && !reduced) { u.uOld.value.set(now); gsap.fromTo(u.uSwap, { value: -.1 }, { value: top + .1, duration: 1.1, delay: .35, ease: 'power2.inOut', onComplete() { this.targets()[0].value = 99 } }) }
      })
    },
    colour(c) {
      const old = now; now = c; if (!one || old === c) return
      wake(1500); u.uOld.value.set(old); one.mesh.material.color.set(c); u.uInfill.value.set(c); lights(); gsap.killTweensOf(u.uSwap)
      if (u.uPrint.value < top - .05 || reduced) u.uSwap.value = 99
      else gsap.fromTo(u.uSwap, { value: 0 }, { value: top + .1, duration: .9, ease: 'power2.inOut', onComplete: () => { u.uSwap.value = 99 } })
    },
    lamp(v) { lit = v; lights() },
    /* pla, petg or resin: how shiny it is and how much you see of the lines */
    material(id) {
      if (look === id || !LOOKS[id]) return; look = id; if (!one) return
      const l = LOOKS[id], m = one.mesh.material, d = reduced ? 0 : .5; wake(900); gsap.to(m, { roughness: l.rough, clearcoat: l.coat, duration: d, overwrite: true }); gsap.to(u.uAmp, { value: l.amp, duration: d, overwrite: true })
    },
    turn() { if (!one) return; const g = one.mesh.geometry.clone(); g.userData = {}; g.rotateX(Math.PI / 2); api.show(g, { colour: now, lamp: lit }) },
    /* the shop picture. Pass colour '#ffffff' for one that can be tinted to any filament */
    picture(w = 640, h = 640, colour = now, soft = false) {
      if (!one) return ''
      const m = one.mesh.material, keep = [u.uPrint.value, u.uSwap.value, u.uHotOn.value], ratio = r.getPixelRatio(), size = plant?.scale.clone(), shown = pivot.visible; plant?.scale.setScalar(1); pivot.visible = true
      u.uPrint.value = u.uSwap.value = 99; u.uHotOn.value = 0; m.color.set(colour); one.grow()
      r.setPixelRatio(1); r.setSize(w, h, false); cam.aspect = w / h; cam.zoom = EYE.zoom; aim(cam, EYE.y, EYE.far, plant ? EYE.plant : EYE.look); cam.updateProjectionMatrix(); pivot.rotation.y = POSE; r.render(scene, cam)
      let from = canvas
      if (soft) { from = Object.assign(document.createElement('canvas'), { width: w, height: h }); const c = from.getContext('2d'); c.drawImage(canvas, 0, 0); const px = c.getImageData(0, 0, w, h), d = px.data; for (let i = 0; i < d.length; i++) if (i % 4 < 3) d[i] = SOFT[d[i]]; c.putImageData(px, 0, 0) }
      const url = from.toDataURL('image/webp', .88)
      ;[u.uPrint.value, u.uSwap.value, u.uHotOn.value] = keep; m.color.set(now); plant?.scale.copy(size); pivot.visible = shown; r.setPixelRatio(ratio); fit(); stand(); r.render(scene, cam)
      return url
    },
    /* the pictures the shop tints (components/Shot.tsx): white plastic without shine, then its shine with the shadow on the ground, and the leaves of a planter */
    shots() {
      const was = lit, l = LOOKS[look], out = {}, m = one.mesh.material, white = new THREE.Color(1, 1, 1), ground = v => { floor.visible = one.shadow.visible = v }
      const plain = v => { m.roughness = LOOKS.pla.rough; m.clearcoat = v ? 0 : LOOKS.pla.coat; m.specularIntensity = v ? 0 : 1; u.uAmp.value = LOOKS.pla.amp }
      lit = false; lights(); one.room(white); floor.userData.room(new THREE.Color(.02, .02, .02)); one.shadow.userData.room(new THREE.Color(.02, .02, .02)); r.toneMapping = THREE.NoToneMapping // the page mixes the colours itself
      if (plant) plant.visible = false; ground(false); plain(true); out.shot = api.picture(640, 640, '#ffffff')
      ground(true); plain(false); out.shine = api.picture(640, 640, '#000000', true)
      r.toneMapping = TONE; if (plant) { plant.visible = true; ground(false); m.colorWrite = false; out.leaves = api.picture(640, 640); m.colorWrite = true; ground(true) }
      m.roughness = l.rough; m.clearcoat = l.coat; m.specularIntensity = 1; u.uAmp.value = l.amp; lit = was; lights(); return out
    },
    shape: () => one?.mesh.geometry,
    destroy() {
      turns++; run.end(); ro.disconnect(); io.disconnect(); if (u) gsap.killTweensOf([u.uPrint, u.uSwap, u.uAmp, one.mesh.material])
      canvas.removeEventListener('pointerdown', down); canvas.removeEventListener('pointermove', move); canvas.removeEventListener('pointerup', up); canvas.removeEventListener('pointercancel', up)
      one?.mesh.geometry.dispose(); one?.free(); scene.environment.dispose(); r.dispose()
    },
  }
  return api
}
