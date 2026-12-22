// Builds an alien blade, a heavy rifle and a two-headed eagle badge.
// Run it with: npm.cmd run make-gear
// All three are original designs. Y is up, Z points towards you.
import { at, blade, cutout, lump, place, saveModels, spin, sweep, tube, warp } from './building-blocks.js'

// ---------- Small helpers ----------

// A straight raised line between two points, showing on both faces.
function bar(x1, y1, x2, y2, width, depth) {
  const length = Math.hypot(x2 - x1, y2 - y1)
  const [w, l] = [width / 2, length / 2]
  const shape = cutout([[-l, -w], [l, -w], [l, w], [-l, w]], depth, 0.02)
  const angle = (Math.atan2(y2 - y1, x2 - x1) * 180) / Math.PI
  return place(shape, at((x1 + x2) / 2, (y1 + y2) / 2, 0), [0, 0, angle])
}

// A ring that faces you.
function ring(x, y, radius, width, depth, segments = 40) {
  const [inner, half] = [radius - width, depth / 2]
  const shape = spin([[inner, -half], [radius, -half], [radius, half], [inner, half], [inner, -half]], segments)
  return place(shape, at(x, y, 0), [90, 0, 0])
}

// A solid disc that faces you. Six segments make a bolt head.
function disc(x, y, radius, depth, segments = 40) {
  const half = depth / 2
  const edge = Math.min(0.04, radius / 3)
  const shape = spin([[0, -half], [radius - edge, -half], [radius, edge - half], [radius, half - edge], [radius - edge, half], [0, half]], segments)
  return place(shape, at(x, y, 0), [90, 0, 0])
}

// Points along part of a circle.
function arc(x, y, radius, from, to, steps = 28) {
  return Array.from({ length: steps + 1 }, (_, i) => {
    const angle = ((from + ((to - from) * i) / steps) * Math.PI) / 180
    return [x + radius * Math.cos(angle), y + radius * Math.sin(angle)]
  })
}

// ---------- 1. Alien blade ----------

function alienBlade() {
  // The outline is stepped on the back and gently curved on the cutting side.
  const outline = [
    [0.55, 0], [0.95, 0.7], [1.08, 2.0], [1.12, 3.6], [1.05, 5.2], [0.85, 6.8], [0.4, 8.4], [-0.45, 10],
    [-0.3, 8.5], [-0.6, 7.9], [-0.6, 6.9], [-1.0, 6.4], [-1.0, 5.2], [-0.6, 4.7], [-0.6, 3.9], [-1.0, 3.4],
    [-1.0, 2.2], [-0.6, 1.7], [-0.6, 0],
  ]
  const core = [[0.3, 0], [0.5, 0.8], [0.6, 3.6], [0.45, 6.2], [0.05, 7.9], [-0.18, 7.5], [-0.28, 6.4], [-0.28, 0]]
  const shapes = [
    cutout(outline, 0.1, 0.26, 0.24), // wide bevel = sharp edge
    cutout(core, 0.62, 0.05),
  ]

  // Raised energy lines: a main line with branches that end in small rings.
  shapes.push(bar(0.1, 0.5, 0.1, 6.9, 0.1, 0.9))
  const nodes = [[0.38, 1.7, 1], [-0.17, 2.5, 1], [0.4, 3.6, 1], [-0.17, 4.6, 1], [0.34, 5.6, 1]]
  for (const [x, y] of nodes) {
    shapes.push(bar(0.1, y - 0.35, x, y - 0.1, 0.08, 0.86), ring(x, y, 0.17, 0.06, 0.96, 28), disc(x, y, 0.06, 0.96, 20))
  }
  shapes.push(ring(0.1, 7.05, 0.2, 0.07, 0.96, 28))
  // Short ribs on the stepped back edge.
  for (const y of [2.5, 2.8, 3.1, 5.5, 5.8, 6.1]) shapes.push(bar(-0.95, y, -0.5, y, 0.12, 0.74))

  // Guard: a wide crescent that holds a round power core.
  const crescent = (y, size, flip) => {
    const points = [...arc(0, 0, size, 200, 340), ...arc(0, size * 0.52, size * 1.02, 323, 217)]
    return cutout(points.map(([px, py]) => [px, y + py * flip]), 0.42, 0.06)
  }
  shapes.push(crescent(0.1, 1.95, 1))
  shapes.push(lump(0.5, 0.5, 0.5).translate(0, -0.95, 0))
  shapes.push(ring(0, -0.95, 0.72, 0.17, 0.62), ring(0, -0.95, 0.86, 0.08, 0.4))
  for (let i = 0; i < 8; i++) {
    const angle = (i * Math.PI) / 4 + Math.PI / 8
    shapes.push(disc(0.635 * Math.cos(angle), -0.95 + 0.635 * Math.sin(angle), 0.06, 0.74, 6))
  }

  // Eight-sided grip with raised bands.
  const grip = [[0, 0], [0.24, 0]]
  for (let i = 0; i < 9; i++) grip.push([0.24, i * 0.33 + 0.05], [0.33, i * 0.33 + 0.1], [0.33, i * 0.33 + 0.23], [0.24, i * 0.33 + 0.28])
  grip.push([0.24, 3.1], [0, 3.1])
  shapes.push(spin(grip, 8).translate(0, -4.75, 0))

  // Pommel: a smaller crescent, a gem and a spike.
  shapes.push(crescent(-5.05, 0.95, -1), lump(0.3, 0.3, 0.3).translate(0, -4.95, 0), ring(0, -4.95, 0.42, 0.12, 0.44))
  shapes.push(spin([[0, 0], [0.24, 0.6], [0.16, 0.95], [0, 0.95]], 8).translate(0, -6.2, 0))
  return shapes
}

// ---------- 2. Heavy rifle ----------

function heavyRifle() {
  const slot = (x, y, length) => [[x, y], [x + length, y], [x + length + 0.14, y + 0.28], [x + 0.14, y + 0.28]]
  const shapes = [
    // Main body and a thicker lower frame.
    cutout([[-2.6, 0.1], [-2.3, -0.35], [1.9, -0.35], [2.3, 0], [2.3, 1.25], [1.9, 1.6], [-1.9, 1.6], [-2.6, 1.15]], 0.9, 0.1),
    cutout([[-2.2, -0.45], [1.7, -0.45], [1.95, -0.15], [1.7, 0.2], [-2.4, 0.2]], 1.12, 0.07),
    // Top rail with teeth.
    cutout([[-1.8, 1.6], [2.1, 1.6], [2.1, 1.8], [-1.8, 1.8]], 0.42, 0.04),
    // Front guard with angled cooling slots.
    cutout([[2.2, -0.2], [4.3, -0.05], [4.6, 0.25], [4.6, 1.1], [4.3, 1.4], [2.2, 1.5]], 0.86, 0.08, 0.08,
      [slot(2.55, 0.86, 0.4), slot(3.2, 0.84, 0.4), slot(3.85, 0.82, 0.35), slot(2.55, 0.29, 0.4), slot(3.2, 0.31, 0.4), slot(3.85, 0.33, 0.35)]),
  ]
  for (let i = 0; i < 12; i++) shapes.push(bar(-1.65 + i * 0.32, 1.88, -1.49 + i * 0.32, 1.88, 0.14, 0.5))

  // Barrel: a real hole at the front, then a muzzle brake made of spaced rings.
  const barrel = [[0, 0], [0.4, 0], [0.4, 2.3], [0.26, 2.3], [0.26, 1.3], [0, 1.3]]
  const muzzle = [0.62, 0.92, 1.22].map((y) => [[0.3, y], [0.5, y], [0.56, y + 0.05], [0.56, y + 0.15], [0.5, y + 0.2], [0.3, y + 0.2], [0.3, y]])
  const lengthways = (shape) => {
    shape.userData.lengthways = true // tells the last step to keep this part round
    return shape
  }
  const wide = (shape) => lengthways(shape.scale(1.45, 1, 1.45)) // a heavy gun needs a big barrel
  shapes.push(place(wide(spin(barrel)), at(3.7, 0.72, 0), [0, 0, -90]))
  for (const part of muzzle) shapes.push(place(wide(spin(part, 8)), at(4.45, 0.72, 0), [0, 0, -90]))
  shapes.push(place(wide(spin([[0.29, 1.5], [0.6, 1.5], [0.6, 1.62], [0.48, 1.74], [0.29, 1.74], [0.29, 1.5]])), at(4.3, 0.72, 0), [0, 0, -90]))

  // Loading port: a frame around a ribbed bolt.
  shapes.push(cutout([[-0.5, 0.62], [1.3, 0.62], [1.3, 1.32], [-0.5, 1.32]], 1.16, 0.05, 0.05, [[[-0.32, 0.78], [1.12, 0.78], [1.12, 1.16], [-0.32, 1.16]]]))
  const bolt = [[0, 0], [0.5, 0]]
  for (let i = 0; i < 7; i++) bolt.push([0.5, i * 0.18 + 0.1], [0.56, i * 0.18 + 0.13], [0.56, i * 0.18 + 0.2], [0.5, i * 0.18 + 0.23])
  bolt.push([0.5, 1.4], [0, 1.4])
  shapes.push(place(spin(bolt), at(1.1, 0.97, 0), [0, 0, 90]))

  // Curved magazine with raised ribs.
  const magazine = [[0.35, -0.3], [1.45, -0.3], [1.5, -1.2], [1.68, -2.1], [1.95, -2.75], [0.85, -3.0], [0.55, -2.2], [0.38, -1.2]]
  shapes.push(cutout(magazine, 0.56, 0.06), cutout([[0.72, -2.95], [2.05, -2.65], [2.0, -2.45], [0.7, -2.72]], 0.7, 0.06))
  for (const [x1, y1, x2, y2] of [[0.42, -0.95, 1.46, -0.88], [0.46, -1.35, 1.5, -1.26], [0.54, -1.75, 1.58, -1.64], [0.62, -2.15, 1.68, -2.02]]) {
    shapes.push(bar(x1, y1, x2, y2, 0.12, 0.74))
  }

  // Grip, trigger and trigger guard.
  shapes.push(cutout([[-1.95, -0.35], [-0.95, -0.35], [-1.15, -1.1], [-1.5, -2.3], [-2.45, -2.1], [-2.15, -1.1]], 0.5, 0.1))
  for (let i = 0; i < 5; i++) shapes.push(bar(-2.02 - i * 0.075, -0.95 - i * 0.24, -1.2 - i * 0.075, -1.03 - i * 0.24, 0.09, 0.78))
  shapes.push(cutout([[-1.15, -0.4], [0.35, -0.4], [0.35, -0.95], [0.1, -1.2], [-0.95, -1.2], [-1.2, -0.95]], 0.22, 0.04, 0.04,
    [[[-1.0, -0.5], [0.2, -0.5], [0.2, -0.88], [0.03, -1.05], [-0.88, -1.05], [-1.0, -0.88]]]))
  shapes.push(sweep([[-0.45, -0.4, 0, 0.1], [-0.36, -0.68, 0, 0.08], [-0.48, -0.95, 0, 0.05]], 14, 16))

  // Short stock with a padded end.
  shapes.push(cutout([[-2.5, 0], [-2.5, 1.2], [-3.1, 1.3], [-3.5, 1.25], [-3.5, -0.65], [-3.15, -0.7]], 0.62, 0.1, 0.1,
    [[[-2.75, 0.35], [-2.75, 0.8], [-3.2, 0.85], [-3.2, 0.15]]]))
  shapes.push(cutout([[-3.8, -0.75], [-3.55, -0.8], [-3.55, 1.4], [-3.8, 1.35]], 0.8, 0.07))
  for (let i = 0; i < 6; i++) shapes.push(bar(-3.9, -0.5 + i * 0.32, -3.8, -0.5 + i * 0.32, 0.12, 0.8))

  // Scope with stepped lens rings.
  const scope = [[0, 0], [0.24, 0], [0.32, 0.06], [0.32, 0.4], [0.22, 0.52], [0.22, 1.35], [0.38, 1.6], [0.38, 2.0], [0.3, 2.0], [0.27, 1.88], [0, 1.94]]
  shapes.push(place(lengthways(spin(scope)), at(-0.95, 2.36, 0), [0, 0, -90]))
  for (const x of [-0.2, 0.3]) shapes.push(cutout([[x - 0.12, 1.85], [x + 0.12, 1.85], [x + 0.09, 2.2], [x - 0.09, 2.2]], 0.3, 0.03))
  shapes.push(place(spin([[0, 0], [0.13, 0], [0.13, 0.12], [0, 0.12]], 12), at(0.05, 2.55, 0)))

  // Bolt heads and a plain angled side panel.
  for (const [x, y] of [[-2.15, 0.45], [-0.8, 1.35], [1.65, 1.3], [2.0, 0.45]]) shapes.push(disc(x, y, 0.11, 1.22, 6))
  shapes.push(cutout([[-2.1, 0.75], [-1.0, 0.75], [-0.85, 0.95], [-1.0, 1.15], [-2.1, 1.15]], 1.14, 0.04))

  // Make the body half as wide again, but leave the round barrel and scope alone.
  const round = (shape) => shape.userData.lengthways
  return shapes.map((shape) => (round(shape) ? shape : shape.scale(1, 1, 1.5)))
}

// ---------- 3. Two-headed eagle badge ----------

// A feather with a sharp ridge. angle 0 points up, 90 points to the right.
function feather(x, y, z, angle, length, width, thickness = 0.16) {
  const half = width / 2
  const shape = blade([
    [0, -half * 0.6, half * 0.6, thickness], [length * 0.3, -half, half, thickness],
    [length * 0.72, -half * 0.95, half * 0.95, thickness * 0.85], [length * 0.9, -half * 0.55, half * 0.55, thickness * 0.55],
    [length, -0.015, 0.015, 0.01],
  ])
  return place(shape, at(x, y, z), [0, 0, -angle])
}

function eagleBadge() {
  const shapes = []
  const mix = (a, b, t) => a + (b - a) * t

  // Body with a ridge down the middle, covered in overlapping feathers.
  shapes.push(warp(lump(0.85, 1.45, 0.42, 0.95), (p) => {
    if (p.z > 0) p.z += 0.12 * Math.max(0, 1 - Math.abs(p.x) / 0.85)
  }).translate(0, 0.2, 0))
  const rows = [[1.0, 3], [0.7, 4], [0.4, 5], [0.1, 4], [-0.2, 5], [-0.5, 4], [-0.8, 3]]
  rows.forEach(([y, count], row) => {
    for (let i = 0; i < count; i++) {
      const spread = count === 1 ? 0 : (i / (count - 1)) * 2 - 1
      const x = spread * (0.14 * count)
      const bulge = 0.5 * Math.sqrt(Math.max(0, 1 - (x / 0.95) ** 2 - ((y - 0.2) / 1.7) ** 2))
      shapes.push(feather(x, y, bulge + 0.02 - row * 0.004, 180 - spread * 14, 0.52, 0.32, 0.09))
    }
  })

  for (const side of [-1, 1]) {
    // Wing: the bone rises from the shoulder, then three layers of feathers hang from it.
    const bone = (t) => [mix(0.55, 3.5, t), 0.95 + 1.9 * Math.sin(t * 1.75), 0]
    const layers = [
      { count: 11, z: 0, length: [1.7, 3.1], width: 0.5, from: 172, to: 62 },
      { count: 9, z: 0.14, length: [1.05, 1.7], width: 0.44, from: 168, to: 72 },
      { count: 8, z: 0.27, length: [0.6, 0.85], width: 0.4, from: 164, to: 84 },
    ]
    for (const { count, z, length, width, from, to } of layers) {
      for (let i = 0; i < count; i++) {
        const t = i / (count - 1)
        const [x, y] = bone(0.06 + 0.92 * t)
        const tilt = z + (i % 2) * 0.035 // neighbours sit at different heights
        shapes.push(feather(side * x, y, tilt, side * mix(from, to, t), mix(length[0], length[1], Math.sin(t * 1.9)), width))
      }
    }
    const spine = [0, 0.2, 0.4, 0.6, 0.8, 1].map((t) => {
      const [x, y] = bone(t)
      return [side * x, y, 0.24, mix(0.3, 0.17, t)]
    })
    shapes.push(sweep(spine, 40), lump(0.2, 0.2, 0.2).translate(side * 3.5, bone(1)[1], 0.24))

    // Neck, head, hooked beak and open eye.
    shapes.push(sweep([[side * 0.25, 0.9, 0.1, 0.5], [side * 0.42, 1.6, 0.16, 0.38], [side * 0.62, 2.3, 0.2, 0.29], [side * 0.86, 2.85, 0.22, 0.28]], 30))
    shapes.push(lump(0.42, 0.34, 0.31).translate(side * 1.0, 2.98, 0.22))
    shapes.push(sweep([[side * 1.2, 3.03, 0.22, 0.24], [side * 1.55, 3.05, 0.22, 0.17], [side * 1.78, 2.88, 0.22, 0.09], [side * 1.78, 2.66, 0.22, 0.012]], 26))
    shapes.push(sweep([[side * 1.2, 2.86, 0.22, 0.15], [side * 1.42, 2.78, 0.22, 0.09], [side * 1.56, 2.74, 0.22, 0.012]], 16))
    shapes.push(lump(0.075, 0.075, 0.06).translate(side * 1.12, 3.04, 0.5))
    shapes.push(place(blade([[-0.2, -0.05, 0.05, 0.05], [0.16, -0.06, 0.06, 0.06], [0.24, -0.01, 0.01, 0.01]]), at(side * 1.1, 3.15, 0.46), [0, 0, side * -78]))
    // Feathers that stand up along the neck.
    for (let i = 0; i < 5; i++) {
      const t = i / 4
      shapes.push(feather(side * mix(0.4, 0.92, t), mix(1.75, 3.1, t), 0.16, side * mix(-28, -62, t), 0.55, 0.24, 0.1))
      shapes.push(feather(side * mix(0.36, 0.78, t), mix(1.45, 2.7, t), mix(0.48, 0.45, t), side * mix(190, 205, t), 0.5, 0.26, 0.07))
    }

    // Leg and claws.
    shapes.push(sweep([[side * 0.42, -0.6, 0.05, 0.34], [side * 0.78, -1.15, 0.12, 0.24], [side * 1.0, -1.6, 0.16, 0.12]], 20))
    for (let i = 0; i < 3; i++) shapes.push(feather(side * (0.6 + i * 0.13), -0.75 - i * 0.12, 0.28, side * (165 - i * 14), 0.6, 0.26, 0.08))
    for (const [dx, dy] of [[-0.3, -0.42], [0.1, -0.55], [0.48, -0.34]]) {
      shapes.push(sweep([[side * 1.0, -1.58, 0.16, 0.12], [side * (1.0 + dx * 0.7), -1.6 + dy * 0.35, 0.3, 0.1], [side * (1.0 + dx), -1.6 + dy * 0.75, 0.24, 0.07], [side * (1.0 + dx * 0.95), -1.6 + dy * 1.15, 0.1, 0.012]], 18, 18))
    }
  }

  // Tail fan in two layers.
  for (let i = -3; i <= 3; i++) shapes.push(feather(i * 0.12, -0.9, (Math.abs(i) % 2) * 0.04, 180 - i * 13, 2.5 - Math.abs(i) * 0.16, 0.46))
  for (let i = -2; i <= 2; i++) shapes.push(feather(i * 0.12, -0.85, 0.14 + (Math.abs(i) % 2) * 0.03, 180 - i * 13, 1.35 - Math.abs(i) * 0.1, 0.38))

  // A small eight-pointed star between the heads.
  for (let i = 0; i < 8; i++) shapes.push(feather(0, 3.35, 0.2, i * 45, i % 2 ? 0.36 : 0.62, 0.2, 0.1))
  shapes.push(tube(at(0, 1.2, 0.05), at(0, 3.3, 0.18), [[0, 0.14], [1, 0.07]]), lump(0.12, 0.12, 0.12).translate(0, 3.35, 0.24))
  return shapes
}

saveModels({ 'alien-blade': alienBlade, 'heavy-rifle': heavyRifle, 'eagle-badge': eagleBadge }, 6) // 6 mm per unit
