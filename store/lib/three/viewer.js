/* One product on a printed stage: spin, recolour, light up, take its picture. */
import gsap from 'gsap'
import { THREE, makeRenderer, studio, loop, printed, bindCap, printDepth, leafPlant, damp, reduced, glowOf } from './kit.js'

const PANELS = [['#fff', 9, [4, 6, 5], [4, 4]], ['#fff', 5, [-6, 3, 2], [3, 6]], ['#fff', 7, [0, 4, -7], [8, 2]]]

/* centre it, stand it on the bed and bring any size to the same frame */
export function settle(g) {
  g.computeBoundingBox()
  const b = g.boundingBox, h = b.max.y - b.min.y, w = Math.max(b.max.x - b.min.x, b.max.z - b.min.z)
  g.translate(-(b.min.x + b.max.x) / 2, -b.min.y, -(b.min.z + b.max.z) / 2)
  const s = 2.2 / Math.max(h, w * .8, 1e-6)
  g.scale(s, s, s); g.computeBoundingBox()
  return g
}

export function createViewer(canvas) {
  const r = makeRenderer(canvas); r.setClearColor(0, 0)
  const scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(26, 1, .1, 60), key = new THREE.DirectionalLight('#fff', 2.1), pivot = new THREE.Group()
  scene.environment = studio(r, PANELS, '#7d7d7d'); scene.environmentIntensity = .8
  key.position.set(3, 7, 5); key.castShadow = true; key.shadow.mapSize.set(1024, 1024); key.shadow.radius = 6; key.shadow.normalBias = .03
  Object.assign(key.shadow.camera, { left: -3, right: 3, top: 3, bottom: -3 })
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(20, 20), new THREE.ShadowMaterial({ opacity: .24 })); floor.rotation.x = -Math.PI / 2; floor.receiveShadow = true
  scene.add(key, pivot, floor)

  let mesh, plant, u, top = 2, rot = .55, spin = 0, drag = null, W = 1, H = 1, lit = false, now = '#ffffff'
  const fit = () => { r.setSize(W, H, false); cam.aspect = W / H; cam.updateProjectionMatrix() }
  const ro = new ResizeObserver(() => { W = canvas.clientWidth || 1; H = canvas.clientHeight || 1; fit(); aim(); r.render(scene, cam) }); ro.observe(canvas)
  const aim = () => { cam.position.set(0, 2.3, Math.max(9.4, W / H < 1 ? 8.6 / (W / H) : 8.6)); cam.lookAt(0, plant ? 1.02 : .92, 0) }
  const run = loop(r, (dt, t) => {
    if (drag === null) { rot += spin * dt; spin = damp(spin, 0, 2.2, dt) }
    pivot.rotation.y = rot + (reduced ? 0 : Math.sin(t * .55) * .28); aim(); r.render(scene, cam)
  })
  const io = new IntersectionObserver(e => { run.active = e[0].isIntersecting }); io.observe(canvas) // rest while off screen

  const down = e => { drag = e.clientX; canvas.setPointerCapture(e.pointerId) }
  const move = e => { if (drag === null) return; spin = (e.clientX - drag) * .5; rot += (e.clientX - drag) * .009; drag = e.clientX }
  const up = () => { drag = null }
  canvas.addEventListener('pointerdown', down); canvas.addEventListener('pointermove', move); canvas.addEventListener('pointerup', up); canvas.addEventListener('pointercancel', up)

  const lights = () => { if (u) { u.uLight.value = lit ? .8 : 0; glowOf(u, now) } key.intensity = lit ? .7 : 2.1; scene.environmentIntensity = lit ? .3 : .8 }

  const api = {
    show(g, { colour = now, lamp = false, leaves = false, print = true } = {}) {
      if (mesh) { gsap.killTweensOf([u.uPrint, u.uSwap]); pivot.clear(); mesh.geometry.dispose(); mesh.material.dispose() }
      now = colour; lit = lamp
      mesh = printDepth(bindCap(new THREE.Mesh(settle(g.clone()), printed(colour, { silk: .4, rough: .36, layer: 50 })))); mesh.castShadow = mesh.receiveShadow = true
      u = mesh.material.userData.u; top = mesh.geometry.boundingBox.max.y + .03; pivot.add(mesh); rot = .55; spin = 0; plant = null
      if (leaves) { plant = leafPlant('#1f7a45'); mesh.scale.setScalar(.74); plant.position.y = top * .74 * .8; plant.scale.setScalar(.95); pivot.add(plant) }
      u.uPrint.value = reduced || !print ? 99 : 0
      if (u.uPrint.value === 0) {
        gsap.to(u.uPrint, { value: top, duration: 1.7, ease: 'power1.inOut', onComplete() { this.targets()[0].value = 99 } })
        if (plant) gsap.from(plant.scale, { x: 0, y: 0, z: 0, delay: 1.35, duration: .7, ease: 'back.out(1.5)' })
      }
      lights()
    },
    colour(c) {
      const old = now; now = c; if (!mesh || old === c) return
      u.uOld.value.set(old); mesh.material.color.set(c); u.uInfill.value.set(c); glowOf(u, c); gsap.killTweensOf(u.uSwap)
      if (u.uPrint.value < top - .05 || reduced) u.uSwap.value = 99
      else gsap.fromTo(u.uSwap, { value: 0 }, { value: top + .1, duration: .9, ease: 'power2.inOut', onComplete: () => { u.uSwap.value = 99 } })
    },
    lamp(v) { lit = v; lights() },
    turn() { if (!mesh) return; const g = mesh.geometry.clone(); g.rotateX(Math.PI / 2); api.show(g, { colour: now, lamp: lit }) },
    /* the shop picture. Pass colour '#ffffff' for one that can be tinted to any filament */
    picture(w = 640, h = 640, colour = now) {
      if (!mesh) return ''
      const keep = [u.uPrint.value, u.uSwap.value], ratio = r.getPixelRatio()
      u.uPrint.value = u.uSwap.value = 99; mesh.material.color.set(colour); if (plant) plant.scale.setScalar(.95)
      r.setPixelRatio(1); r.setSize(w, h, false); cam.aspect = w / h; cam.position.set(0, 2.2, 7.7); cam.lookAt(0, plant ? 1.2 : 1, 0); cam.updateProjectionMatrix(); pivot.rotation.y = .55; r.render(scene, cam)
      const url = canvas.toDataURL('image/webp', .86)
      ;[u.uPrint.value, u.uSwap.value] = keep; mesh.material.color.set(now); r.setPixelRatio(ratio); fit(); aim(); r.render(scene, cam)
      return url
    },
    /* the pictures the shop tints: white plastic, only its shine, and the leaves of a planter */
    shots() {
      const was = lit; lit = false; lights(); const out = {}
      key.intensity = 1.75; scene.environmentIntensity = .42; if (plant) plant.visible = false; out.shot = api.picture(640, 640, '#ffffff')
      floor.visible = false; key.intensity = 2.1; scene.environmentIntensity = .8; out.shine = api.picture(640, 640, '#000000')
      if (plant) { plant.visible = true; mesh.material.colorWrite = false; out.leaves = api.picture(640, 640); mesh.material.colorWrite = true }
      floor.visible = true; lit = was; lights(); return out
    },
    shape: () => mesh?.geometry,
    destroy() {
      run.active = false; ro.disconnect(); io.disconnect(); if (u) gsap.killTweensOf([u.uPrint, u.uSwap])
      canvas.removeEventListener('pointerdown', down); canvas.removeEventListener('pointermove', move); canvas.removeEventListener('pointerup', up); canvas.removeEventListener('pointercancel', up)
      mesh?.geometry.dispose(); mesh?.material.dispose(); r.dispose()
    },
  }
  return api
}
