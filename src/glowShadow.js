import * as THREE from 'three'

// Stands at the glow and looks in all six directions (a "cube map").
// For each direction it records how far away the nearest surface is.
export function createGlowShadow(renderer, scene) {
  const target = new THREE.WebGLCubeRenderTarget(1024, {
    type: THREE.FloatType,
    format: THREE.RedFormat,
    minFilter: THREE.NearestFilter,
    magFilter: THREE.NearestFilter,
  })
  const camera = new THREE.CubeCamera(0.005, 20, target)
  const distanceMaterial = new THREE.ShaderMaterial({
    uniforms: { source: { value: new THREE.Vector3() } },
    vertexShader: /* glsl */ `
      varying vec3 vWorld;
      void main() {
        vWorld = (modelMatrix * vec4(position, 1.0)).xyz;
        gl_Position = projectionMatrix * viewMatrix * vec4(vWorld, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 source;
      varying vec3 vWorld;
      void main() {
        gl_FragColor = vec4(distance(vWorld, source), 0.0, 0.0, 1.0);
      }
    `,
  })
  const oldColor = new THREE.Color()
  let lastState = ''

  return {
    texture: target.texture,
    // Only does the work again if the glow or a shape has moved.
    update(position, meshes) {
      const state = [position.toArray(), ...meshes.map((m) => [m.id, m.visible, ...m.matrixWorld.elements])].join()
      if (state === lastState) return
      lastState = state

      const { background, overrideMaterial } = scene
      const oldAlpha = renderer.getClearAlpha()
      renderer.getClearColor(oldColor)
      scene.background = null
      scene.overrideMaterial = distanceMaterial
      renderer.setClearColor('#000000', 0) // 0 means "nothing in this direction"
      distanceMaterial.uniforms.source.value.copy(position)
      camera.position.copy(position)
      camera.update(renderer, scene)
      scene.background = background
      scene.overrideMaterial = overrideMaterial
      renderer.setClearColor(oldColor, oldAlpha)
    },
  }
}
