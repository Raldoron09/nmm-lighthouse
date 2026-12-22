import * as THREE from 'three'
import { toCreasedNormals } from 'three/addons/utils/BufferGeometryUtils.js'

// A "geometry" is the shape of an object. It has no colour yet.

function createBlade() {
  // Corners of the diamond-shaped cross-section: edge, front ridge, edge, back ridge.
  const outline = [[0.3, 0], [0, 0.1], [-0.3, 0], [0, -0.1]]
  const bottom = outline.map(([x, z]) => new THREE.Vector3(x, -1.2, z))
  const shoulder = outline.map(([x, z]) => new THREE.Vector3(x, 0.6, z))
  const tip = new THREE.Vector3(0, 1.2, 0)
  const points = []

  for (let i = 0; i < 4; i++) {
    const next = (i + 1) % 4
    // Two triangles for the long flat side, then one for the point.
    points.push(bottom[i], shoulder[i], bottom[next])
    points.push(shoulder[i], shoulder[next], bottom[next])
    points.push(shoulder[i], tip, shoulder[next])
  }
  // Close the bottom end.
  points.push(bottom[0], bottom[1], bottom[2])
  points.push(bottom[0], bottom[2], bottom[3])

  const geometry = new THREE.BufferGeometry().setFromPoints(points)
  geometry.computeVertexNormals() // triangles share no points, so every edge stays sharp
  return geometry
}

function createArmourPlate() {
  // Start with a flat, thin box and bend it both sideways and up and down.
  const geometry = new THREE.BoxGeometry(1.8, 1.8, 0.1, 48, 48, 1)
  const position = geometry.attributes.position

  for (let i = 0; i < position.count; i++) {
    const sideAngle = position.getX(i)
    const upAngle = position.getY(i) * 0.75
    const radius = 1 + position.getZ(i)
    position.setXYZ(
      i,
      radius * Math.sin(sideAngle) * Math.cos(upAngle),
      radius * Math.sin(upAngle) * 1.4,
      radius * Math.cos(sideAngle) * Math.cos(upAngle),
    )
  }

  geometry.center()
  // Smooth the curves, but keep corners sharper than 40 degrees.
  return toCreasedNormals(geometry, THREE.MathUtils.degToRad(40))
}

export function createShapes(material) {
  const geometries = {
    sphere: new THREE.SphereGeometry(0.9, 64, 48),
    cylinder: new THREE.CylinderGeometry(0.6, 0.6, 2.2, 64),
    blade: createBlade(),
    armourPlate: createArmourPlate(),
  }

  const group = new THREE.Group()
  Object.entries(geometries).forEach(([name, geometry], index) => {
    const mesh = new THREE.Mesh(geometry, material)
    mesh.name = name
    mesh.position.x = (index - 1.5) * 2.1 // place them in a row
    group.add(mesh)
  })
  return group
}
