import * as THREE from 'three'
import { EXTRAS_LAYER } from './layers.js'

// Tints the part you are pointing at, before you click it.
export function createPartHighlight(scene) {
  const material = new THREE.MeshBasicMaterial({
    color: '#ff3ea5',
    transparent: true,
    opacity: 0.4,
    side: THREE.DoubleSide,
    depthWrite: false,
    polygonOffset: true, // draw it just in front of the surface
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
  })
  const tint = new THREE.Mesh(new THREE.BufferGeometry(), material)
  tint.visible = false
  tint.layers.set(EXTRAS_LAYER) // so it casts no glow shadow
  tint.matrixAutoUpdate = false
  tint.frustumCulled = false
  scene.add(tint)

  return {
    show(mesh, faces) {
      const from = mesh.geometry.attributes.position.array
      const points = new Float32Array(faces.length * 9)
      faces.forEach((f, i) => points.set(from.subarray(f * 9, f * 9 + 9), i * 9))
      tint.geometry.dispose() // free the old one's graphics memory
      tint.geometry = new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(points, 3))
      tint.matrix.copy(mesh.matrixWorld)
      tint.visible = true
    },
    // Returns true if there was something to hide.
    hide() {
      const wasVisible = tint.visible
      tint.visible = false
      return wasVisible
    },
  }
}
