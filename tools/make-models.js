// Builds original armoured soldiers and saves them as STL files in "models".
// Run it with: npm.cmd run make-models
// Sizes are in simple units: a soldier is about 10 units tall. Y is up, Z is forward.
import { mkdirSync, writeFileSync } from 'node:fs'
import * as THREE from 'three'
import { STLExporter } from 'three/addons/exporters/STLExporter.js'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'

const MILLIMETRES_PER_UNIT = 4
const UP = new THREE.Vector3(0, 1, 0)
const at = (x, y, z) => new THREE.Vector3(x, y, z)

// ---------- Basic building blocks ----------

// Keeps only corner positions, drops empty triangles and makes sure the outside faces out.
function clean(geometry) {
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
function warp(geometry, change) {
  const position = geometry.attributes.position
  const point = new THREE.Vector3()
  for (let i = 0; i < position.count; i++) {
    change(point.fromBufferAttribute(position, i))
    position.setXYZ(i, point.x, point.y, point.z)
  }
  return geometry
}

// Turn (in degrees), then move.
function place(geometry, position, turn = [0, 0, 0]) {
  const [x, y, z] = turn.map(THREE.MathUtils.degToRad)
  geometry.applyMatrix4(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(x, y, z)))
  return geometry.translate(position.x, position.y, position.z)
}

// A rounded lump. boxy = 1 gives an egg shape, smaller numbers give a rounded box.
function lump(width, height, depth, boxy = 1) {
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
function spin(points, segments = 56) {
  return new THREE.LatheGeometry(points.map(([r, y]) => new THREE.Vector2(r, y)), segments)
}

// A tube from one point to another. The profile is a list of [how far along, radius].
function tube(from, to, profile) {
  const direction = to.clone().sub(from)
  const length = direction.length()
  const points = [[0, 0], ...profile.map(([along, r]) => [r, along * length]), [0, length]]
  const geometry = spin(points)
  geometry.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(UP, direction.normalize()))
  return geometry.translate(from.x, from.y, from.z)
}

// A thin dome, used for shoulder plates.
function dome(radius, thickness, angle) {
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
function plate(width, height, thickness, bend, widthAt = () => 1) {
  const radius = width / THREE.MathUtils.degToRad(bend)
  return warp(new THREE.BoxGeometry(width, height, thickness, 40, 30, 1), (p) => {
    const angle = (p.x * widthAt(p.y / height + 0.5)) / radius
    const r = radius + p.z
    p.set(r * Math.sin(angle), p.y, r * Math.cos(angle) - radius)
  })
}

// A blade with a sharp ridge. Each row is [height, back edge x, front edge x, ridge thickness].
function blade(rows) {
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

// A flat outline pushed out to a thickness, with bevelled edges.
function cutout(outline, thickness, bevel) {
  const shape = new THREE.Shape(outline.map(([x, y]) => new THREE.Vector2(x, y)))
  return new THREE.ExtrudeGeometry(shape, {
    depth: thickness,
    bevelSize: bevel,
    bevelThickness: bevel,
    bevelSegments: 1,
  }).translate(0, 0, -thickness / 2)
}

// ---------- Body parts. Each returns a list of shapes. "side" is 1 (left) or -1 (right). ----------

function head(centre, turn, style) {
  const shapes = [
    place(lump(0.6, 0.74, 0.7, 0.85), at(0, 0, 0)), // skull cap and face
    place(lump(0.5, 0.34, 0.56, 0.7), at(0, -0.5, 0.26)), // chin guard
    place(lump(0.68, 0.17, 0.82, 0.9), at(0, 0.03, 0)), // one-piece rounded visor
    place(plate(1.65, 0.2, 0.2, 165), at(0, 0.24, 0.75), [8, 0, 0]), // brow
  ]
  if (style === 'fin') {
    const fin = [[0.62, 0.3], [0.5, 0.78], [0.05, 1.12], [-0.75, 1.3], [-1.15, 1.12], [-0.72, 0.85], [-0.62, 0.2], [0, 0.4]]
    shapes.push(place(cutout(fin, 0.06, 0.05), at(0, 0, 0), [0, -90, 0]))
  } else {
    for (const x of [-0.3, 0, 0.3]) {
      const ridge = [[0.66, 0.34], [0.45, 0.72], [0, 0.88], [-0.5, 0.75], [-0.78, 0.3], [-0.4, 0.2]]
      const height = x === 0 ? 0.04 : -0.06
      shapes.push(place(cutout(ridge, 0.05, 0.05), at(x, height, 0), [0, -90, 0]))
    }
  }
  for (const side of [-1, 1]) {
    const cheek = [[0.32, -0.1], [0.12, 0.16], [-0.62, 0.34], [-0.4, -0.08], [-0.05, -0.36]]
    shapes.push(place(cutout(cheek, 0.08, 0.05), at(side * 0.61, -0.12, 0), [0, -90, 0]))
  }
  return shapes.map((shape) => place(shape.scale(1.28, 1.28, 1.28), centre, turn))
}

function torso() {
  // The breastplate has a sharp ridge down the middle, like the front of a boat.
  const chest = warp(lump(1.68, 1.25, 1.08, 0.66), (p) => {
    const height = p.y / 1.25
    p.x *= 0.9 + 0.14 * height
    if (p.z > 0) p.z += 0.62 * Math.max(0, 1 - Math.abs(p.x) / 1.6) * (1 - height * height * 0.7)
  })
  const shapes = [
    place(chest, at(0, 6.75, 0)),
    // Neck guard, open at the top.
    place(spin([[0.7, 0], [1.1, 0], [1.18, 0.28], [1.08, 0.48], [0.95, 0.46], [0.85, 0.2], [0.7, 0]]), at(0, 7.65, 0)),
    tube(at(0, 7.4, 0), at(0, 8.8, 0.1), [[0, 0.6], [1, 0.55]]), // neck
    place(spin([[0, 0], [0.3, 0], [0.24, 0.14], [0, 0.14]], 6), at(0, 6.95, 1.6), [84, 0, 0]), // chest gem
    // A flat power cell on the back.
    place(lump(0.95, 1.05, 0.42, 0.4), at(0, 6.85, -1.22)),
    tube(at(-1.15, 6.2, -1.57), at(1.15, 6.2, -1.57), [[0, 0.24], [0.08, 0.32], [0.92, 0.32], [1, 0.24]]),
    tube(at(-1.15, 7.2, -1.57), at(1.15, 7.2, -1.57), [[0, 0.24], [0.08, 0.32], [0.92, 0.32], [1, 0.24]]),
  ]
  // Stomach bands that overlap like a lobster's tail.
  for (let i = 0; i < 4; i++) {
    const band = spin([[0, 0], [1.18 + i * 0.05, 0], [1.26 + i * 0.05, 0.1], [1.14 + i * 0.05, 0.42], [0, 0.42]])
    shapes.push(place(band.scale(1, 1, 0.78), at(0, 4.7 + i * 0.3, 0)))
  }
  return shapes
}

function hips() {
  const belt = spin([[0, 0], [1.3, 0], [1.4, 0.08], [1.4, 0.3], [1.3, 0.38], [0, 0.38]]).scale(1, 1, 0.8)
  const shapes = [place(lump(1.0, 0.62, 0.78, 0.8), at(0, 4.4, 0)), place(belt, at(0, 4.5, 0))]
  const narrow = (h) => 0.72 + 0.28 * h
  shapes.push(place(plate(0.8, 1.25, 0.14, 50, narrow), at(0, 3.95, 1.16), [-8, 0, 0]))
  for (const side of [-1, 1]) {
    shapes.push(place(plate(1.0, 1.35, 0.14, 60, narrow), at(side * 0.98, 3.95, 0.94), [-10, side * 38, 0]))
    shapes.push(place(plate(1.1, 1.3, 0.14, 60, narrow), at(side * 1.5, 4.0, -0.1), [0, side * 95, side * 10]))
  }
  return shapes
}

function shoulder(centre, side) {
  // Three separate plates, each tucked under the one above.
  const plates = [[1.36, 60, 20], [1.25, 62, 48], [1.14, 64, 76]]
  return plates.map(([radius, angle, tilt]) =>
    place(dome(radius, 0.15, angle).scale(1, 1, 1.08), centre, [0, 0, -side * tilt]),
  )
}

function arm(shoulderAt, elbow, wrist) {
  const reach = wrist.clone().sub(elbow).normalize()
  const hand = wrist.clone().addScaledVector(reach, 0.42)
  return [
    tube(shoulderAt, elbow, [[0, 0.55], [0.3, 0.68], [0.75, 0.62], [1, 0.48]]),
    place(lump(0.52, 0.52, 0.52), elbow),
    // Forearm guard that flares out towards the elbow.
    tube(elbow, wrist, [[0.05, 0.55], [0.12, 0.82], [0.2, 0.82], [0.75, 0.56], [0.8, 0.64], [1, 0.62]]),
    place(lump(0.44, 0.44, 0.44, 0.6), hand),
  ]
}

// Four finger rolls around a grip. "grip" is the direction of the handle.
function fingers(hand, grip, forward) {
  const outward = forward.clone().normalize()
  const across = grip.clone().normalize()
  const sideways = across.clone().cross(outward)
  return [-0.33, -0.11, 0.11, 0.33].map((offset) => {
    const middle = hand.clone().addScaledVector(across, offset).addScaledVector(outward, 0.4)
    const start = middle.clone().addScaledVector(sideways, -0.36)
    const end = middle.clone().addScaledVector(sideways, 0.36)
    return tube(start, end, [[0, 0.07], [0.1, 0.13], [0.9, 0.13], [1, 0.07]])
  })
}

function leg(hip, knee, ankle, footTurn) {
  const shapes = [
    tube(hip, knee, [[0, 0.72], [0.25, 0.9], [0.7, 0.82], [1, 0.58]]),
    tube(knee, ankle, [[0, 0.56], [0.08, 0.76], [0.4, 0.96], [0.8, 0.78], [0.88, 0.9], [1, 0.92]]),
  ]
  // A pointed knee guard with a ridge down the middle.
  const guard = warp(lump(0.66, 0.78, 0.34, 0.9), (p) => {
    if (p.y > 0) p.x *= 1 - 0.45 * (p.y / 0.72)
    if (p.z > 0) p.z += 0.3 * Math.max(0, 1 - Math.abs(p.x) / 0.6)
  })
  shapes.push(place(guard, knee.clone().add(at(0, 0.1, 0.52)), [-6, footTurn, 0]))

  // Boot: heel, foot, two overlapping toe plates and a flat sole.
  const boot = [
    place(lump(0.62, 0.5, 0.72, 0.7), at(0, 0.5, -0.05)),
    place(lump(0.58, 0.36, 0.8, 0.7), at(0, 0.38, 0.62)),
    place(lump(0.62, 0.3, 0.42, 0.7), at(0, 0.36, 1.02)),
    place(lump(0.72, 0.14, 1.18, 0.5), at(0, 0.13, 0.36)),
  ]
  for (const shape of boot) shapes.push(place(shape.scale(1.14, 1, 1.1), at(ankle.x, 0.3, ankle.z), [0, footTurn, 0]))
  return shapes
}

function base(radius) {
  return [spin([[0, 0], [radius, 0], [radius, 0.1], [radius - 0.2, 0.32], [0, 0.32]], 72)]
}

// ---------- Finished models ----------

function glaiveSentinel() {
  const rightHand = at(-2.6, 6.2, 1.75)
  const wrist = at(-2.6, 6.05, 1.33)
  const shaftX = -2.6
  const shaftZ = 2.0
  const edge = [
    [0, -0.16, 0.2, 0.12], [0.35, -0.34, 0.42, 0.15], [0.7, -0.24, 0.5, 0.15], [1.4, -0.16, 0.62, 0.14],
    [2.1, -0.16, 0.66, 0.12], [2.7, -0.28, 0.5, 0.09], [3.15, -0.46, 0.16, 0.05], [3.4, -0.6, -0.56, 0.01],
  ]
  return [
    ...base(3.4),
    ...leg(at(0.68, 4.35, 0), at(1.05, 2.75, 0.65), at(1.2, 1.05, 0.45), 14),
    ...leg(at(-0.68, 4.35, 0), at(-1.05, 2.7, 0.15), at(-1.3, 1.05, -0.55), -24),
    ...hips(),
    ...torso(),
    ...head(at(0, 9.12, 0.2), [4, -22, 0], 'fin'),
    ...shoulder(at(1.92, 7.15, 0), 1),
    ...shoulder(at(-1.92, 7.15, 0), -1),
    ...arm(at(1.9, 7.1, 0), at(2.75, 5.75, -0.35), at(2.0, 4.85, 0.55)),
    ...fingers(at(1.72, 4.55, 0.82), at(0.4, 0.2, 0.5), at(-0.4, -0.6, 0.5)),
    ...arm(at(-1.9, 7.1, 0), at(-2.65, 5.7, 0.0), wrist),
    ...fingers(rightHand, UP, at(0, 0, 1)),
    // Shaft, collar and blade.
    tube(at(shaftX, 0.3, shaftZ), at(shaftX, 8.1, shaftZ), [[0, 0.1], [0.04, 0.2], [0.07, 0.13], [1, 0.13]]),
    tube(at(shaftX, 7.75, shaftZ), at(shaftX, 8.35, shaftZ), [[0, 0.15], [0.2, 0.25], [0.8, 0.25], [1, 0.17]]),
    place(blade(edge), at(shaftX, 8.25, shaftZ), [0, -155, 0]),
  ]
}

function shieldBulwark() {
  const swordHand = at(-2.95, 5.35, 1.55)
  const swordTurn = [28, 0, 16]
  const edge = [
    [0, -0.3, 0.3, 0.12], [0.5, -0.24, 0.24, 0.12], [2.6, -0.32, 0.32, 0.1], [3.1, -0.3, 0.3, 0.08], [3.7, -0.01, 0.01, 0.01],
  ]
  const sword = [
    tube(at(0, -0.75, 0), at(0, 0.6, 0), [[0, 0.12], [0.08, 0.2], [0.16, 0.12], [1, 0.12]]),
    place(lump(0.55, 0.13, 0.2, 0.6), at(0, 0.62, 0)),
    place(blade(edge), at(0, 0.7, 0)),
  ].map((shape) => place(shape, swordHand.clone().add(at(0, 0, 0.25)), swordTurn))

  // A tall shield, narrower at the bottom, with a raised spine and two bars.
  const taper = (h) => (h < 0.35 ? 0.45 + (0.55 * h) / 0.35 : 1)
  const shield = [
    plate(2.9, 5.2, 0.16, 75, taper),
    place(plate(2.5, 4.6, 0.16, 65, taper), at(0, 0.05, 0.1)),
    place(blade([[-2.5, -0.1, 0.1, 0.1], [-1.4, -0.3, 0.3, 0.3], [1.6, -0.3, 0.3, 0.3], [2.5, -0.1, 0.1, 0.1]]), at(0, 0, 0.18)),
    place(plate(2.6, 0.24, 0.2, 68), at(0, 1.55, 0.18)),
    place(plate(2.6, 0.24, 0.2, 68), at(0, -0.35, 0.18)),
  ].map((shape) => place(shape, at(2.6, 4.15, 2.3), [0, 22, 0]))

  return [
    ...base(3.6),
    ...leg(at(0.68, 4.35, 0), at(1.25, 2.75, 0.7), at(1.5, 1.05, 0.5), 20),
    ...leg(at(-0.68, 4.35, 0), at(-1.2, 2.7, 0.15), at(-1.55, 1.05, -0.5), -30),
    ...hips(),
    ...torso(),
    ...head(at(0, 9.08, 0.22), [6, 8, 0], 'ridges'),
    ...shoulder(at(1.92, 7.15, 0), 1),
    ...shoulder(at(-1.92, 7.15, 0), -1),
    ...arm(at(1.9, 7.1, 0), at(2.75, 5.6, 0.1), at(2.45, 4.9, 1.25)),
    ...arm(at(-1.9, 7.1, 0), at(-2.85, 5.65, 0.0), at(-2.95, 5.4, 1.15)),
    ...fingers(swordHand, at(-0.25, 0.85, 0.45), at(0, -0.45, 0.9)),
    ...sword,
    ...shield,
  ]
}

function sentinelBust() {
  // Head and chest on a stand: large, simple areas that are good for practice.
  const stand = spin([[0, 0], [1.7, 0], [1.7, 0.25], [1.35, 0.45], [0.7, 0.8], [0.55, 1.5], [0.75, 1.9], [0, 1.9]], 72)
  return [
    place(stand, at(0, 3.1, 0)),
    ...torso(),
    ...head(at(0, 9.12, 0.2), [2, 14, 0], 'fin'),
    ...shoulder(at(1.92, 7.15, 0), 1),
    ...shoulder(at(-1.92, 7.15, 0), -1),
    // Short upper arms, capped where the bust ends.
    ...[-1, 1].map((side) =>
      tube(at(side * 1.3, 7.2, 0), at(side * 2.3, 5.9, 0), [[0, 0.6], [0.4, 0.72], [0.88, 0.66], [0.9, 0.76], [1, 0.76]]),
    ),
  ]
}

const models = {
  'sentinel-glaive': glaiveSentinel,
  'bulwark-shield': shieldBulwark,
  'sentinel-bust': sentinelBust,
}

const folder = new URL('../models/', import.meta.url)
mkdirSync(folder, { recursive: true })
for (const [name, build] of Object.entries(models)) {
  const geometry = mergeGeometries(build().map(clean))
  geometry.scale(MILLIMETRES_PER_UNIT, MILLIMETRES_PER_UNIT, MILLIMETRES_PER_UNIT)
  geometry.rotateX(Math.PI / 2) // STL files use Z as "up"
  const data = new STLExporter().parse(new THREE.Mesh(geometry), { binary: true })
  writeFileSync(new URL(`${name}.stl`, folder), data)
  console.log(`models/${name}.stl: ${geometry.attributes.position.count / 3} triangles`)
}
