import * as THREE from 'three'
import { build } from './build.js'
import { CONTACT, footing, outline } from './footing.js'
export { THREE }
export const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches
export const clamp = THREE.MathUtils.clamp, lerp = THREE.MathUtils.lerp, damp = THREE.MathUtils.damp

/* ---------- renderer + soft-box studio lighting ---------- */
/* bright spots roll off softly, each colour by itself. The ready-made curves bleach bright orange towards pink */
THREE.ShaderChunk.tonemapping_pars_fragment = THREE.ShaderChunk.tonemapping_pars_fragment.replace(/vec3 CustomToneMapping\([^}]*}/, 'vec3 CustomToneMapping( vec3 color ) { color *= toneMappingExposure; vec3 over = max( color - .8, 0. ); return min( color, .8 ) + .2 * ( 1. - exp( - over / .2 ) ); }')
export const TONE = THREE.CustomToneMapping
/* Some graphics chips say "in the shadow" for every point (Apple's iPhone simulator does), and the whole bed turns dark. One pixel that must be lit tells us, once per page.
   The answer comes later, so nothing waits while the chip starts up. Without real shadows the shape keeps the soft one it leaves on the bed */
let honest; const shadowsWork = r => honest ??= new Promise(done => {
  const g = r.getContext(), p = g.createProgram(), t = g.createTexture(), f = g.createFramebuffer(), b = g.createBuffer(), px = new Uint8Array(4)
  for (const [type, src] of [[g.VERTEX_SHADER, 'void main(){ gl_Position=vec4(vec2(gl_VertexID&1,gl_VertexID>>1)*4.-1.,0.,1.); }'], [g.FRAGMENT_SHADER, 'precision highp float; precision highp sampler2DShadow; uniform sampler2DShadow s; out vec4 c; void main(){ c=vec4(texture(s,vec3(.5,.5,.2))); }']]) { const x = g.createShader(type); g.shaderSource(x, '#version 300 es\n' + src); g.compileShader(x); g.attachShader(p, x); g.deleteShader(x) }
  g.linkProgram(p); g.bindTexture(g.TEXTURE_2D, t); g.texStorage2D(g.TEXTURE_2D, 1, g.DEPTH_COMPONENT24, 1, 1)
  for (const [k, v] of [['MIN_FILTER', g.LINEAR], ['MAG_FILTER', g.LINEAR], ['COMPARE_MODE', g.COMPARE_REF_TO_TEXTURE], ['COMPARE_FUNC', g.LEQUAL]]) g.texParameteri(g.TEXTURE_2D, g['TEXTURE_' + k], v)
  g.bindFramebuffer(g.FRAMEBUFFER, f); g.framebufferTexture2D(g.FRAMEBUFFER, g.DEPTH_ATTACHMENT, g.TEXTURE_2D, t, 0); g.depthMask(true); g.clearDepth(1); g.clear(g.DEPTH_BUFFER_BIT); g.bindFramebuffer(g.FRAMEBUFFER, null)
  g.disable(g.DEPTH_TEST); g.disable(g.CULL_FACE); g.disable(g.BLEND); g.viewport(0, 0, 1, 1); g.useProgram(p); g.drawArrays(g.TRIANGLES, 0, 3)
  g.bindBuffer(g.PIXEL_PACK_BUFFER, b); g.bufferData(g.PIXEL_PACK_BUFFER, 4, g.STREAM_READ); g.readPixels(0, 0, 1, 1, g.RGBA, g.UNSIGNED_BYTE, 0); g.bindBuffer(g.PIXEL_PACK_BUFFER, null)
  const mark = g.fenceSync(g.SYNC_GPU_COMMANDS_COMPLETE, 0); g.clear(g.COLOR_BUFFER_BIT); g.flush(); r.resetState(); let tries = 0
  const look = () => {
    const s = g.isContextLost() ? g.WAIT_FAILED : g.clientWaitSync(mark, 0, 0); if (s === g.TIMEOUT_EXPIRED && tries++ < 200) return setTimeout(look, 60)
    const known = s === g.CONDITION_SATISFIED || s === g.ALREADY_SIGNALED; if (known) { g.bindBuffer(g.PIXEL_PACK_BUFFER, b); g.getBufferSubData(g.PIXEL_PACK_BUFFER, 0, px); g.bindBuffer(g.PIXEL_PACK_BUFFER, null) } else honest = undefined // no answer: ask again next time
    for (const [k, x] of [['Program', p], ['Texture', t], ['Framebuffer', f], ['Buffer', b], ['Sync', mark]]) g['delete' + k](x); done(!known || px[0] > 127)
  }
  setTimeout(look, 60)
})
export function makeRenderer(canvas, { alpha = true, shadows = true, tone = TONE } = {}) {
  const r = new THREE.WebGLRenderer({ canvas, antialias: true, alpha, powerPreference: 'high-performance' })
  r.setPixelRatio(Math.min(devicePixelRatio, innerWidth < 800 ? 1.6 : 1.75))
  r.toneMapping = tone
  r.shadowMap.enabled = shadows; r.shadowMap.type = THREE.PCFShadowMap
  return r
}
/* three white soft boxes in a grey room. The room takes the colour of the page in the plastic's own shader, so changing the theme costs nothing */
export const PANELS = [['#fff', 9, [4, 6, 5], [4, 4]], ['#fff', 5, [-6, 3, 2], [3, 6]], ['#fff', 7, [0, 4, -7], [8, 2]]], ROOM = '#7d7d7d'
export const LIGHT = { key: 1.7, env: .86, bed: .13 }, DIM = { key: .34, env: .2, bed: .045 } // the studio, and the same room with a lamp switched on
export function studio(renderer, panels = PANELS, ambient = ROOM) {
  const s = new THREE.Scene(); s.background = new THREE.Color(ambient)
  for (const [color, power, pos, size] of panels) {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(...size), new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(power), side: 2 }))
    m.position.set(...pos); m.lookAt(0, 0, 0); s.add(m)
  }
  const g = new THREE.PMREMGenerator(renderer), t = g.fromScene(s, .03).texture; g.dispose(); return t
}
/* the main light of a scene, with its shadow where the graphics chip can draw one */
export function shadowOf(r, k) {
  k.castShadow = true; k.shadow.mapSize.set(1024, 1024); k.shadow.radius = 7; k.shadow.normalBias = .03; Object.assign(k.shadow.camera, { left: -3, right: 3, top: 3, bottom: -3 })
  shadowsWork(r).then(ok => { k.castShadow = ok })
}
/* calm: says when nothing much moves. Then 30 pictures a second are enough, and a phone stays cool */
export function loop(renderer, fn, calm) {
  let last = performance.now(), on = true, seen = 0, slow = 0, sum = 0, step = 0, first = 0
  const full = renderer.getPixelRatio()
  /* a phone that cannot keep up draws fewer dots instead of dropping frames */
  const pace = gap => {
    if (step > 2 || gap > 250) return // 250: the tab was away
    sum += gap; if (gap > 26) slow++
    if (++seen < 60) return
    const bad = slow > 30, mean = sum / seen; seen = slow = sum = 0; if (!bad) return
    if (step === 0) first = mean
    if (step < 2) renderer.setPixelRatio(full * [.7, .5][step++])
    else { step = 3; if (mean > first * .8) renderer.setPixelRatio(full) } // it did not help (a phone saving battery runs at 30 a second): sharp again
  }
  const tick = n => { const gap = n - last, rest = calm?.(); if (rest && gap < 30) return; last = n; if (!rest) pace(gap); fn(Math.min(gap / 1000, .05), n / 1000) }
  const sync = () => { const want = !document.hidden && on; last = performance.now(); renderer.setAnimationLoop(want ? tick : null) }
  document.addEventListener('visibilitychange', sync); sync()
  return { set active(v) { if (on !== v) { on = v; sync() } }, step: (n = 1) => { for (let i = 0; i < n; i++) fn(1 / 60, performance.now() / 1000) }, end() { on = false; sync(); document.removeEventListener('visibilitychange', sync) } }
}

/* ---------- the colour of the page falls on the plastic ---------- */
/* reads --bg where the product stands. The returned function is called while drawing and moves the light to a new theme */
export function pageLight(el, to) {
  let was = '', n = 0; const goal = new THREE.Color(), now = new THREE.Color()
  const read = () => { const c = getComputedStyle(el).getPropertyValue('--bg').trim(); if (!c || c === was) return; goal.set(c); if (!was) now.copy(goal); was = c }
  read(); return dt => { if (n++ % 12 === 0) read(); now.lerp(goal, 1 - Math.exp(-5 * dt)); for (const f of to()) f?.(now) }
}

/* ---------- printed-plastic material: real layer lines, print reveal, infill cross-section ---------- */
export function printed(color, o = {}) {
  const { rough = .4, coat = .14, layer = 58, amp = .17, infill = null, cap = true } = o
  const m = new THREE.MeshPhysicalMaterial({ color, roughness: rough, clearcoat: coat, clearcoatRoughness: .3, side: THREE.DoubleSide })
  const v = x => ({ value: x }), u = m.userData.u = { uPrint: v(99), uLayer: v(layer), uAmp: v(amp), uHot: v(new THREE.Color('#ffb36b')), uHotOn: v(1), uNoz: v(0), uInfill: v(new THREE.Color(infill ?? color)), uCap: v(cap ? 1 : 0), uCamL: v(new THREE.Vector3()), uLight: v(0), uLightC: v(new THREE.Color('#ffb060')), uBulb: v(new THREE.Vector4(0, 1, 0, 1)), uThin: v(0), uSwap: v(99), uOld: v(new THREE.Color(color)), uRoom: v(new THREE.Color(1, 1, 1)) }
  m.onBeforeCompile = s => {
    Object.assign(s.uniforms, u)
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vO;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvO=position;')
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', `#include <common>
        varying vec3 vO; uniform float uPrint,uLayer,uAmp,uCap,uHotOn,uNoz,uLight,uThin,uSwap; uniform vec3 uHot,uInfill,uCamL,uLightC,uOld,uRoom; uniform vec4 uBulb; uniform mat4 modelMatrix;
        // the grey of the studio becomes the colour of the page, the soft boxes stay white
        vec3 inRoom(vec3 c){ return mix(uRoom*dot(c,vec3(.3333)),c,smoothstep(.3,1.9,max(c.r,c.b))); }`)
      .replace('#include <color_fragment>', `#include <color_fragment>
        if(vO.y>uSwap) diffuseColor.rgb=uOld;`)
      .replace('#include <clipping_planes_fragment>', `#include <clipping_planes_fragment>
        if(vO.y>uPrint) discard;
        bool isCap=uCap>.5&&!gl_FrontFacing&&uPrint<90.; float lineW=fwidth(vO.y)*uLayer, seen=1.-smoothstep(.22,.6,lineW);`)
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
        { float n=fract(sin(floor(vO.y*uLayer+.5)*12.9898)*43758.5453); roughnessFactor*=1.+(n-.5)*.34*seen*step(.05,uAmp); } // no two layers shine quite the same`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        vec3 upV=normalize((viewMatrix*modelMatrix*vec4(0.,1.,0.,0.)).xyz);
        { float side=1.-abs(dot(normal,upV)); normal=normalize(normal-upV*cos(vO.y*uLayer*6.28318)*uAmp*seen*side); }`)
      .replace('#include <lights_fragment_maps>', `#include <lights_fragment_maps>
        radiance=inRoom(radiance);
        #ifdef USE_CLEARCOAT
          clearcoatRadiance=inRoom(clearcoatRadiance);
        #endif
        { float down=smoothstep(.75,-.85,dot(geometryNormal,upV)); vec3 grey=vec3(dot(irradiance,vec3(.3333))); irradiance=mix(irradiance,grey*uRoom*1.12,down*.85)+uRoom*down*down*.42; }`)
      .replace('#include <opaque_fragment>', `
        if(uHotOn>0.){ float age=fract((uNoz-atan(vO.z,vO.x))*.1591549+1.); outgoingLight+=uHot*smoothstep(.05,0.,uPrint-vO.y)*uHotOn*(.22+1.9*exp(-age*7.)); } // fresh plastic glows behind the nozzle, then cools
        outgoingLight+=uHot*smoothstep(.05,0.,abs(uSwap-vO.y))*1.4;
        if(uLight>0.){ vec3 L=vO-uBulb.xyz; float far=length(L)/uBulb.w, f=pow(clamp(abs(dot(normalize(vViewPosition),normal)),0.,1.),1.5), thin=uThin*clamp((1.-far)*13.,-1.,1.6);
          float ribs=1.-.13*(.5-.5*cos(vO.y*uLayer*6.28318))*seen; float g=(.34+.86*f)*mix(1.,1./(.45+far*far*.62),1.-uThin)*(1.+thin*.55)*ribs;
          outgoingLight=outgoingLight*.55+mix(uLightC*vec3(1.,.72,.42),mix(uLightC,vec3(1.,.93,.8),.45),clamp(f*.9+thin*.35,0.,1.))*uLight*g; }
        if(isCap){ vec3 rd=normalize(vO-uCamL); float t=(uPrint-uCamL.y)/rd.y; vec3 h=(uCamL+rd*t)*19.;
          float gy=sin(h.x)*cos(h.y)+sin(h.y)*cos(h.z)+sin(h.z)*cos(h.x), w=fwidth(gy), ln=mix(1.-smoothstep(.16-w*.5,.24+w,abs(gy)),.3,smoothstep(.5,1.6,w)); outgoingLight=mix(uInfill*.26,uInfill*1.02,ln)+uHot*ln*.1*uHotOn; }
        #include <opaque_fragment>`)
  }
  m.customProgramCacheKey = () => 'printed5'
  m.userData.room = c => { const l = Math.max(.3, c.r * .33 + c.g * .5 + c.b * .17); u.uRoom.value.setRGB(c.r / l * .3 + .7, c.g / l * .3 + .7, c.b / l * .3 + .7) } // same strength for every theme, only the hue moves. A third of it: full blue light would turn yellow plastic green
  return m
}
/* how each material looks: PETG is glossier, resin shows no lines */
export const LOOKS = { pla: { rough: .4, coat: .14, amp: .17 }, petg: { rough: .24, coat: .75, amp: .14 }, resin: { rough: .33, coat: .3, amp: .012 } }

const _m = new THREE.Matrix4()
export function bindCap(mesh) { mesh.onBeforeRender = (r, s, cam) => { mesh.material.userData.u?.uCamL.value.setFromMatrixPosition(cam.matrixWorld).applyMatrix4(_m.copy(mesh.matrixWorld).invert()) }; return mesh }
export function printDepth(mesh) {
  const d = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking }); const u = mesh.material.userData.u
  d.onBeforeCompile = s => { s.uniforms.uPrint = u.uPrint; s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying float vY;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvY=position.y;'); s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vY;uniform float uPrint;').replace('#include <clipping_planes_fragment>', 'if(vY>uPrint)discard;') }
  mesh.customDepthMaterial = d; return mesh
}

/* ---------- what stands on the bed ---------- */
/* the soft shadow a shape leaves on the bed. It turns with the shape, so it is worked out only once. lit: the pool of light under a lamp */
const quad = new THREE.BufferGeometry(); quad.setAttribute('position', new THREE.Float32BufferAttribute([-1, 0, -1, 1, 0, -1, 1, 0, 1, -1, 0, 1], 3)); quad.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 1, 0, 1, 1, 0, 1], 2)); quad.setIndex([0, 2, 1, 0, 3, 2])
export function contactShadow(g) {
  const f = g.userData.footing ??= footing({ position: g.attributes.position.array, index: g.index?.array }), t = new THREE.DataTexture(f.contact, CONTACT, CONTACT, THREE.RedFormat); t.minFilter = t.magFilter = THREE.LinearFilter; t.unpackAlignment = 1; t.needsUpdate = true
  const m = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, uniforms: { map: { value: t }, color: { value: new THREE.Color(0, 0, 0) }, k: { value: 1 } },
    vertexShader: 'varying vec2 vUv; void main(){ vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
    fragmentShader: 'uniform sampler2D map; uniform vec3 color; uniform float k; varying vec2 vUv; void main(){ float a=texture2D(map,vUv).r*k; a+=(fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))))-.5)/255.*step(.004,a); gl_FragColor=vec4(color,a); }',
  })
  const p = new THREE.Mesh(quad, m); p.scale.set(f.half, 1, f.half); p.position.set(f.cx, f.foot + .002, f.cz); p.renderOrder = -1
  p.userData.room = c => { m.uniforms.color.value.setRGB(...shade(c)) }; p.userData.free = () => { t.dispose(); m.dispose() }; return p
}
/* a very dark version of the page colour, as the screen shows it: shadows on yellow paper are brown, not grey */
const _c = new THREE.Color(), shade = c => { _c.copy(c).convertLinearToSRGB(); const l = Math.max(_c.r, _c.g, _c.b) || 1, k = .2 / Math.max(l, .5); return [_c.r * k, _c.g * k, _c.b * k] }
/* the bed itself: takes the soft shadow of the main light */
export function bed(opacity = LIGHT.bed) {
  const m = new THREE.ShadowMaterial({ opacity, toneMapped: false }), f = new THREE.Mesh(new THREE.PlaneGeometry(20, 20), m); f.rotation.x = -Math.PI / 2; f.receiveShadow = true; f.renderOrder = -2
  f.userData.room = c => { m.color.setRGB(...shade(c), THREE.SRGBColorSpace) }; return f
}
/* the light around a lamp that is on. It adds to the page behind the canvas, like real light would */
export function halo() {
  const m = new THREE.ShaderMaterial({
    transparent: true, side: 2, depthWrite: false, depthTest: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor, uniforms: { color: { value: new THREE.Color('#ffb060') }, k: { value: 0 } },
    vertexShader: 'varying vec2 vUv; void main(){ vUv=uv*2.-1.; vec4 p=modelViewMatrix*vec4(0.,0.,0.,1.); p.xy+=(uv*2.-1.)*length(modelMatrix[0].xyz); gl_Position=projectionMatrix*p; }',
    fragmentShader: 'uniform vec3 color; uniform float k; varying vec2 vUv; void main(){ float d=length(vUv), a=pow(max(0.,1.-d),2.2)*k; a+=(fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))))-.5)/200.*step(.002,a); gl_FragColor=vec4(color*max(a,0.),0.); }',
  })
  const p = new THREE.Mesh(quad, m); p.renderOrder = -3; p.frustumCulled = false; return p
}
/* one finished print: the shape, its shadow and, for lamps, its light */
export function piece(g, hex, o) {
  const mesh = printDepth(bindCap(new THREE.Mesh(g, printed(hex, o)))), shadow = contactShadow(g), glow = halo(), all = new THREE.Group(), u = mesh.material.userData.u, b = g.boundingBox, f = g.userData.footing, r = Math.max(b.max.x - b.min.x, b.max.z - b.min.z) / 2
  u.uBulb.value.set(f.cx, b.min.y + f.tall * (g.userData.round ? .5 : .42), f.cz, g.userData.round ? r * .985 : Math.max(r, f.tall * .5)); u.uThin.value = g.userData.round ? 1 : 0
  glow.position.set(f.cx, b.min.y + f.tall * .5, f.cz); glow.scale.setScalar(Math.max(r, f.tall / 2) * 2.5); glow.visible = false
  all.add(glow, shadow, mesh); mesh.castShadow = mesh.receiveShadow = true
  return Object.assign(all, {
    mesh, u, shadow, top: b.max.y + .03, tall: f.tall,
    room(c) { mesh.material.userData.room(c); shadow.userData.room(c) },
    grow() { shadow.material.uniforms.k.value = (u.uLight.value ? .5 : 1) * clamp((u.uPrint.value - f.foot) / (f.tall * .3), 0, 1); glow.visible = u.uLight.value > 0; glow.material.uniforms.k.value = glow.visible ? u.uLight.value * .42 * clamp((u.uPrint.value - f.foot) / f.tall, 0, 1) : 0 },
    lamp(on, c) { u.uLight.value = on ? 1 : 0; glowOf(u, c); glow.material.uniforms.color.value.copy(u.uLightC.value).convertLinearToSRGB(); this.grow() },
    free() { mesh.material.dispose(); mesh.customDepthMaterial.dispose(); shadow.userData.free(); glow.material.dispose() },
  })
}
export function leafPlant(n = 13, seed = 3) {
  let s = seed * 9301; const R = () => (s = (s * 16807) % 2147483647) / 2147483647, S = Math.sin, P = [], K = [], I = [], W = 6, H = 16, dark = new THREE.Color('#14532f'), pale = new THREE.Color('#6fbf5a'), c = new THREE.Color(), v = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0)
  for (let i = 0; i < n; i++) {
    const in_ = i / n, turn = i * 2.39996 + R() * .3, bend = .35 + in_ * .85 + R() * .2, L = 1.25 - in_ * .5 + R() * .18, wide = .2 + R() * .06, tint = .15 + R() * .35, base = P.length / 3
    for (let j = 0; j <= H; j++) for (let k = 0; k <= W; k++) {
      const t = j / H, x = k / W * 2 - 1, w = wide * Math.pow(S(Math.PI * Math.min(1, .06 + t * .94)), .72) * (1 - t * .25), a = t * bend * 1.35 // an arc that leans outward
      v.set(x * w, L * S(a) / (bend * 1.35), L * (1 - Math.cos(a)) / (bend * 1.35)); v.y -= Math.abs(x) * -w * .5; v.applyAxisAngle(up, turn); P.push(v.x, v.y, v.z)
      c.copy(dark).lerp(pale, tint * (.25 + .75 * t) + (1 - Math.abs(x)) ** 6 * .28); K.push(c.r, c.g, c.b)
      if (j < H && k < W) { const q = base + j * (W + 1) + k; I.push(q, q + 1, q + W + 1, q + 1, q + W + 2, q + W + 1) }
    }
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(K, 3)); g.setIndex(I); g.computeVertexNormals()
  const m = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .42, side: 2 })); m.castShadow = m.receiveShadow = true; return m
}

/* ---------- print head: brass nozzle, silicone sock, ribbed cooler, and the filament going in ---------- */
export function nozzle() {
  const g = new THREE.Group(), brass = new THREE.MeshStandardMaterial({ color: '#f0b64a', metalness: 1, roughness: .26 }), metal = new THREE.MeshStandardMaterial({ color: '#eef1f5', metalness: 1, roughness: .3 }), sock = new THREE.MeshStandardMaterial({ color: '#2a2630', roughness: .55 }), strand = new THREE.MeshStandardMaterial({ roughness: .38 })
  const lathe = (p, mat, n = 40) => { const m = new THREE.Mesh(new THREE.LatheGeometry(p.map(([x, y]) => new THREE.Vector2(x, y)), n), mat); g.add(m); return m }
  lathe([[0, 0], [.02, 0], [.028, .008], [.082, .082], [.082, .1]], brass); const hex = lathe([[.1, .1], [.104, .104], [.104, .15], [.1, .155]], brass, 6); hex.material = brass.clone(); hex.material.flatShading = true
  const box = new THREE.Shape(), w = .19, d = .15, q = .05; box.moveTo(-w + q, -d); box.lineTo(w - q, -d); box.quadraticCurveTo(w, -d, w, -d + q); box.lineTo(w, d - q); box.quadraticCurveTo(w, d, w - q, d); box.lineTo(-w + q, d); box.quadraticCurveTo(-w, d, -w, d - q); box.lineTo(-w, -d + q); box.quadraticCurveTo(-w, -d, -w + q, -d)
  const s = new THREE.Mesh(new THREE.ExtrudeGeometry(box, { depth: .13, bevelEnabled: true, bevelSize: .014, bevelThickness: .014, bevelSegments: 3, curveSegments: 8 }), sock); s.rotation.x = -Math.PI / 2; s.position.y = .17; g.add(s)
  lathe([[.036, .3], [.036, .42]], metal, 20) // the thin neck that keeps the heat down below
  const fins = [[0, .41]]; for (let i = 0; i < 7; i++) { const y = .42 + i * .062; fins.push([.185, y], [.19, y + .006], [.19, y + .02], [.185, y + .026], [.088, y + .028], [.088, y + .06]) } fins.push([.12, .87], [.12, .95], [.1, .965], [.03, .965]); lathe(fins, metal, 48)
  const fil = new THREE.Mesh(new THREE.CylinderGeometry(.021, .021, 7, 12), strand); fil.position.y = .95 + 3.5; g.add(fil)
  return Object.assign(g, { colour: c => strand.color.set(c), free() { g.traverse(m => { m.geometry?.dispose(); m.material?.dispose() }) } })
}
/* where the nozzle is while a piece grows: on the outline of the layer it prints */
export const centre = (o, b) => { o.position.x = -(b.min.x + b.max.x) / 2 * o.scale.x; o.position.z = -(b.min.z + b.max.z) / 2 * o.scale.x } // turns around its middle
export function follow(noz, one, holder, angle, dt) {
  const { u, mesh } = one, f = mesh.geometry.userData.footing, h = (u.uPrint.value - f.foot) / f.tall, a = angle + holder.rotation.y, r = Math.max(.02, outline(f, h, a) - .02), s = one.scale.x, k = 1 - Math.exp(-26 * dt), w = angle
  const x = f.cx * s + one.position.x, z = f.cz * s + one.position.z, t = holder.rotation.y, C = Math.cos(t), S = Math.sin(t)
  noz.position.x += (x * C + z * S + Math.cos(w) * r * s - noz.position.x) * k; noz.position.z += (z * C - x * S + Math.sin(w) * r * s - noz.position.z) * k; u.uNoz.value = a
}
/* a lit lamp glows in its own plastic colour, warmed up */
export const glowOf = (u, c) => u.uLightC.value.set('#ffc472').lerp(new THREE.Color(c), .3)
/* the size that brings any shape to the same frame. Wide ones may be a little lower than tall ones */
export const fitting = b => 2.2 / Math.max(b.max.y - b.min.y, Math.max(b.max.x - b.min.x, b.max.z - b.min.z) * .72, 1e-6)
/* looks at a point from a height that can tilt a little */
export function aim(cam, y, far, look, tilt = 0) { const a = clamp(Math.atan2(y - look, far) + tilt, .03, .95), r = Math.hypot(y - look, far); cam.position.set(0, look + Math.sin(a) * r, Math.cos(a) * r); cam.lookAt(0, look, 0) }

/* ---------- shapes ---------- */
export const has3d = p => !!(p.form || p.model)
/* one worker makes all shapes. If it cannot start, the page does the same work itself */
let worker, count = 0; const waits = new Map()
function beside(job) {
  worker ??= (() => {
    try { const w = new Worker(new URL('./maker.worker.js', import.meta.url), { type: 'module' }); w.onmessage = ({ data }) => { const x = waits.get(data.id); waits.delete(data.id); if (data.g) x?.ok(data.g); else x?.no(Error(data.bad)) }; w.onerror = e => { e.preventDefault(); worker = 0; for (const x of waits.values()) x.here(); waits.clear() }; return w } catch { return 0 }
  })()
  const here = async () => (await import('./maker.worker.js')).make(job); if (!worker) return here()
  return new Promise((ok, no) => { const id = ++count; waits.set(id, { ok, no, here: () => here().then(ok, no) }); worker.postMessage({ ...job, id }) })
}
/* the 3D shape of a shop product. Fails when it only has photos */
const shapes = {}
export const shapeOf = (p, lite = innerWidth < 800) => {
  if (!has3d(p)) return Promise.reject(Error('no 3D for this product'))
  const k = p.form ?? p.model + (lite ? '-lite' : '')
  return shapes[k] ??= beside(p.form ? { form: p.form } : { url: new URL(k + '.bin', location.href).href }).then(build).catch(e => { delete shapes[k]; throw e }) // a lost connection may try again
}
