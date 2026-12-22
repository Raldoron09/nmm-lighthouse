import * as THREE from 'three'
import { STLLoader } from 'three/addons/loaders/STLLoader.js'
import { analyseSurface, prepareParts } from './surface.js'
import { placeSideBySide } from './sideBySide.js'

const MAX_MEGABYTES = 250
const MAX_TRIANGLES = 5_000_000
const MAX_FILES = 30
const MAX_TOTAL_MEGABYTES = 500
const MAX_TOTAL_TRIANGLES = 7_000_000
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
async function getFingerprint(data) {
  const bytes = new Uint8Array(await crypto.subtle.digest('SHA-256', data))
  return [...bytes].map((byte) => byte.toString(16).padStart(2, '0')).join('')
}

// Checks one file from your computer and reads its corner points.
async function readPoints(file) {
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

  geometry.computeBoundingBox()
  return { file, geometry, triangles, fingerprint: await getFingerprint(buffer) }
}

const pause = () => new Promise((resolve) => setTimeout(resolve, 20)) // lets the screen update

// Parts that touch can never reach further than all of them laid end to end.
// If they do, the files were not saved in position, and you would only see tiny specks.
function areScattered(parts) {
  const all = new THREE.Box3()
  let endToEnd = 0
  for (const { geometry } of parts) {
    all.union(geometry.boundingBox)
    endToEnd += geometry.boundingBox.getSize(new THREE.Vector3()).length()
  }
  return all.getSize(new THREE.Vector3()).length() > endToEnd * 1.25
}

function bringTogether(parts) {
  const items = parts.map(({ geometry, fingerprint }) => ({
    geometry,
    fingerprint,
    size: geometry.boundingBox.getSize(new THREE.Vector3()),
  }))
  // Always the same order, so a saved project fits whatever order you load the files in.
  items.sort((a, b) => b.size.length() - a.size.length() || (a.fingerprint < b.fingerprint ? -1 : 1))
  const gap = items[0].size.length() * 0.08
  const { places } = placeSideBySide(items.map(({ size }) => size), gap)
  items.forEach(({ geometry }, n) => {
    const middle = geometry.boundingBox.getCenter(new THREE.Vector3())
    geometry.translate(places[n].x - middle.x, places[n].y - middle.y, -middle.z)
    geometry.computeBoundingBox()
  })
}

// Turns one or more files into shapes ready to show. Files from one kit often share
// the same starting point, so every part keeps its own place.
export async function readStlFiles(files, onProgress) {
  if (files.length > MAX_FILES) throw new Error(`Please load at most ${MAX_FILES} files at once.`)
  const megabytes = files.reduce((sum, { size }) => sum + size, 0) / 1024 / 1024
  if (files.length > 1 && megabytes > MAX_TOTAL_MEGABYTES) {
    throw new Error(`Together these files are too big. The limit is ${MAX_TOTAL_MEGABYTES} MB.`)
  }
  const parts = []
  let triangles = 0
  for (const file of files) {
    onProgress(`Loading ${file.name}…`)
    await pause()
    try {
      parts.push(await readPoints(file))
    } catch (error) {
      throw files.length > 1 ? new Error(`${file.name}: ${error.message}`) : error
    }
    triangles += parts.at(-1).triangles
    if (files.length > 1 && triangles > MAX_TOTAL_TRIANGLES) {
      throw new Error(`Together these parts are too detailed. The limit is ${MAX_TOTAL_TRIANGLES.toLocaleString()} triangles.`)
    }
  }

  const scattered = parts.length > 1 && areScattered(parts)
  if (scattered) bringTogether(parts)

  // Centre everything together, then scale it so the furthest corner is at MODEL_RADIUS.
  const box = new THREE.Box3()
  for (const { geometry } of parts) box.union(geometry.boundingBox)
  const centre = box.getCenter(new THREE.Vector3())
  let furthest = 0
  for (const { geometry } of parts) {
    const { array } = geometry.attributes.position
    for (let i = 0; i < array.length; i += 3) {
      furthest = Math.max(furthest, (array[i] - centre.x) ** 2 + (array[i + 1] - centre.y) ** 2 + (array[i + 2] - centre.z) ** 2)
    }
  }
  if (!(furthest > 0) || !Number.isFinite(furthest)) throw new Error('This model has no usable size.')
  const scale = MODEL_RADIUS / Math.sqrt(furthest)

  const seen = new Map() // the same file can be in a kit twice
  const pieces = []
  for (const { file, geometry, fingerprint } of parts) {
    if (parts.length > 1) {
      onProgress(`Preparing ${file.name}…`)
      await pause()
    }
    // A part of a kit turns around its own middle. A single model uses the middle of everything.
    const middle = parts.length > 1 ? geometry.boundingBox.getCenter(new THREE.Vector3()) : centre
    geometry.translate(-middle.x, -middle.y, -middle.z)
    geometry.scale(scale, scale, scale)

    // Smooth the curves, keep hard edges and flat areas, and find the edges to highlight.
    const { normals, edges, surface } = analyseSurface(geometry.attributes.position.array)
    prepareParts(geometry, surface)
    geometry.setAttribute('normal', new THREE.BufferAttribute(normals, 3))
    const copy = (seen.get(fingerprint) ?? 0) + 1
    seen.set(fingerprint, copy)
    pieces.push({
      geometry,
      edges,
      file,
      scale,
      home: middle.clone().sub(centre).multiplyScalar(scale),
      key: `${fingerprint.slice(0, 16)}-${copy}`, // the same whatever order you load the files in
    })
  }
  const together = new TextEncoder().encode(parts.map((part) => part.fingerprint).sort().join())
  return {
    pieces,
    triangles,
    scattered,
    name: parts.length > 1 ? `Kit of ${parts.length} parts: ${files.map(({ name }) => name).join(', ')}` : files[0].name,
    fingerprint: parts.length > 1 ? await getFingerprint(together) : parts[0].fingerprint,
  }
}
