import * as THREE from 'three'
import { EXTRAS_LAYER } from './layers.js'
import { glowShader, metalDefines } from './nmmMaterial.js'

// Turns each edge into a thin ribbon that always faces you.
const vertexShader = /* glsl */ `
  uniform mat4 paintMatrix;
  uniform float edgeWidth;
  attribute vec3 other;   // the far end of this edge
  attribute vec3 outward; // the direction the edge points
  attribute float side;
  attribute float place;
  attribute float dotSide; // 0 for a line. A corner dot is a small square with -1 or 1 here
  attribute float metal;
  attribute float label;
  varying float vMetal;
  varying float vLabel;
  varying vec2 vPlace; // where on the line or dot this is, from -1 to 1
  varying float vIsDot;
  varying vec3 vPaintOutward;
  varying vec3 vGlowNormal;
  varying vec3 vGlowPosition;

  void main() {
    vMetal = metal;
    vLabel = label;
    vPlace = vec2(place, dotSide);
    vIsDot = abs(dotSide);
    vPaintOutward = mat3(paintMatrix) * outward;
    vGlowNormal = mat3(modelMatrix) * outward;
    vGlowPosition = (modelMatrix * vec4(position, 1.0)).xyz;

    vec3 here = (modelViewMatrix * vec4(position, 1.0)).xyz;
    vec3 there = (modelViewMatrix * vec4(other, 1.0)).xyz;
    vec3 along = normalize(there - here);
    vec3 look = normalize(here);
    if (dotSide != 0.0) {
      here += vec3(side, dotSide, 0.0) * edgeWidth * 1.1 - look * (edgeWidth + 0.006);
      gl_Position = projectionMatrix * vec4(here, 1.0);
      return;
    }
    vec3 across = cross(along, look);
    across /= max(length(across), 0.0001);
    here += (across * side - along * 0.5) * edgeWidth * 0.5; // slightly longer, so lines join up
    here -= look * (edgeWidth * 0.5 + 0.003); // slightly closer to you, so the surface does not hide it
    gl_Position = projectionMatrix * vec4(here, 1.0);
  }
`

const fragmentShader = /* glsl */ `
  uniform vec3 zoneColors[ZONE_COLOR_COUNT];
  varying float vMetal;
  uniform vec3 lightDirection;
  uniform int edgeStage; // 0 = one line. 1 = wide dull line, 2 = also a thin bright line, 3 = also corner dots
  varying vec3 vPaintOutward;
  varying vec2 vPlace;
  varying float vIsDot;
  ${glowShader}

  void main() {
    // Edges that face the light are brightest. Edges in shadow only get the midtone.
    float lit = dot(normalize(vPaintOutward), lightDirection);
    int first = int(vMetal + 0.5) * 5;
    int zone = lit > 0.75 ? 4 : lit > 0.0 ? 3 : 2;
    vec3 color = zoneColors[first + zone];
    if (vIsDot > 0.5) {
      if (edgeStage < 3 || lit < 0.1 || length(vPlace) > 1.0) discard;
      color = zoneColors[first + 4];
    } else if (edgeStage > 0) {
      color = zoneColors[first + (lit > 0.0 ? 3 : 2)];
      if (edgeStage > 1 && lit > 0.25 && abs(vPlace.x) < 0.4) color = zoneColors[first + 4];
    }
    gl_FragColor = vec4(toView(addGlow(color)), 1.0);
    #include <colorspace_fragment>
  }
`

export function setupEdges({ material, preparePaint, render }) {
  const onBox = document.querySelector('#edges-on')
  const width = document.querySelector('#edge-width')
  const options = document.querySelector('#edge-options')
  const stagesBox = document.querySelector('#edge-stages')
  let stageShowsEdges = true
  let lastStage = 3 // the guide can stop after the first or second stage
  const lines = []

  const edgeMaterial = new THREE.ShaderMaterial({
    vertexShader,
    fragmentShader,
    side: THREE.DoubleSide,
    defines: metalDefines,
    // Sharing the same values means light, palette and glow changes apply to both.
    uniforms: { ...material.uniforms, edgeWidth: { value: 0.009 }, edgeStage: { value: 0 } },
  })

  function refresh() {
    options.hidden = !onBox.checked
    document.querySelector('#edge-width-value').value = `${width.value}%`
    edgeMaterial.uniforms.edgeWidth.value = 0.009 * (width.valueAsNumber / 100) * (stagesBox.checked ? 1.5 : 1)
    edgeMaterial.uniforms.edgeStage.value = stagesBox.checked ? lastStage : 0
    for (const line of lines) line.visible = onBox.checked && stageShowsEdges
    render()
  }
  onBox.addEventListener('change', refresh)
  stagesBox.addEventListener('change', refresh)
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
    hasStages: () => stagesBox.checked,
    getLines: () => lines,
    showStage(show, upTo = 3) {
      stageShowsEdges = show
      lastStage = upTo
      refresh()
    },
    refresh,
  }
}
