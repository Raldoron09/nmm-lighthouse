// Simple shapes shared by the model-making scripts. Y is up, Z is forward.
import { mkdirSync, writeFileSync } from 'node:fs'
import * as THREE from 'three'
import { STLExporter } from 'three/addons/exporters/STLExporter.js'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'

export const UP = new THREE.Vector3(0, 1, 0)
export const at = (x, y, z) => new THREE.Vector3(x, y, z)

// Keeps only corner positions, drops empty triangles and makes sure the outside faces out.
export function clean(geometry) {
  const source = (geometry.index ? geometry.toNonIndexed() : geometry).attributes.position
  const triangle = new THREE.Triangle()
  const points = []
  let volume = 0
  for (let i = 0; i < source.count; i += 3) {
    triangle.setFromAttributeAndIndices(source, i, i + 1, i + 2)
    if (triangle.getArea() < 1e-9) continue
    volume += triangle.a.dot(at(0, 0, 0).crossVectors(triangle.b, triangle.c))
    points.push(triangle.a.clone(), triangle.b.clone(), triangle.c.clone())
  }
  if (volume < 0) {
    for (let i = 0; i < points.length; i += 3) {
      const swap = points[i + 1]
      points[i + 1] = points[i + 2]
      points[i + 2] = swap
    }
  }
  return new THREE.BufferGeometry().setFromPoints(points)
}

// Moves every corner point with your own function.
export function warp(geometry, change) {
  const position = geometry.attributes.position
  const point = new THREE.Vector3()
  for (let i = 0; i < position.count; i++) {
    change(point.fromBufferAttribute(position, i))
    position.setXYZ(i, point.x, point.y, point.z)
  }
  return geometry
}

// Turn (in degrees), then move.
export function place(geometry, position, turn = [0, 0, 0]) {
  const [x, y, z] = turn.map(THREE.MathUtils.degToRad)
  geometry.applyMatrix4(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(x, y, z)))
  return geometry.translate(position.x, position.y, position.z)
}

// A rounded lump. boxy = 1 gives an egg shape, smaller numbers give a rounded box.
export function lump(width, height, depth, boxy = 1) {
  const curve = (value) => Math.sign(value) * Math.abs(value) ** boxy
  return warp(new THREE.SphereGeometry(1, 56, 36), (p) => {
    const ring = Math.hypot(p.x, p.z)
    const side = ring > 1e-6 ? p.x / ring : 0
    const front = ring > 1e-6 ? p.z / ring : 0
    // Clear tiny rounding errors, or the curve would blow them up.
    const tidy = (value) => (Math.abs(value) < 1e-9 ? 0 : value)
    const wide = curve(tidy(ring))
    p.set(width * wide * curve(tidy(side)), height * curve(tidy(p.y)), depth * wide * curve(tidy(front)))
  })
}

// Spins a list of [radius, height] points around the Y axis, like a potter's wheel.
export function spin(points, segments = 56) {
  return new THREE.LatheGeometry(points.map(([r, y]) => new THREE.Vector2(r, y)), segments)
}

// A tube from one point to another. The profile is a list of [how far along, radius].
export function tube(from, to, profile) {
  const direction = to.clone().sub(from)
  const length = direction.length()
  const points = [[0, 0], ...profile.map(([along, r]) => [r, along * length]), [0, length]]
  const geometry = spin(points)
  geometry.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(UP, direction.normalize()))
  return geometry.translate(from.x, from.y, from.z)
}

// A thin dome, used for shoulder plates.
export function dome(radius, thickness, angle) {
  const points = []
  const steps = 18
  for (let i = 0; i <= steps; i++) {
    const a = THREE.MathUtils.degToRad((angle * i) / steps)
    points.push([radius * Math.sin(a), radius * Math.cos(a)])
  }
  for (let i = steps; i >= 0; i--) {
    const a = THREE.MathUtils.degToRad((angle * i) / steps)
    points.push([(radius - thickness) * Math.sin(a), (radius - thickness) * Math.cos(a)])
  }
  return spin(points)
}

// A curved plate. bend = how far it wraps round in degrees. widthAt lets it get narrower.
export function plate(width, height, thickness, bend, widthAt = () => 1) {
  const radius = width / THREE.MathUtils.degToRad(bend)
  return warp(new THREE.BoxGeometry(width, height, thickness, 40, 30, 1), (p) => {
    const angle = (p.x * widthAt(p.y / height + 0.5)) / radius
    const r = radius + p.z
    p.set(r * Math.sin(angle), p.y, r * Math.cos(angle) - radius)
  })
}

// A blade with a sharp ridge. Each row is [height, back edge x, front edge x, ridge thickness].
export function blade(rows) {
  const points = []
  const corners = rows.map(([y, back, front, thick]) => {
    const ridge = back + (front - back) * 0.45
    return [at(back, y, 0), at(ridge, y, thick), at(front, y, 0), at(ridge, y, -thick)]
  })
  for (let i = 0; i < corners.length - 1; i++) {
    for (let j = 0; j < 4; j++) {
      const k = (j + 1) % 4
      points.push(corners[i][j], corners[i][k], corners[i + 1][j])
      points.push(corners[i][k], corners[i + 1][k], corners[i + 1][j])
    }
  }
  const [a, b, c, d] = corners[0]
  points.push(a, c, b, a, d, c)
  const [e, f, g, h] = corners.at(-1)
  points.push(e, f, g, e, g, h)
  return new THREE.BufferGeometry().setFromPoints(points)
}

// A flat outline pushed out to a thickness, with bevelled edges. Holes are more outlines.
export function cutout(outline, thickness, bevel, bevelDepth = bevel, holes = []) {
  const toPoints = (list) => list.map(([x, y]) => new THREE.Vector2(x, y))
  const shape = new THREE.Shape(toPoints(outline))
  for (const hole of holes) shape.holes.push(new THREE.Path(toPoints(hole)))
  return new THREE.ExtrudeGeometry(shape, {
    depth: thickness,
    bevelSize: bevel,
    bevelThickness: bevelDepth,
    bevelSegments: 1,
  }).translate(0, 0, -thickness / 2)
}

// A smooth curved horn or tube. Each point is [x, y, z, radius].
export function sweep(points, steps = 28, around = 24) {
  const curve = new THREE.CatmullRomCurve3(points.map(([x, y, z]) => at(x, y, z)))
  const rings = []
  let side = null
  for (let i = 0; i <= steps; i++) {
    const t = i / steps
    const place = t * (points.length - 1)
    const before = Math.min(Math.floor(place), points.length - 2)
    const radius = THREE.MathUtils.lerp(points[before][3], points[before + 1][3], place - before)
    const forward = curve.getTangent(t)
    side ??= Math.abs(forward.z) < 0.9 ? at(0, 0, 1) : at(1, 0, 0)
    side = side.clone().addScaledVector(forward, -side.dot(forward)).normalize()
    const up = forward.clone().cross(side)
    const centre = curve.getPoint(t)
    rings.push({ centre, corners: Array.from({ length: around }, (_, k) => {
      const angle = (2 * Math.PI * k) / around
      return centre.clone()
        .addScaledVector(side, radius * Math.cos(angle))
        .addScaledVector(up, radius * Math.sin(angle))
    }) })
  }
  const triangles = []
  for (let k = 0; k < around; k++) {
    const n = (k + 1) % around
    for (let i = 0; i < steps; i++) {
      const [a, b] = [rings[i].corners, rings[i + 1].corners]
      triangles.push(a[k], b[k], a[n], a[n], b[k], b[n])
    }
    triangles.push(rings[0].centre, rings[0].corners[k], rings[0].corners[n])
    triangles.push(rings[steps].centre, rings[steps].corners[n], rings[steps].corners[k])
  }
  return new THREE.BufferGeometry().setFromPoints(triangles)
}

// Joins all the shapes of each model and saves it in the "models" folder.
export function saveModels(models, millimetresPerUnit) {
  const folder = new URL('../models/', import.meta.url)
  mkdirSync(folder, { recursive: true })
  for (const [name, build] of Object.entries(models)) {
    const geometry = mergeGeometries(build().map(clean))
    geometry.scale(millimetresPerUnit, millimetresPerUnit, millimetresPerUnit)
    geometry.rotateX(Math.PI / 2) // STL files use Z as "up"
    const data = new STLExporter().parse(new THREE.Mesh(geometry), { binary: true })
    writeFileSync(new URL(`${name}.stl`, folder), data)
    console.log(`models/${name}.stl: ${geometry.attributes.position.count / 3} triangles`)
  }
}
