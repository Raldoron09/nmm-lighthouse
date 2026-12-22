import * as THREE from 'three'
import { glowShader } from './nmmMaterial.js'

export const EXTRAS_LAYER = 1 // things that must not cast glow shadows

// Turns each edge into a thin ribbon that always faces you.
const vertexShader = /* glsl */ `
  uniform mat4 paintMatrix;
  uniform float edgeWidth;
  attribute vec3 other;   // the far end of this edge
  attribute vec3 outward; // the direction the edge points
  attribute float side;
  varying vec3 vPaintOutward;
  varying vec3 vGlowNormal;
  varying vec3 vGlowPosition;

  void main() {
    vPaintOutward = mat3(paintMatrix) * outward;
    vGlowNormal = mat3(modelMatrix) * outward;
    vGlowPosition = (modelMatrix * vec4(position, 1.0)).xyz;

    vec3 here = (modelViewMatrix * vec4(position, 1.0)).xyz;
    vec3 there = (modelViewMatrix * vec4(other, 1.0)).xyz;
    vec3 along = normalize(there - here);
    vec3 look = normalize(here);
    vec3 across = cross(along, look);
    across /= max(length(across), 0.0001);
    here += (across * side - along * 0.5) * edgeWidth * 0.5; // slightly longer, so lines join up
    here -= look * (edgeWidth * 0.5 + 0.003); // slightly closer to you, so the surface does not hide it
    gl_Position = projectionMatrix * vec4(here, 1.0);
  }
`

const fragmentShader = /* glsl */ `
  uniform vec3 zoneColors[5];
  uniform vec3 lightDirection;
  varying vec3 vPaintOutward;
  ${glowShader}

  void main() {
    // Edges that face the light are brightest. Edges in shadow only get the midtone.
    float lit = dot(normalize(vPaintOutward), lightDirection);
    vec3 color = lit > 0.75 ? zoneColors[4] : lit > 0.0 ? zoneColors[3] : zoneColors[2];
    gl_FragColor = vec4(addGlow(color), 1.0);
    #include <colorspace_fragment>
  }
`

export function setupEdges({ material, preparePaint, render }) {
  const onBox = document.querySelector('#edges-on')
  const width = document.querySelector('#edge-width')
  const options = document.querySelector('#edge-options')
  let stageShowsEdges = true
  const lines = []

  const edgeMaterial = new THREE.ShaderMaterial({
    vertexShader,
    fragmentShader,
    side: THREE.DoubleSide,
    // Sharing the same values means light, palette and glow changes apply to both.
    uniforms: { ...material.uniforms, edgeWidth: { value: 0.009 } },
  })

  function refresh() {
    options.hidden = !onBox.checked
    document.querySelector('#edge-width-value').value = `${width.value}%`
    edgeMaterial.uniforms.edgeWidth.value = 0.009 * (width.valueAsNumber / 100)
    for (const line of lines) line.visible = onBox.checked && stageShowsEdges
    render()
  }
  onBox.addEventListener('change', refresh)
  width.addEventListener('input', refresh)

  return {
    // Adds edge lines to a shape. They turn with it because they are attached to it.
    attach(mesh, geometry) {
      const line = new THREE.Mesh(geometry, edgeMaterial)
      line.userData.owner = mesh
      line.onBeforeRender = preparePaint
      line.layers.set(EXTRAS_LAYER)
      line.visible = onBox.checked && stageShowsEdges
      mesh.add(line)
      lines.push(line)
    },
    detach(mesh) {
      for (const line of [...mesh.children]) {
        lines.splice(lines.indexOf(line), 1)
        line.geometry.dispose()
        mesh.remove(line)
      }
    },
    isOn: () => onBox.checked,
    showStage(show) {
      stageShowsEdges = show
      refresh()
    },
    refresh,
  }
}
