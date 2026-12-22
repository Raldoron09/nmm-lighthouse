import * as THREE from 'three'

const WELD_DISTANCE = 1e-4 // corners closer than this count as the same corner
const SMOOTH_ANGLE = 30 // corners sharper than this many degrees stay sharp
const EDGE_ANGLE = 35 // edges sharper than this get an edge highlight
const FLAT_ANGLE = 0.7 // faces this close in direction belong to one flat area
const FLAT_SHARE = 0.001 // a flat area counts as "large" above this share of the model
const SHORTEST_EDGE_LINE = 0.12 // joined edges shorter than this are left out, to avoid clutter
const CORNER_ARM = 0.06 // how far to follow each edge from a point to see if it bends there
const CORNER_GAP = 0.02 // corners closer together than this count as one
const CORNER_ANGLE = 130 // a bend sharper than this is a corner

const cosine = (degrees) => Math.cos(THREE.MathUtils.degToRad(degrees))

// An STL is a loose pile of triangles. This gives corners in the same place the same number.
function weld(points) {
  const count = points.length / 3
  const ids = new Int32Array(count)
  const grid = new Int32Array(count * 3)
  let size = 1
  while (size < count * 2) size *= 2
  const table = new Int32Array(size) // 0 means empty
  let unique = 0
  for (let i = 0; i < count; i++) {
    const x = Math.round(points[i * 3] / WELD_DISTANCE)
    const y = Math.round(points[i * 3 + 1] / WELD_DISTANCE)
    const z = Math.round(points[i * 3 + 2] / WELD_DISTANCE)
    let slot = (Math.imul(x, 73856093) ^ Math.imul(y, 19349663) ^ Math.imul(z, 83492791)) & (size - 1)
    while (true) {
      const id = table[slot] - 1
      if (id < 0) {
        grid.set([x, y, z], unique * 3)
        table[slot] = unique + 1
        ids[i] = unique++
        break
      }
      if (grid[id * 3] === x && grid[id * 3 + 1] === y && grid[id * 3 + 2] === z) {
        ids[i] = id
        break
      }
      slot = (slot + 1) & (size - 1)
    }
  }
  return { ids, unique }
}

// Adds what the parts tool needs: a metal number for every corner, and which triangles touch.
export function prepareParts(geometry, surface) {
  const count = geometry.attributes.position.count
  geometry.setAttribute('metal', new THREE.BufferAttribute(new Uint8Array(count), 1))
  geometry.setAttribute('label', new THREE.BufferAttribute(new Uint8Array(count), 1)) // which named part
  geometry.userData.surface = surface
}

// Works out smooth directions for every corner, and finds the sharp outer edges.
// "points" is a flat list of numbers: 9 for each triangle.
export function analyseSurface(points) {
  const corners = points.length / 3
  const faces = corners / 3
  const { ids, unique } = weld(points)

  // For each welded corner, list the triangle corners that meet there.
  const start = new Int32Array(unique + 1)
  for (let c = 0; c < corners; c++) start[ids[c] + 1]++
  for (let i = 0; i < unique; i++) start[i + 1] += start[i]
  const next = start.slice()
  const meeting = new Int32Array(corners)
  for (let c = 0; c < corners; c++) meeting[next[ids[c]]++] = c

  // Direction, area, corner angles and thinness of each triangle.
  const direction = new Float64Array(faces * 3)
  const area = new Float64Array(faces)
  const angle = new Float32Array(corners)
  const sliver = new Uint8Array(faces) // extremely thin: its direction cannot be trusted
  const longest = new Uint8Array(faces)
  let totalArea = 0
  const [a, b, c, ab, ac] = Array.from({ length: 5 }, () => new THREE.Vector3())
  const corner = [a, b, c]
  for (let f = 0; f < faces; f++) {
    corner.forEach((v, k) => v.fromArray(points, f * 9 + k * 3))
    let longestLength = 0
    for (let k = 0; k < 3; k++) {
      ab.subVectors(corner[(k + 1) % 3], corner[k])
      ac.subVectors(corner[(k + 2) % 3], corner[k])
      angle[f * 3 + k] = ab.lengthSq() && ac.lengthSq() ? ab.angleTo(ac) : 0
      if (ab.length() > longestLength) {
        longestLength = ab.length()
        longest[f] = k
      }
    }
    ab.subVectors(b, a).cross(ac.subVectors(c, a))
    const doubled = ab.length()
    area[f] = doubled / 2
    totalArea += area[f]
    sliver[f] = doubled <= longestLength * longestLength * 0.002 ? 1 : 0
    if (doubled > 0) ab.divideScalar(doubled)
    ab.toArray(direction, f * 3)
  }
  const similar = (f, g) =>
    direction[f * 3] * direction[g * 3] +
    direction[f * 3 + 1] * direction[g * 3 + 1] +
    direction[f * 3 + 2] * direction[g * 3 + 2]

  // Find large flat areas. Start from big triangles and spread to neighbours that face the same way.
  const weight = area.slice() // how strongly each triangle pulls on the smoothing
  const flatLimit = cosine(FLAT_ANGLE)
  const used = new Uint8Array(faces)
  const seeds = []
  for (let f = 0; f < faces; f++) if (area[f] > totalArea * 1e-5 && !sliver[f]) seeds.push(f)
  seeds.sort((f, g) => area[g] - area[f])
  for (const seed of seeds) {
    if (used[seed]) continue
    used[seed] = 1
    const members = [seed]
    let flatArea = 0
    for (let i = 0; i < members.length; i++) {
      flatArea += area[members[i]]
      for (let k = 0; k < 3; k++) {
        const id = ids[members[i] * 3 + k]
        for (let j = start[id]; j < start[id + 1]; j++) {
          const g = Math.floor(meeting[j] / 3)
          if (used[g] || sliver[g] || similar(seed, g) < flatLimit) continue
          used[g] = 1
          members.push(g)
        }
      }
    }
    if (flatArea > totalArea * FLAT_SHARE) for (const f of members) weight[f] = flatArea
  }

  // The triangle on the other side of an edge, or -1.
  function across(f, k) {
    const from = ids[f * 3 + k]
    const to = ids[f * 3 + ((k + 1) % 3)]
    for (let j = start[from]; j < start[from + 1]; j++) {
      const g = Math.floor(meeting[j] / 3)
      const before = g * 3 + ((meeting[j] - g * 3 + 2) % 3)
      if (g !== f && ids[before] === to) return g
    }
    return -1
  }

  const neighbours = new Int32Array(corners)
  for (let i = 0; i < corners; i++) neighbours[i] = across(Math.floor(i / 3), i % 3)

  // Slivers copy the direction of the triangle beside their longest side.
  for (let pass = 0; pass < 3; pass++) {
    for (let f = 0; f < faces; f++) {
      if (!sliver[f]) continue
      const g = neighbours[f * 3 + longest[f]]
      if (g >= 0) for (let k = 0; k < 3; k++) direction[f * 3 + k] = direction[g * 3 + k]
    }
  }

  // Smooth: blend each corner with the triangles around it that face a similar way.
  const smoothLimit = cosine(SMOOTH_ANGLE)
  const normals = new Float32Array(points.length)
  for (let i = 0; i < corners; i++) {
    const f = Math.floor(i / 3)
    let [x, y, z] = [0, 0, 0]
    const id = ids[i]
    if (start[id + 1] - start[id] < 2000) { // skip strange files with huge star-shaped fans
      for (let j = start[id]; j < start[id + 1]; j++) {
        const g = Math.floor(meeting[j] / 3)
        if (similar(f, g) < smoothLimit) continue
        const pull = weight[g] * angle[meeting[j]]
        x += direction[g * 3] * pull
        y += direction[g * 3 + 1] * pull
        z += direction[g * 3 + 2] * pull
      }
    }
    const length = Math.hypot(x, y, z)
    normals[i * 3] = length ? x / length : direction[f * 3]
    normals[i * 3 + 1] = length ? y / length : direction[f * 3 + 1]
    normals[i * 3 + 2] = length ? z / length : direction[f * 3 + 2]
  }

  // "surface" is used to pick parts of the model.
  return { normals, edges: findEdges(), surface: { neighbours, direction: Float32Array.from(direction) } }

  function findEdges() {
    const edgeLimit = cosine(EDGE_ANGLE)
    const group = Int32Array.from({ length: unique }, (_, i) => i) // which joined line each corner is on
    const find = (i) => {
      while (group[i] !== i) i = group[i] = group[group[i]]
      return i
    }
    const found = []
    for (let f = 0; f < faces; f++) {
      if (sliver[f]) continue
      for (let k = 0; k < 3; k++) {
        const g = neighbours[f * 3 + k]
        if (g <= f || sliver[g] || similar(f, g) > edgeLimit) continue
        const from = f * 3 + k
        const to = f * 3 + ((k + 1) % 3)
        // The edge sticks out if the other triangle bends away behind this one.
        const far = [0, 1, 2].map((n) => g * 3 + n).find((n) => ids[n] !== ids[from] && ids[n] !== ids[to])
        if (far === undefined) continue
        let depth = 0
        for (let n = 0; n < 3; n++) depth += direction[f * 3 + n] * (points[far * 3 + n] - points[from * 3 + n])
        if (depth > -1e-6) continue
        found.push({ f, g, from, to })
        group[find(ids[from])] = find(ids[to])
      }
    }
    const lengths = new Map()
    const size = ({ from, to }) =>
      Math.hypot(...[0, 1, 2].map((n) => points[from * 3 + n] - points[to * 3 + n]))
    for (const edge of found) {
      const line = find(ids[edge.from])
      lengths.set(line, (lengths.get(line) ?? 0) + size(edge))
    }
    const edges = found.filter((edge) => lengths.get(find(ids[edge.from])) >= SHORTEST_EDGE_LINE)
    return makeRibbons(edges, findCorners(edges))
  }

  // Finds the points where edges meet or bend sharply. They catch the most light.
  function findCorners(edges) {
    const touching = new Map() // point -> the edges that end there
    const add = (id, edge) => (touching.get(id) ?? touching.set(id, []).get(id)).push(edge)
    for (const edge of edges) {
      add(ids[edge.from], edge)
      add(ids[edge.to], edge)
    }
    const place = (corner, to) => to.fromArray(points, corner * 3)
    const [origin, here] = [new THREE.Vector3(), new THREE.Vector3()]

    // Follow one edge a little way, so tiny zigzags do not count as corners.
    function follow(id, edge) {
      let at = id
      let far = 0
      for (let step = 0; step < 60; step++) {
        const end = ids[edge.from] === at ? edge.to : edge.from
        place(end, here)
        far = here.distanceTo(origin)
        at = ids[end]
        const others = touching.get(at)
        if (far >= CORNER_ARM || others.length !== 2) break
        edge = others[0] === edge ? others[1] : others[0]
      }
      return far >= CORNER_ARM / 2 ? here.clone().sub(origin).normalize() : null
    }

    const bend = cosine(CORNER_ANGLE)
    const taken = new Set() // leaves some room between corners
    const corners = []
    for (const [id, list] of touching) {
      if (list.length < 2 || list.length > 8) continue
      const [first] = list
      const corner = ids[first.from] === id ? first.from : first.to
      place(corner, origin)
      const arms = list.map((edge) => follow(id, edge)).filter(Boolean)
      const isCorner = arms.some((arm, n) => arms.slice(n + 1).some((other) => arm.dot(other) > bend))
      if (!isCorner) continue
      const cell = origin.toArray().map((value) => Math.round(value / CORNER_GAP))
      const near = []
      for (let x = -1; x <= 1; x++) for (let y = -1; y <= 1; y++) for (let z = -1; z <= 1; z++) near.push([cell[0] + x, cell[1] + y, cell[2] + z].join())
      if (near.some((key) => taken.has(key))) continue
      taken.add(cell.join())
      corners.push({ corner, edges: list })
    }
    return corners
  }

  // Each edge becomes a flat ribbon of two triangles, and each corner a small square.
  // The shader gives them their width.
  function makeRibbons(edges, corners) {
    const count = edges.length + corners.length
    const position = new Float32Array(count * 12)
    const other = new Float32Array(count * 12)
    const outward = new Float32Array(count * 12)
    const side = new Float32Array(count * 4)
    const dotSide = new Float32Array(count * 4) // 0 for edges
    // "side" flips halfway, because each end looks at the other. This one stays the same along the edge.
    const place = Float32Array.from({ length: count * 4 }, (_, n) => (n % 2 === 0 ? 1 : -1))
    const index = new Uint32Array(count * 6)
    edges.forEach(({ f, g, from, to }, e) => {
      for (let v = 0; v < 4; v++) {
        const [here, there] = v < 2 ? [from, to] : [to, from]
        for (let n = 0; n < 3; n++) {
          position[e * 12 + v * 3 + n] = points[here * 3 + n]
          other[e * 12 + v * 3 + n] = points[there * 3 + n]
          outward[e * 12 + v * 3 + n] = direction[f * 3 + n] + direction[g * 3 + n]
        }
      }
      side.set([1, -1, -1, 1], e * 4)
      index.set([0, 1, 2, 2, 1, 3].map((n) => n + e * 4), e * 6)
    })
    corners.forEach(({ corner, edges: list }, n) => {
      const e = edges.length + n
      const point = points.subarray(corner * 3, corner * 3 + 3)
      const away = [0, 1, 2].map((k) => list.reduce((sum, { f, g }) => sum + direction[f * 3 + k] + direction[g * 3 + k], 0))
      for (let v = 0; v < 4; v++) {
        position.set(point, e * 12 + v * 3)
        other.set(point, e * 12 + v * 3)
        outward.set(away, e * 12 + v * 3)
      }
      side.set([1, -1, 1, -1], e * 4)
      dotSide.set([1, 1, -1, -1], e * 4)
      index.set([0, 1, 2, 2, 1, 3].map((k) => k + e * 4), e * 6)
    })
    const geometry = new THREE.BufferGeometry()
    geometry.setAttribute('position', new THREE.BufferAttribute(position, 3))
    geometry.setAttribute('other', new THREE.BufferAttribute(other, 3))
    geometry.setAttribute('outward', new THREE.BufferAttribute(outward, 3))
    geometry.setAttribute('side', new THREE.BufferAttribute(side, 1))
    geometry.setAttribute('place', new THREE.BufferAttribute(place, 1))
    geometry.setAttribute('dotSide', new THREE.BufferAttribute(dotSide, 1))
    geometry.setAttribute('metal', new THREE.BufferAttribute(new Uint8Array(count * 4), 1))
    geometry.setAttribute('label', new THREE.BufferAttribute(new Uint8Array(count * 4), 1))
    // The triangle beside each edge or corner.
    geometry.userData.faces = Int32Array.from([...edges.map(({ f }) => f), ...corners.map((item) => item.edges[0].f)])
    geometry.setIndex(new THREE.BufferAttribute(index, 1))
    return geometry
  }
}
