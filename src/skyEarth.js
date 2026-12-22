import * as THREE from 'three'
import { fromLight, toLight } from './colorMath.js'

// "Sky and earth" metal: the upper half reflects a cool sky, the lower half warm ground,
// with a sharp dark line between them where the horizon would be.
export const SKY_ZONES = ['Horizon line', 'Dark ground', 'Light ground', 'Deep sky', 'Sky', 'Pale sky', 'White spot']
// For each zone: which palette colour it starts from, and which colour is mixed in.
const RECIPES = [[0], [1, '#4a2c16'], [2, '#a3713f'], [1, '#1d3f73'], [2, '#4c80ba'], [3, '#aed0ec'], [4]]

// The seven colours for one metal palette. "tint" goes from 0 (only the palette) to 100.
export function getSkyColors(colors, tint) {
  return RECIPES.map(([from, extra]) => {
    if (!extra) return colors[from]
    const [a, b] = [toLight(colors[from]), toLight(extra)]
    return fromLight(a.map((light, n) => light + (b[n] - light) * (tint / 100)))
  })
}

export function setupSkyEarth({ material, render, onChange }) {
  const onBox = document.querySelector('#sky-on')
  const horizon = document.querySelector('#sky-horizon')
  const tint = document.querySelector('#sky-tint')
  const blendBox = document.querySelector('#sky-blend')
  const { uniforms } = material
  let palettes = []
  let stage = null // the guide's current metal step

  function update() {
    // While the guide shows an ordinary step, "sky" is missing: then show the finished look.
    const step = stage?.sky ? stage : null
    const shows = step?.shows7 ?? [0, 1, 2, 3, 4, 5, 6]
    uniforms.skyOn.value = onBox.checked
    uniforms.skyHorizon.value = horizon.valueAsNumber / 100
    uniforms.skyBlend.value = (stage ? (step ? step.blend7 : true) : blendBox.checked) ? 0.05 : 0
    uniforms.skySpot.value = shows[6] === 6
    uniforms.skyOutlined.value = [0, 1, 2, 3, 4, 5].map((edge) => (step?.outline7?.includes(edge) ? 1 : 0))
    palettes.forEach(({ colors }, number) => {
      const mixed = getSkyColors(colors, tint.valueAsNumber)
      shows.forEach((shown, n) => uniforms.skyColors.value[number * 7 + n].set(mixed[shown]))
    })
  }

  function refresh() {
    document.querySelector('#sky-options').hidden = !onBox.checked
    document.querySelector('#sky-horizon-value').value = `${horizon.value}%`
    document.querySelector('#sky-tint-value').value = `${tint.value}%`
    update()
    render()
  }
  for (const box of [onBox, blendBox]) box.addEventListener('change', refresh)
  for (const slider of [horizon, tint]) slider.addEventListener('input', refresh)
  onBox.addEventListener('change', onChange)
  tint.addEventListener('change', onChange)
  refresh()

  return {
    isOn: () => onBox.checked,
    getColors: (colors) => getSkyColors(colors, tint.valueAsNumber),
    // Called by zoneControls.js with the palette of every material number.
    setPalettes(list, newStage) {
      palettes = list
      stage = newStage
      update()
    },
  }
}

export const createSkyUniforms = (materials) => ({
  skyOn: { value: false },
  skyHorizon: { value: 0 },
  skyBlend: { value: 0 },
  skySpot: { value: true },
  skyOutlined: { value: Array(6).fill(0) },
  skyColors: { value: Array.from({ length: materials * 7 }, () => new THREE.Color()) },
})

// The shader part. "up" is how high the reflected spot lies: -1 straight down, 1 straight up.
export const skyShader = /* glsl */ `
  uniform bool skyOn;
  uniform bool skySpot;
  uniform float skyHorizon;
  uniform float skyBlend;
  uniform float skyOutlined[6];
  uniform vec3 skyColors[MATERIALS * 7];

  vec3 skyZones(int material, vec3 seen, float distanceFromLight, float spotLimit) {
    float up = asin(clamp(seen.y, -1.0, 1.0)) / (PI * 0.5) - skyHorizon;
    float pixel = max(fwidth(up) * 0.7, 0.0001);
    float soft = max(pixel, skyBlend);
    int first = material * 7;
    vec3 color = skyColors[first + 2];                                // light ground, far below
    color = mix(color, skyColors[first + 1], past(-0.4, up, soft));   // dark ground
    color = mix(color, skyColors[first], past(-0.08, up, min(soft, 0.025)));
    color = mix(color, skyColors[first + 5], past(0.0, up, pixel));   // the horizon always stays crisp
    color = mix(color, skyColors[first + 4], past(0.17, up, soft));
    color = mix(color, skyColors[first + 3], past(0.48, up, soft));
    float spotPixel = max(fwidth(distanceFromLight) * 0.7, 0.0001);
    if (skySpot) color = mix(skyColors[first + 6], color, past(spotLimit, distanceFromLight, max(spotPixel, skyBlend * 0.4)));

    float lines[5] = float[5](-0.4, -0.08, 0.0, 0.17, 0.48);
    for (int i = 0; i < 5; i++) {
      color = mix(color, outlineColor, skyOutlined[i] * (1.0 - smoothstep(1.5, 2.5, abs(up - lines[i]) / pixel)));
    }
    return mix(color, outlineColor, skyOutlined[5] * (1.0 - smoothstep(1.5, 2.5, abs(distanceFromLight - spotLimit) / spotPixel)));
  }
`
