import * as THREE from 'three'

// Finds the triangle under the mouse, quickly even on very detailed models.
// The graphics card draws just the one pixel under the mouse, using each triangle's number
// as its colour. Reading that colour back tells us which triangle you can see there.
export function createPicker(renderer, scene, camera) {
  const target = new THREE.WebGLRenderTarget(1, 1) // a picture of one pixel
  const pixel = new Uint8Array(4)
  const pixelCamera = new THREE.PerspectiveCamera()
  const raycaster = new THREE.Raycaster()
  const mouse = new THREE.Vector2()
  const oldColor = new THREE.Color()
  const triangle = new THREE.Triangle()
  let meshes = []

  const numberMaterial = new THREE.ShaderMaterial({
    uniforms: { meshNumber: { value: 0 } },
    vertexShader: /* glsl */ `
      flat varying int face;
      void main() {
        face = gl_VertexID / 3; // every 3 corners make one triangle
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    // Red, green and blue each hold part of the triangle's number. Alpha holds the shape's number.
    fragmentShader: /* glsl */ `
      flat varying int face;
      uniform float meshNumber;
      void main() {
        gl_FragColor = vec4(float(face & 255), float((face >> 8) & 255), float((face >> 16) & 255), meshNumber) / 255.0;
      }
    `,
  })
  numberMaterial.onBeforeRender = (_renderer, _scene, _camera, _geometry, mesh) => {
    numberMaterial.uniforms.meshNumber.value = meshes.indexOf(mesh) + 1
    numberMaterial.uniformsNeedUpdate = true // all shapes share this material
  }

  function drawPixel(x, y) {
    pixelCamera.copy(camera)
    pixelCamera.layers.set(0) // only the model, not edge lines or beads
    // Zoom in so that one pixel around the mouse fills the whole picture.
    const { clientWidth: width, clientHeight: height } = renderer.domElement
    pixelCamera.setViewOffset(width, height, ((x + 1) / 2) * width - 0.5, ((1 - y) / 2) * height - 0.5, 1, 1)

    const { background, overrideMaterial } = scene
    const oldAlpha = renderer.getClearAlpha()
    renderer.getClearColor(oldColor)
    scene.background = null
    scene.overrideMaterial = numberMaterial
    renderer.setClearColor('#000000', 0) // 0 means "nothing here"
    renderer.setRenderTarget(target)
    renderer.render(scene, pixelCamera)
    renderer.readRenderTargetPixels(target, 0, 0, 1, 1, pixel)
    renderer.setRenderTarget(null)
    scene.background = background
    scene.overrideMaterial = overrideMaterial
    renderer.setClearColor(oldColor, oldAlpha)
  }

  // x and y go from -1 to 1 across the view. Returns null if there is nothing there.
  return function pick(x, y, visibleMeshes) {
    meshes = visibleMeshes
    drawPixel(x, y)
    const mesh = meshes[pixel[3] - 1]
    if (!mesh) return null

    const faceIndex = pixel[0] + pixel[1] * 256 + pixel[2] * 65536
    const { position } = mesh.geometry.attributes
    triangle.setFromAttributeAndIndices(position, faceIndex * 3, faceIndex * 3 + 1, faceIndex * 3 + 2)
    const normal = triangle.getNormal(new THREE.Vector3()) // on the shape itself, before any turning
    for (const corner of [triangle.a, triangle.b, triangle.c]) mesh.localToWorld(corner)

    // Where exactly the line from your eye meets that triangle.
    raycaster.setFromCamera(mouse.set(x, y), camera)
    const point = new THREE.Vector3()
    // At the very rim the line can just miss it, so use the triangle's middle instead.
    if (!raycaster.ray.intersectTriangle(triangle.a, triangle.b, triangle.c, false, point)) triangle.getMidpoint(point)
    return { object: mesh, faceIndex, point, normal }
  }
}
