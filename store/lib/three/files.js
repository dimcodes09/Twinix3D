/* Reads a customer's or admin's file inside the browser. Nothing is uploaded here. */
import { STLLoader } from 'three/addons/loaders/STLLoader.js'
import { ThreeMFLoader } from 'three/addons/loaders/3MFLoader.js'
import { OBJLoader } from 'three/addons/loaders/OBJLoader.js'
import { mergeGeometries, toCreasedNormals } from 'three/addons/utils/BufferGeometryUtils.js'
import { THREE } from './kit.js'
import { settle } from './viewer.js'
import { colourFromPixels } from '../theme-rules.js'

export const LIMIT = 50e6 // the most the file storage takes
export const isModel = f => /\.(stl|3mf|obj)$/i.test(f.name)
export const isPhoto = f => /^image\/(jpeg|png|webp)$/.test(f.type) || /\.(jpe?g|png|webp)$/i.test(f.name)

/* size, volume and a filament estimate: 1.2 mm walls and 15% infill, PLA at 1.24 g per cm3 */
export function measure(g) {
  const p = g.attributes.position, ix = g.index, n = ix ? ix.count : p.count, a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3(), q = new THREE.Vector3()
  let vol = 0, area = 0
  for (let i = 0; i < n; i += 3) {
    const f = k => ix ? ix.getX(i + k) : i + k
    a.fromBufferAttribute(p, f(0)); b.fromBufferAttribute(p, f(1)); c.fromBufferAttribute(p, f(2))
    vol += a.dot(q.crossVectors(b, c)) / 6; area += q.subVectors(b, a).cross(c.sub(a)).length() / 2
  }
  vol = Math.abs(vol)
  const wall = Math.min(vol, area * 1.2); g.computeBoundingBox()
  const s = g.boundingBox.getSize(new THREE.Vector3())
  return { mm: [s.x, s.z, s.y].map(v => Math.round(v)), grams: (wall + (vol - wall) * .15) / 1000 * 1.24 }
}

function flatten(root) {
  const list = []; let colour = null; root.updateMatrixWorld(true)
  root.traverse(m => {
    if (!m.isMesh) return
    const g = (m.geometry.index ? m.geometry.toNonIndexed() : m.geometry.clone()).applyMatrix4(m.matrixWorld), k = new THREE.BufferGeometry()
    k.setAttribute('position', g.attributes.position); list.push(k)
    const c = [m.material].flat()[0]?.color?.getHexString(); if (!colour && c && c !== 'ffffff') colour = '#' + c
  })
  return [list.length ? mergeGeometries(list) : null, colour]
}
export async function readModel(f) {
  /** @type {any} */ let colour = null
  const ext = f.name.split('.').pop().toLowerCase(); let g
  if (ext === 'stl') { const s = new STLLoader().parse(await f.arrayBuffer()); g = new THREE.BufferGeometry(); g.setAttribute('position', s.attributes.position) }
  else if (ext === '3mf') [g, colour] = flatten(new ThreeMFLoader().parse(await f.arrayBuffer()))
  else [g] = flatten(new OBJLoader().parse(await f.text()))
  const p = g?.attributes.position
  if (!p || p.count < 12 || !Number.isFinite(p.array.reduce((a, b) => a + b, 0))) throw Error('empty model')
  g.rotateX(-Math.PI / 2) // print files point up along Z
  const facts = measure(g); settle(g)
  if (p.count < 900000) g = toCreasedNormals(g, .6); else g.computeVertexNormals()
  return { shape: g, colour, ...facts }
}
export async function readPhotoColour(f) {
  const im = await createImageBitmap(f), k = 110 / Math.max(im.width, im.height), w = Math.max(8, Math.round(im.width * k)), h = Math.max(8, Math.round(im.height * k))
  const c = document.createElement('canvas'); c.width = w; c.height = h
  const x = c.getContext('2d', { willReadFrequently: true }); x.drawImage(im, 0, 0, w, h)
  return colourFromPixels(x.getImageData(0, 0, w, h).data, w, h)
}
export const niceName = n => { n = n.replace(/\.[^.]+$/, '').replace(/[_\-.]+/g, ' ').replace(/\bv?\d+\b/gi, ' ').replace(/\s+/g, ' ').trim().slice(0, 14).trim(); return n ? n[0].toUpperCase() + n.slice(1) : 'Your print' }
export const aboutGrams = g => g < 10 ? Math.max(1, Math.round(g)) : Math.round(g / 5) * 5
