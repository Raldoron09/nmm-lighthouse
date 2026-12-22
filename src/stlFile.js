import * as THREE from 'three'
import { STLLoader } from 'three/addons/loaders/STLLoader.js'
import { analyseSurface, prepareParts } from './surface.js'

const MAX_MEGABYTES = 250
const MAX_TRIANGLES = 5_000_000
const MODEL_RADIUS = 1.4 // every model is scaled to this size

// The file name can lie, so also check that the contents look like an STL.
function checkContents(buffer) {
  const problem = new Error('This does not look like a valid STL file. It may be damaged.')
  if (buffer.byteLength < 84) throw problem // too small to hold even one triangle

  // Binary STL: 80 bytes of notes, a triangle count, then 50 bytes per triangle.
  const count = new DataView(buffer).getUint32(80, true)
  if (count > 0 && buffer.byteLength === 84 + count * 50) return

  // Text STL: starts with "solid" and soon mentions a "facet" (a triangle).
  const start = new TextDecoder().decode(buffer.slice(0, 2000)).trimStart().toLowerCase()
  if (start.startsWith('solid') && start.includes('facet')) return

  throw problem
}

// A short code worked out from the contents. The same file always gives the same code.
async function getFingerprint(buffer) {
  const bytes = new Uint8Array(await crypto.subtle.digest('SHA-256', buffer))
  return [...bytes].map((byte) => byte.toString(16).padStart(2, '0')).join('')
}

// Checks a file from your computer and turns it into a shape ready to show.
export async function readStlFile(file) {
  if (!file.name.toLowerCase().endsWith('.stl')) {
    throw new Error('Please choose a file that ends in .stl.')
  }
  if (file.size === 0) throw new Error('This file is empty.')
  if (file.size > MAX_MEGABYTES * 1024 * 1024) {
    throw new Error(`This file is too big. The limit is ${MAX_MEGABYTES} MB.`)
  }

  const buffer = await file.arrayBuffer() // read straight into memory, nothing is uploaded
  checkContents(buffer)

  // Keep only the corner points. We work out everything else ourselves.
  const position = new STLLoader().parse(buffer).getAttribute('position')
  const triangles = position ? position.count / 3 : 0
  if (triangles < 1 || !Number.isInteger(triangles)) {
    throw new Error('No complete triangles were found in this file.')
  }
  if (triangles > MAX_TRIANGLES) {
    throw new Error(`This model is too detailed. The limit is ${MAX_TRIANGLES.toLocaleString()} triangles.`)
  }
  if (!position.array.every(Number.isFinite)) {
    throw new Error('This file contains damaged numbers.')
  }

  const geometry = new THREE.BufferGeometry().setAttribute('position', position)
  geometry.rotateX(-Math.PI / 2) // 3D printing files use Z as "up", Three.js uses Y

  // Centre the model, then scale it so its furthest corner is at MODEL_RADIUS.
  geometry.center()
  const corner = new THREE.Vector3()
  let radius = 0
  for (let i = 0; i < position.count; i++) {
    radius = Math.max(radius, corner.fromBufferAttribute(position, i).length())
  }
  if (!(radius > 0) || !Number.isFinite(radius)) throw new Error('This model has no usable size.')
  const scale = MODEL_RADIUS / radius
  geometry.scale(scale, scale, scale)

  // Smooth the curves, keep hard edges and flat areas, and find the edges to highlight.
  const { normals, edges, surface } = analyseSurface(position.array)
  prepareParts(geometry, surface)
  geometry.setAttribute('normal', new THREE.BufferAttribute(normals, 3))
  return { geometry, edges, triangles, fingerprint: await getFingerprint(buffer) }
}
