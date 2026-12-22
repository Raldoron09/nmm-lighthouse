import * as THREE from 'three'
import { EXTRAS_LAYER, WEAR_LAYER } from './layers.js'

const EDGE_REACH = 0.055 // how far from an edge paint can chip off. Models are about 3 wide
export const RUST_COLORS = [
  { name: 'Dark rust', color: '#3a1a10' },
  { name: 'Rust', color: '#7d3714' },
  { name: 'Fresh rust', color: '#c86a26' },
]
const KINDS = ['scratches', 'chips', 'rust']

// Weathering: scratches on open areas, chips along edges, rust in recesses.
// To know which pixels lie near an edge, it first draws every edge as a wide ribbon
// into a hidden picture. The model's shader then reads that picture.
export function setupWeathering({ material, renderer, scene, camera, render, getEdgeLines, onChange }) {
  const boxes = KINDS.map((kind) => document.querySelector(`#wear-${kind}`))
  const amount = document.querySelector('#wear-amount')
  const { uniforms } = material
  let shown = KINDS.length // the guide can show only the first few kinds
  let marked = 0

  RUST_COLORS.forEach(({ color }, n) => uniforms.rustColors.value[n].set(color))
  const target = new THREE.WebGLRenderTarget(1, 1, {
    type: THREE.HalfFloatType,
    minFilter: THREE.NearestFilter,
    magFilter: THREE.NearestFilter,
  })
  const size = new THREE.Vector2()
  const oldColor = new THREE.Color()
  const ribbonMaterial = new THREE.ShaderMaterial({
    side: THREE.DoubleSide,
    uniforms: { reach: { value: EDGE_REACH } },
    vertexShader: /* glsl */ `
      uniform float reach;
      attribute vec3 other;
      attribute float side;
      attribute float place;
      attribute float dotSide;
      varying float vSide;
      varying float vDepth;
      void main() {
        vec3 here = (modelViewMatrix * vec4(position, 1.0)).xyz;
        vec3 there = (modelViewMatrix * vec4(other, 1.0)).xyz;
        vec3 along = normalize(there - here + vec3(0.0, 0.0, 0.0000001));
        vec3 across = cross(along, normalize(here));
        across /= max(length(across), 0.0001);
        vDepth = -here.z;
        vSide = place;
        if (dotSide == 0.0) here += (across * side - along * 0.5) * reach;
        gl_Position = projectionMatrix * vec4(here, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      varying float vSide;
      varying float vDepth;
      void main() {
        gl_FragColor = vec4(1.0 - abs(vSide), vDepth, 0.0, 1.0);
      }
    `,
  })

  const isOn = (kind) => boxes[KINDS.indexOf(kind)].checked
  const isShown = (index) => boxes[index].checked && index < shown

  function update() {
    KINDS.forEach((kind, n) => (uniforms.wearOn.value[n] = isShown(n) ? 1 : 0))
    if (!isShown(1)) return // only chips need the picture of the edges
    renderer.getDrawingBufferSize(size)
    if (target.width !== size.x || target.height !== size.y) target.setSize(size.x, size.y)

    const lines = getEdgeLines()
    const before = lines.map((line) => [line, line.visible, line.material, line.onBeforeRender])
    for (const line of lines) {
      line.visible = true
      line.material = ribbonMaterial
      line.onBeforeRender = () => {}
      line.layers.set(WEAR_LAYER)
    }
    const { background } = scene
    const mask = camera.layers.mask
    const oldAlpha = renderer.getClearAlpha()
    renderer.getClearColor(oldColor)
    scene.background = null
    camera.layers.set(WEAR_LAYER)
    uniforms.wearEdges.value = null
    renderer.setClearColor('#000000', 0)
    renderer.setRenderTarget(target)
    renderer.clear()
    renderer.render(scene, camera)
    renderer.setRenderTarget(null)
    renderer.setClearColor(oldColor, oldAlpha)
    camera.layers.mask = mask
    scene.background = background
    for (const [line, visible, lineMaterial, onBeforeRender] of before) {
      line.visible = visible
      line.material = lineMaterial
      line.onBeforeRender = onBeforeRender
      line.layers.set(EXTRAS_LAYER)
    }
    uniforms.wearEdges.value = target.texture
  }

  function refresh() {
    document.querySelector('#wear-options').hidden = !boxes.some((box) => box.checked)
    document.querySelector('#wear-amount-value').value = `${amount.value}%`
    uniforms.wearAmount.value = amount.valueAsNumber / 100
    uniforms.wearMarked.value = marked
    render()
  }
  for (const box of boxes) {
    box.addEventListener('change', () => {
      refresh()
      onChange()
    })
  }
  amount.addEventListener('input', refresh)
  refresh()

  return {
    update,
    isOn,
    needsRecess: () => isShown(2), // rust gathers in recesses
    // "count" is how many kinds to show, "mark" which one to show in pink (1, 2 or 3).
    showStage(count, mark = 0) {
      shown = count
      marked = mark
      refresh()
    },
  }
}

export const createWearUniforms = () => ({
  wearOn: { value: [0, 0, 0] },
  wearAmount: { value: 0.5 },
  wearMarked: { value: 0 },
  wearEdges: { value: null },
  rustColors: { value: [new THREE.Color(), new THREE.Color(), new THREE.Color()] },
})

export const wearShader = /* glsl */ `
  uniform float wearOn[3]; // scratches, chips, rust
  uniform float wearAmount;
  uniform int wearMarked;
  uniform sampler2D wearEdges; // how near each pixel is to an edge, and how far that edge is from you
  uniform vec3 rustColors[3];
  varying vec3 vModelPosition; // on the shape itself, so marks stay in place when it turns
  varying vec3 vModelNormal;

  float random(vec3 p) {
    p = fract(p * vec3(0.1031, 0.1030, 0.0973));
    p += dot(p, p.yxz + 33.33);
    return fract((p.x + p.y) * p.z);
  }
  // Smooth random bumps, from 0 to 1.
  float bumps(vec3 p) {
    vec3 cell = floor(p);
    vec3 f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    return mix(
      mix(mix(random(cell), random(cell + vec3(1, 0, 0)), f.x), mix(random(cell + vec3(0, 1, 0)), random(cell + vec3(1, 1, 0)), f.x), f.y),
      mix(mix(random(cell + vec3(0, 0, 1)), random(cell + vec3(1, 0, 1)), f.x), mix(random(cell + vec3(0, 1, 1)), random(cell + vec3(1, 1, 1)), f.x), f.y),
      f.z);
  }
  float roughBumps(vec3 p) {
    return bumps(p) * 0.6 + bumps(p * 2.3 + 7.0) * 0.4;
  }

  // Short straight lines. x = the dark line, y = the light line just below it.
  vec2 scratches() {
    vec3 n = abs(normalize(vModelNormal));
    // Lay a flat grid over the side that this surface mostly faces.
    vec2 p = n.x > n.y && n.x > n.z ? vModelPosition.zy : n.y > n.z ? vModelPosition.xz : vModelPosition.xy;
    float face = n.x > n.y && n.x > n.z ? 1.0 : n.y > n.z ? 2.0 : 3.0;
    float size = 0.3;
    float pixel = max(length(fwidth(p)) * 0.6, 0.0001);
    if (pixel > 0.012) return vec2(0.0); // almost edge-on, where lines would turn into dots
    vec2 found = vec2(0.0);
    vec2 home = floor(p / size);
    for (int x = -1; x <= 1; x++) {
      for (int y = -1; y <= 1; y++) {
        vec3 cell = vec3(home + vec2(x, y), face * 17.0) + 100.0;
        if (random(cell) > 0.12 + wearAmount * 0.6) continue;
        vec2 middle = (home + vec2(x, y) + vec2(random(cell + 3.1), random(cell + 5.7))) * size;
        float turn = (random(cell + 9.3) - 0.5) * 2.4 + 0.6;
        vec2 along = vec2(cos(turn), sin(turn));
        float halfLength = mix(0.03, 0.13, random(cell + 1.9));
        vec2 from = p - middle;
        float t = clamp(dot(from, along), -halfLength, halfLength);
        float width = 0.0035 * (1.0 - 0.7 * abs(t) / halfLength); // thinner towards the ends
        found.x = max(found.x, 1.0 - smoothstep(width - pixel, width + pixel, length(from - along * t)));
        vec2 lower = from + vec2(0.0, 0.0065);
        t = clamp(dot(lower, along), -halfLength, halfLength);
        found.y = max(found.y, 1.0 - smoothstep(width - pixel, width + pixel, length(lower - along * t)));
      }
    }
    return found;
  }

  vec3 addWear(vec3 color, vec3 dark, vec3 light, float recess) {
    if (wearOn[2] > 0.5) {
      // Rust: strongest in recesses, stretched downwards as if water ran there.
      float patches = roughBumps(vModelPosition * vec3(7.0, 3.5, 7.0));
      float rust = patches + min(recess, 0.35) * 1.5 + (wearAmount - 0.5) * 0.35;
      float pixel = max(fwidth(patches), 0.002);
      vec3 rusty = mix(rustColors[1], rustColors[0], smoothstep(0.86 - pixel, 0.86 + pixel, rust));
      float speckle = bumps(vModelPosition * 60.0);
      rusty = mix(rusty, rustColors[2], step(0.68, speckle));
      if (wearMarked == 3) rusty = outlineColor;
      color = mix(color, rusty, smoothstep(0.72 - pixel, 0.72 + pixel, rust));
    }
    if (wearOn[0] > 0.5) {
      vec2 lines = scratches();
      color = mix(color, wearMarked == 1 ? outlineColor : light, lines.y);
      color = mix(color, wearMarked == 1 ? outlineColor : dark, lines.x);
    }
    if (wearOn[1] > 0.5) {
      vec4 edge = texelFetch(wearEdges, ivec2(gl_FragCoord.xy), 0);
      // An edge of something in front, such as an arm, must not chip the chest behind it.
      float near = abs(edge.g + vViewPosition.z) < 0.09 ? edge.r : 0.0;
      float rough = roughBumps(vModelPosition * 24.0);
      float pixel = max(fwidth(rough), 0.002);
      // Nothing chips away from an edge. Close to it, the limit drops.
      float limit = 1.0 - near * mix(0.3, 0.64, wearAmount);
      float chip = near > 0.0 ? smoothstep(limit - pixel, limit + pixel, rough) : 0.0;
      float rim = near > 0.0 ? smoothstep(limit - pixel, limit + pixel, rough + 0.045) : 0.0;
      color = mix(color, wearMarked == 2 ? outlineColor : light, rim);
      color = mix(color, wearMarked == 2 ? outlineColor : dark, chip);
    }
    return color;
  }
`
