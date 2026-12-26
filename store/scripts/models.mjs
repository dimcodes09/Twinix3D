/* One-off: turned the first model files (JSON) into the small format. Kept as an example of packing from the command line.
   node scripts/models.mjs in.json out.bin [most triangles] */
import * as THREE from 'three'
import { readFileSync, writeFileSync } from 'node:fs'
import { pack, unpack } from '../lib/three/pack.js'
const [, , from, to, most = '1000000'] = process.argv, b = Uint8Array.from(Buffer.from(JSON.parse(readFileSync(from, 'utf8'))[0].data, 'base64')).buffer, [nv, ni, , , K] = new Uint32Array(b, 0, 5)
const p = new Float32Array(nv * 3), s = new Int16Array(b, 20, nv * 4); for (let i = 0; i < nv; i++) for (let k = 0; k < 3; k++) p[i * 3 + k] = s[i * 4 + k] / K
const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(p, 3)); g.setIndex(new THREE.BufferAttribute(new Uint32Array(b, 20 + nv * 12, ni), 1))
const out = await pack(g, +most); writeFileSync(to, out); const back = await unpack(out.buffer)
console.log(to, `${readFileSync(from).length >> 10} KB to ${out.length >> 10} KB, ${ni / 3} to ${back.index.count / 3} triangles`)
