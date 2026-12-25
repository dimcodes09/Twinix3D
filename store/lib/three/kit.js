import * as THREE from 'three'
export { THREE }
export const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches
export const clamp = THREE.MathUtils.clamp, lerp = THREE.MathUtils.lerp, damp = THREE.MathUtils.damp

/* ---------- renderer + soft-box studio lighting ---------- */
export function makeRenderer(canvas, { alpha = true, shadows = true, tone = THREE.NeutralToneMapping } = {}) {
  const r = new THREE.WebGLRenderer({ canvas, antialias: true, alpha, powerPreference: 'high-performance' })
  r.setPixelRatio(Math.min(devicePixelRatio, innerWidth < 800 ? 1.6 : 1.75))
  r.toneMapping = tone
  r.shadowMap.enabled = shadows; r.shadowMap.type = THREE.PCFShadowMap
  return r
}
export function studio(renderer, panels, ambient = '#222222') {
  const s = new THREE.Scene(); s.background = new THREE.Color(ambient)
  for (const [color, power, pos, size] of panels) {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(...size), new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(power), side: 2 }))
    m.position.set(...pos); m.lookAt(0, 0, 0); s.add(m)
  }
  const g = new THREE.PMREMGenerator(renderer), t = g.fromScene(s, .03).texture; g.dispose(); return t
}
export function loop(renderer, fn) {
  let last = performance.now(), on = true
  const tick = n => { const dt = Math.min((n - last) / 1000, .05); last = n; fn(dt, n / 1000) }
  const sync = () => { const want = !document.hidden && on; last = performance.now(); renderer.setAnimationLoop(want ? tick : null) }
  document.addEventListener('visibilitychange', sync); sync()
  return { set active(v) { if (on !== v) { on = v; sync() } }, step: (n = 1) => { for (let i = 0; i < n; i++) fn(1 / 60, performance.now() / 1000) } }
}

/* ---------- printed-plastic material: real layer lines, print reveal, infill cross-section ---------- */
export function printed(color, o = {}) {
  const { rough = .42, silk = 0, layer = 58, amp = .22, infill = null, cap = true, glow = 0, trans = 0, side = THREE.DoubleSide } = o
  const m = new THREE.MeshPhysicalMaterial({ color, roughness: rough, metalness: silk * .35, sheen: .25, sheenRoughness: .6, clearcoat: silk * .5, clearcoatRoughness: .35, side, emissive: glow ? color : '#000', emissiveIntensity: glow })
  const u = m.userData.u = { uPrint: { value: 99 }, uLayer: { value: layer }, uAmp: { value: amp }, uHot: { value: new THREE.Color('#ffb36b') }, uHotOn: { value: 1 }, uInfill: { value: new THREE.Color(infill ?? color) }, uCap: { value: cap ? 1 : 0 }, uCamL: { value: new THREE.Vector3() }, uInside: { value: glow }, uLight: { value: 0 }, uLightC: { value: new THREE.Color('#ffb060') }, uSwap: { value: 99 }, uOld: { value: new THREE.Color(color) } }
  m.onBeforeCompile = s => {
    Object.assign(s.uniforms, u)
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vO;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvO=position;')
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', `#include <common>
        varying vec3 vO; uniform float uPrint,uLayer,uAmp,uCap,uHotOn,uLight; uniform vec3 uHot,uInfill,uCamL,uLightC; uniform mat4 modelMatrix; uniform float uSwap; uniform vec3 uOld;`)
      .replace('#include <color_fragment>', `#include <color_fragment>
        if(vO.y>uSwap) diffuseColor.rgb=uOld;`)
      .replace('#include <clipping_planes_fragment>', `#include <clipping_planes_fragment>
        if(vO.y>uPrint) discard;
        bool isCap=uCap>.5&&!gl_FrontFacing&&uPrint<90.;`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        { float w=fwidth(vO.y)*uLayer; float k=uAmp*(1.-smoothstep(.22,.6,w));
          float ph=vO.y*uLayer*6.28318; vec3 up=normalize((viewMatrix*modelMatrix*vec4(0.,1.,0.,0.)).xyz);
          float side=1.-abs(dot(normal,up)); normal=normalize(normal-up*cos(ph)*k*side*(1.-.0*w)); }`)
      .replace('#include <opaque_fragment>', `
        float edge=smoothstep(.055,0.,uPrint-vO.y)*uHotOn;
        outgoingLight+=uHot*edge*1.6; outgoingLight+=uHot*smoothstep(.05,0.,abs(uSwap-vO.y))*1.4;
        if(uLight>0.){ float f=pow(clamp(dot(normalize(vViewPosition),normal),0.,1.),1.2); float ribs=.82+.18*cos(vO.y*uLayer*6.28318)*(1.-smoothstep(.22,.6,fwidth(vO.y)*uLayer)); outgoingLight+=uLightC*uLight*(.35+f*.9)*ribs; }
        if(isCap){ vec3 rd=normalize(vO-uCamL); float t=(uPrint-uCamL.y)/rd.y; vec3 h=uCamL+rd*t; float s=7.;
          float gy=sin(h.x*s*3.)*cos(h.y*s*3.)+sin(h.y*s*3.)*cos(h.z*s*3.)+sin(h.z*s*3.)*cos(h.x*s*3.);
          float ln=1.-smoothstep(.12,.3,abs(gy)); outgoingLight=mix(uInfill*.13,uInfill*.95,ln)+uHot*ln*.25*uHotOn; }
        #include <opaque_fragment>`)
  }
  m.customProgramCacheKey = () => 'printed3'
  // shadow follows the print height too
  return m
}
const _m = new THREE.Matrix4()
export function bindCap(mesh) { mesh.onBeforeRender = (r, s, cam) => { mesh.material.userData.u?.uCamL.value.setFromMatrixPosition(cam.matrixWorld).applyMatrix4(_m.copy(mesh.matrixWorld).invert()) }; return mesh }
export function printDepth(mesh) {
  const d = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking }); const u = mesh.material.userData.u
  d.onBeforeCompile = s => { s.uniforms.uPrint = u.uPrint; s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying float vY;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvY=position.y;'); s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vY;uniform float uPrint;').replace('#include <clipping_planes_fragment>', 'if(vY>uPrint)discard;') }
  mesh.customDepthMaterial = d; return mesh
}

/* ---------- sculpted models ---------- */
const cache = {}
export function sculpture(name) {
  return cache[name] ??= fetch(`${self.__base ?? ''}/models/${name}.json`).then(r => { if (!r.ok) throw Error('model ' + name); return r.json() }).then(([m]) => { const b = Uint8Array.from(atob(m.data), c => c.charCodeAt(0)).buffer
    const [nv, ni, wv, wi, K] = new Uint32Array(b, 0, 5); let o = 20
    const g = new THREE.BufferGeometry(), ib = (arr, n, norm) => new THREE.InterleavedBufferAttribute(new THREE.InterleavedBuffer(arr, 4), 3, 0, norm)
    const toF = (a, n) => { const f = new Float32Array(n * 3); for (let i = 0; i < n; i++) for (let k = 0; k < 3; k++) f[i * 3 + k] = a[i * 4 + k] / K; return f }
    g.setAttribute('position', new THREE.BufferAttribute(toF(new Int16Array(b, o, nv * 4), nv), 3)); o += nv * 8
    g.setAttribute('normal', ib(new Int8Array(b, o, nv * 4), nv, true)); o += nv * 4
    g.setIndex(new THREE.BufferAttribute(new Uint32Array(b, o, ni), 1)); o += ni * 4
    const w = new THREE.BufferGeometry(); w.setAttribute('position', new THREE.BufferAttribute(toF(new Int16Array(b, o, wv * 4), wv), 3)); o += wv * 8
    w.setIndex(new THREE.BufferAttribute(new Uint16Array(b.slice(o, o + wi * 2)), 1))
    g.computeBoundingBox(); return { solid: g, wire: w }
  })
}
/* wire "digital file" shown only above the print height */
export function wireMat(color, opacity = .35) {
  const m = new THREE.LineBasicMaterial({ color, transparent: true, opacity, depthWrite: false }); const u = m.userData.u = { uPrint: { value: -9 } }
  m.onBeforeCompile = s => { s.uniforms.uPrint = u.uPrint; s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying float vY;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvY=position.y;'); s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vY;uniform float uPrint;').replace('#include <clipping_planes_fragment>', 'if(vY<uPrint)discard;') }
  return m
}

/* ---------- parametric prints: closed shells with real wall thickness ---------- */
export function shell(profile, { h = 2, wall = .06, seg = 220, rows = 120, floor = .07, open = true } = {}) {
  // profile(t, a) -> radius. outer wall up, lip, inner wall down, floor
  const P = [], I = []; const ring = (y, f) => { for (let i = 0; i <= seg; i++) { const a = i / seg * Math.PI * 2, r = Math.max(f(a), 0); P.push(Math.cos(a) * r, y, Math.sin(a) * r) } }
  let n = 0; const add = (y, f) => { ring(y, f); n++ }
  add(0, () => 0); add(0, a => profile(0, a) * .985)
  for (let j = 0; j <= rows; j++) { const t = j / rows; add(t * h, a => profile(t, a)) }
  if (open) { for (let j = rows; j >= 0; j--) { const t = Math.max(j / rows, floor / h); add(t * h, a => profile(t, a) - wall); if (t === floor / h) break } add(floor, () => 0) } else add(h, () => 0)
  for (let j = 0; j < n - 1; j++) for (let i = 0; i < seg; i++) { const a = j * (seg + 1) + i, b = a + seg + 1; I.push(a, b, a + 1, b, b + 1, a + 1) }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setIndex(I); g.computeVertexNormals()
  const N = g.attributes.normal; for (let j = 0; j < n; j++) { const a = j * (seg + 1), b = a + seg; const v = new THREE.Vector3().fromBufferAttribute(N, a).add(new THREE.Vector3().fromBufferAttribute(N, b)).normalize(); N.setXYZ(a, v.x, v.y, v.z); N.setXYZ(b, v.x, v.y, v.z) }
  g.computeBoundingBox(); return g
}
const S = Math.sin, C = Math.cos, PI = Math.PI
export const forms = {
  twist: () => shell((t, a) => (.46 + .2 * S(t * PI * 1.05 + .25) - .1 * t) * (1 + .13 * C(5 * (a + t * 2.3))), { h: 2.1, rows: 160 }),
  pleat: () => shell((t, a) => (.34 + .52 * Math.pow(S(PI * (t * .86 + .07)), .7)) * (1 + .055 * Math.abs(S(16 * a + S(t * PI * 2) * 1.2))), { h: 1.7, rows: 130, seg: 380, wall: .03 }),
  wave: () => shell((t, a) => (.62 + .16 * t) * (1 + .045 * S(9 * a + 0) * S(t * PI * 5 + (Math.round(9 * a / PI) % 2) * PI * 0)) + .02 * S(t * PI * 10), { h: 1.15, rows: 110, wall: .07 }),
  facet: () => shell((t, a) => { const k = 7, tw = a + t * .9, s = PI * 2 / k, m = ((tw % s) + s) % s - s / 2; return (.36 + .34 * S(t * PI * .8 + .35)) * C(s / 2) / C(m) }, { h: 1.6, rows: 90, seg: 280 }),
  bloom: () => shell((t, a) => .3 + .75 * Math.pow(t, 1.7) * (1 + .16 * C(8 * a + t * 1.2)) + .12 * (1 - t), { h: 1.0, rows: 90, wall: .045 }),
  moon: () => { const g = new THREE.SphereGeometry(1, 260, 180), p = g.attributes.position, v = new THREE.Vector3(); const cr = []; let s = 7; const R = () => (s = (s * 16807) % 2147483647) / 2147483647
    for (let i = 0; i < 150; i++) { const z = R() * 2 - 1, a = R() * PI * 2, q = Math.sqrt(1 - z * z); cr.push([new THREE.Vector3(q * C(a), z, q * S(a)), .03 + .2 * Math.pow(R(), 4) + .025 * R()]) }
    for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i).normalize(); let h = .012 * (S(v.x * 5 + S(v.y * 4) * 2) * C(v.z * 4 + v.y * 3)); for (const [c, r] of cr) { const d = Math.acos(clamp(v.dot(c), -1, 1)) / r; if (d < 1.5) h += r * .13 * (d < 1 ? d * d * 1.35 - 1 : .35 * (1 - (d - 1) / .5) ** 2) } v.multiplyScalar(1 + h); p.setXYZ(i, v.x, v.y + 1, v.z) }
    g.computeVertexNormals(); const N = g.attributes.normal, w = 261; for (let j = 0; j <= 180; j++) { const a = j * w, b = a + 260; v.set(N.getX(a) + N.getX(b), N.getY(a) + N.getY(b), N.getZ(a) + N.getZ(b)).normalize(); N.setXYZ(a, v.x, v.y, v.z); N.setXYZ(b, v.x, v.y, v.z) } g.computeBoundingBox(); return g }
}
export function leafPlant(color = '#2f7d4a', n = 11, seed = 3) {
  const grp = new THREE.Group(); let s = seed * 9301; const R = () => (s = (s * 16807) % 2147483647) / 2147483647
  const mat = new THREE.MeshStandardMaterial({ color, roughness: .5, side: 2 })
  for (let i = 0; i < n; i++) { const g = new THREE.PlaneGeometry(.34, 1, 8, 18), p = g.attributes.position, bend = .5 + R() * .7, L = .75 + R() * .6
    for (let k = 0; k < p.count; k++) { const t = p.getY(k) + .5, x = p.getX(k) * S(PI * Math.pow(t, .62)) , c = Math.abs(x) * .55; p.setXYZ(k, x, t * L * (1 - .3 * bend * t), t * t * bend * .75 + c) }
    g.computeVertexNormals(); const m = new THREE.Mesh(g, mat); m.rotation.y = i * 2.4 + R() * .4; m.castShadow = true; grp.add(m) }
  return grp
}
/* print nozzle */
export function nozzle() {
  const g = new THREE.Group(), brass = new THREE.MeshStandardMaterial({ color: '#d9a441', metalness: 1, roughness: .28 }), steel = new THREE.MeshStandardMaterial({ color: '#c9ced6', metalness: .9, roughness: .35 }), dark = new THREE.MeshStandardMaterial({ color: '#23262b', roughness: .6 })
  const tip = new THREE.Mesh(new THREE.CylinderGeometry(.085, .018, .13, 24), brass); tip.position.y = .065
  const hex = new THREE.Mesh(new THREE.CylinderGeometry(.125, .125, .1, 6), brass); hex.position.y = .18
  const block = new THREE.Mesh(new THREE.BoxGeometry(.42, .2, .3), steel); block.position.y = .33
  g.add(tip, hex, block); for (let i = 0; i < 5; i++) { const f = new THREE.Mesh(new THREE.CylinderGeometry(.19, .19, .025, 32), dark); f.position.y = .5 + i * .06; g.add(f) }
  const l = new THREE.PointLight('#ff9a4a', 1.6, 1.6); l.position.y = -.03; g.add(l); return g
}
/* a lit lamp glows in its own plastic colour, warmed up */
export const glowOf = (u, c) => u.uLightC.value.set('#ffd08a').lerp(new THREE.Color(c), .45)

/* the 3D shape of a shop product */
const shapes = {}
export const shapeOf = (p, lite = innerWidth < 800) => shapes[(p.model || p.form) + lite] ??= p.form ? Promise.resolve().then(() => forms[p.form]()) : sculpture(p.model + (lite ? '-lite' : '')).then(g => g.solid)
