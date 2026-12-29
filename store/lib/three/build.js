import * as THREE from 'three'
/* plain numbers into a shape the 3D library can draw */
export function build({ position, normal, normal8, index, footing, round }) {
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(position, 3)); g.setAttribute('normal', normal ? new THREE.BufferAttribute(normal, 3) : new THREE.InterleavedBufferAttribute(new THREE.InterleavedBuffer(normal8, 4), 3, 0, true))
  g.setIndex(new THREE.BufferAttribute(index, 1)); g.computeBoundingBox(); if (footing) g.userData.footing = footing; if (round) g.userData.round = 1; return g
}
