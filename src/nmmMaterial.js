import * as THREE from 'three'
import { PALETTE_SLOTS } from './paletteLibrary.js'
import { surfaceIds } from './palettes.js'
import { createSkyUniforms, skyShader } from './skyEarth.js'
import { createWearUniforms, wearShader } from './weathering.js'

export const MAX_GLOWS = 4
const MATERIALS = PALETTE_SLOTS + 1 // the main palette plus every palette slot

export const metalDefines = {
  MATERIALS,
  ZONE_COLOR_COUNT: 5 * MATERIALS,
  SURFACES: surfaceIds.length,
  LEATHER: surfaceIds.indexOf('leather'),
  CLOTH: surfaceIds.indexOf('cloth'),
  GEM: surfaceIds.indexOf('gem'),
  MAX_GLOWS,
}

// Runs once for every corner point of a shape: works out where it is on screen.
const vertexShader = /* glsl */ `
  // Where the shape is for painting. Normally that is where you see it, but while
  // the light is locked it stays where the shape was when you locked it.
  uniform mat4 paintMatrix;
  uniform vec3 roomCentre; // the middle of the pretend room, measured on the shape itself

  varying vec3 vNormal;    // which way the surface faces
  varying vec3 vPosition;  // where the point is in the scene
  varying vec3 vFromCentre; // where the point is, measured from the room's centre
  attribute float metal; // which material this triangle has, 0 = the main palette
  varying float vMetal;
  attribute float label; // which named part this triangle belongs to, 0 = none
  varying float vLabel;
  varying vec3 vModelPosition;
  varying vec3 vModelNormal;
  varying vec3 vGlowNormal;   // the same, but always where you see the shape now
  varying vec3 vGlowPosition;
  varying vec3 vViewPosition; // where the point is, seen from the camera

  void main() {
    vMetal = metal;
    vLabel = label;
    vModelPosition = position;
    vModelNormal = normal;
    vGlowNormal = mat3(modelMatrix) * normal;
    vGlowPosition = (modelMatrix * vec4(position, 1.0)).xyz;
    vec4 paintPosition = paintMatrix * vec4(position, 1.0);
    vNormal = mat3(paintMatrix) * normal;
    vPosition = paintPosition.xyz;
    vFromCentre = paintPosition.xyz - (paintMatrix * vec4(roomCentre, 1.0)).xyz;
    vViewPosition = (modelViewMatrix * vec4(position, 1.0)).xyz;
    gl_Position = projectionMatrix * vec4(vViewPosition, 1.0);
  }
`

// Glow (OSL). The edge highlights use this too.
export const glowShader = /* glsl */ `
  uniform vec3 glowColors[MAX_GLOWS * 4]; // for each glow: faint, middle, bright, hot centre
  uniform vec3 glowPosition[MAX_GLOWS];
  uniform float glowReach[MAX_GLOWS];     // 0 = this glow is not used
  uniform float glowSoftness;
  uniform int glowLayers;      // how many glow zones to show, 0 = no glow
  uniform bool glowShadowOn;
  uniform bool greyView;       // the black and white view
  uniform samplerCube glowShadow[MAX_GLOWS]; // distance from the glow to the nearest surface, all around it
  varying vec3 vGlowNormal;
  varying vec3 vGlowPosition;

  // 0 before the limit, 1 after it. A crisp edge still blends about one pixel,
  // to avoid jagged lines.
  float past(float limit, float value, float blend) {
    return smoothstep(limit - blend, limit + blend, value);
  }

  // 1 = the glow can reach this point, 0 = something is in the way.
  float glowVisible(samplerCube shadowMap, vec3 source, vec3 normal) {
    if (!glowShadowOn) return 1.0;
    // Start slightly above the surface, so it does not shade itself.
    vec3 ray = vGlowPosition + normal * 0.015 - source;
    float distanceHere = length(ray);
    vec3 sideways = normalize(cross(ray, abs(ray.y) < 0.9 * distanceHere ? vec3(0, 1, 0) : vec3(1, 0, 0)));
    vec3 upwards = cross(sideways, ray / distanceHere);
    float clear = 0.0;
    // Look in 9 nearly identical directions, for a smoother shadow edge.
    for (int x = -1; x <= 1; x++) {
      for (int y = -1; y <= 1; y++) {
        vec3 nudge = (sideways * float(x) + upwards * float(y)) * distanceHere * 0.0015;
        float nearest = textureCube(shadowMap, ray + nudge).r;
        clear += nearest == 0.0 || distanceHere < nearest + 0.012 ? 1.0 : 0.0;
      }
    }
    return clear / 9.0;
  }

  // Each glow is strongest on surfaces that are close to the source and face it.
  vec3 addGlow(vec3 color) {
    if (glowLayers == 0) return color;
    vec3 normal = normalize(vGlowNormal);
    float strength[MAX_GLOWS];
    float blend[MAX_GLOWS];
    float visible[MAX_GLOWS];
    for (int i = 0; i < MAX_GLOWS; i++) {
      vec3 toGlow = glowPosition[i] - vGlowPosition;
      float closeness = max(1.0 - length(toGlow) / max(glowReach[i], 0.0001), 0.0);
      float towards = max((dot(normal, normalize(toGlow)) + 0.35) / 1.35, 0.0);
      strength[i] = closeness * towards;
      blend[i] = max(fwidth(strength[i]) * 0.7, max(glowSoftness, 0.0001));
    }
    // Graphics cards want a fixed number here, so this is written out once for each glow.
    ${Array.from({ length: MAX_GLOWS }, (_, i) => `
    visible[${i}] = strength[${i}] > 0.0 ? glowVisible(glowShadow[${i}], glowPosition[${i}], normal) : 0.0;`).join('')}

    // Paint the faint zones of every glow first, then the brighter ones on top.
    // The outer zones are see-through, like a glaze, so the surface still shows underneath.
    for (int layer = 0; layer < min(glowLayers, 4); layer++) {
      float limit = layer == 0 ? 0.12 : layer == 1 ? 0.3 : layer == 2 ? 0.5 : 0.7;
      float cover = layer == 0 ? 0.55 : layer == 1 ? 0.8 : 1.0;
      for (int i = 0; i < MAX_GLOWS; i++) {
        color = mix(color, glowColors[i * 4 + layer], cover * visible[i] * past(limit, strength[i], blend[i]));
      }
    }
    return color;
  }

  // The guide can work on one named part at a time. Everything else fades away.
  uniform float focusLabel; // -1 = show everything
  uniform vec3 focusBackground;
  varying float vLabel;

  // Black and white view: keep only how bright the colour looks.
  vec3 toView(vec3 color) {
    if (focusLabel >= 0.0 && abs(vLabel - focusLabel) > 0.5) {
      color = mix(vec3(dot(color, vec3(0.2126, 0.7152, 0.0722))), focusBackground, 0.72);
    }
    return greyView ? vec3(dot(color, vec3(0.2126, 0.7152, 0.0722))) : color;
  }
`

// Recess shading. recess.js explains the idea and fills in these values.
const RECESS_SAMPLES = 32
const recessShader = /* glsl */ `
  uniform bool recessOn;
  uniform bool recessMarked;
  uniform sampler2D recessDepth; // how far away everything on screen is
  uniform vec4 recessLens;       // half the view's width and height at distance 1, then its near and far limits
  uniform vec2 recessSize;       // the picture's size in pixels
  uniform float recessRadius;
  uniform float recessLimit;
  varying vec3 vViewPosition;

  // How deep this point lies in a recess. 0 = not at all.
  float findRecess(vec3 smoothNormal) {
    // On a rounded surface made of flat triangles the two directions differ, so trust neither alone.
    vec3 flatNormal = normalize(cross(dFdx(vViewPosition), dFdy(vViewPosition)));
    float pixels = max(recessRadius / (-vViewPosition.z * recessLens.y) * recessSize.y * 0.5, 2.0);
    float reach = pixels / recessSize.y * 2.0 * recessLens.y * -vViewPosition.z;
    float total = 0.0;
    for (int i = 0; i < RECESS_SAMPLES; i++) {
      // Points in a spiral, spread evenly over a circle.
      float turn = float(i) * 2.399963;
      float away = sqrt((float(i) + 0.5) / float(RECESS_SAMPLES));
      ivec2 spot = ivec2(gl_FragCoord.xy + vec2(cos(turn), sin(turn)) * away * pixels);
      if (any(lessThan(spot, ivec2(0))) || any(greaterThanEqual(spot, ivec2(recessSize)))) continue;
      float depth = texelFetch(recessDepth, spot, 0).r;
      if (depth >= 1.0) continue; // nothing there
      float z = recessLens.z * recessLens.w / (recessLens.w - depth * (recessLens.w - recessLens.z));
      vec2 across = ((vec2(spot) + 0.5) / recessSize * 2.0 - 1.0) * recessLens.xy;
      vec3 arrow = vec3(across * z, -z) - vViewPosition;
      float gap = length(arrow);
      float rise = min(dot(arrow, smoothNormal), dot(arrow, flatNormal)) / max(gap, 0.00001);
      // Something far in front, such as an arm before a chest, does not make a recess.
      total += smoothstep(0.12, 0.6, rise) * (1.0 - smoothstep(1.0, 2.0, gap / reach));
    }
    return total / float(RECESS_SAMPLES);
  }
`

// Runs once for every pixel: picks one of the five colours.
const fragmentShader = /* glsl */ `
  uniform vec3 zoneColors[ZONE_COLOR_COUNT]; // five colours for each material
  uniform float surfaceKinds[MATERIALS];      // metal, leather, cloth or gem
  varying float vMetal;
  uniform vec3 lightDirection;
  uniform vec3 eyePosition; // where you look from, or looked from when you locked the light
  // These hold one set of numbers for each kind of surface.
  uniform float zoneLimits[SURFACES * 4]; // where each zone ends, brightest zone first
  uniform float bounceStart[SURFACES];    // metal: where the weak light from the opposite side begins
                                          // gem: where the white dot begins
  uniform float softness[SURFACES * 5];   // how far each edge is blended, 0 = a crisp edge
  uniform float outlined[SURFACES * 5];   // 1 = draw a line along this edge
  uniform vec3 outlineColor;
  varying vec3 vNormal;
  varying vec3 vPosition;
  varying vec3 vFromCentre;
  uniform float roomSize;      // size of the pretend room that the metal reflects
  ${glowShader}
  ${recessShader}
  ${skyShader}
  ${wearShader}

  void main() {
    // 1. Bounce your line of sight off the surface, like a mirror.
    vec3 lookDirection = normalize(vPosition - eyePosition);
    vec3 facing = normalize(vNormal);
    //    While the light is locked you can turn the model and see its far side.
    //    Paint that side as if you stood opposite, with the light on the same side.
    float facingAway = max(dot(facing, lookDirection), 0.0);
    facing -= 2.0 * facingAway * lookDirection;
    vec3 bounced = reflect(lookDirection, facing);

    // 2. Follow it until it hits the wall of a round room around the shape.
    //    Without the room, a flat blade side would be almost one single colour.
    float along = dot(vFromCentre, bounced);
    float inside = roomSize * roomSize - dot(vFromCentre, vFromCentre);
    float travel = -along + sqrt(max(along * along + inside, 0.0));
    vec3 seen = normalize(vFromCentre + bounced * travel);

    // 3. How far is that spot from the light? 0 = at the light, 1 = opposite it.
    float distanceFromLight = acos(clamp(dot(seen, lightDirection), -1.0, 1.0)) / PI;
    float edgeDistance; // used for the bounce light, or a gem's white dot

    //    Other surfaces are not mirrors. What counts is how far they turn away from the light.
    int material = int(vMetal + 0.5);
    int kind = int(surfaceKinds[material] + 0.5);
    float turnedAway = acos(clamp(dot(normalize(vNormal), lightDirection), -1.0, 1.0)) / PI;
    float shine = acos(clamp(dot(bounced, lightDirection), -1.0, 1.0)) / PI;
    if (kind == CLOTH) distanceFromLight = turnedAway;
    if (kind == LEATHER) distanceFromLight = mix(turnedAway, shine, 0.5); // a soft, wide sheen
    if (kind == GEM) {
      // Light goes through a gem, so the side away from the light is the brightest.
      distanceFromLight = 1.0 - turnedAway;
      edgeDistance = 1.0 - shine;
    } else {
      edgeDistance = distanceFromLight;
    }

    // 4. Turn that distance into a flat colour.
    float pixel = max(fwidth(distanceFromLight) * 0.7, 0.0001);
    float edgePixel = max(fwidth(edgeDistance) * 0.7, 0.0001);
    int first = material * 5; // where this material's colours start in the list
    vec3 color = zoneColors[first + 4];
    for (int i = 0; i < 4; i++) {
      float blend = max(pixel, softness[kind * 5 + i]);
      color = mix(color, zoneColors[first + 3 - i], past(zoneLimits[kind * 4 + i], distanceFromLight, blend));
    }
    vec3 extra = zoneColors[first + (kind == GEM ? 4 : 1)];
    color = mix(color, extra, past(bounceStart[kind], edgeDistance, max(edgePixel, softness[kind * 5 + 4])));

    // 5. In the painting guide, draw a thin line along the edge you are painting.
    for (int i = 0; i < 5; i++) {
      float pixelsAway = i < 4
        ? abs(distanceFromLight - zoneLimits[kind * 4 + min(i, 3)]) / pixel
        : abs(edgeDistance - bounceStart[kind]) / edgePixel;
      color = mix(color, outlineColor, outlined[kind * 5 + i] * (1.0 - smoothstep(1.5, 2.5, pixelsAway)));
    }

    //    Sky and earth is another way to paint metal, so it replaces all of the above.
    bool isMetal = kind == 0;
    if (skyOn && isMetal) color = skyZones(material, seen, distanceFromLight, max(zoneLimits[0], 0.0));

    // 6. Draw dark lines in the recesses.
    bool rusty = isMetal && wearOn[2] > 0.5;
    float recess = recessOn || rusty ? findRecess(normalize(mat3(viewMatrix) * vGlowNormal)) : 0.0;
    if (recessOn) {
      vec3 dark = recessMarked ? outlineColor : zoneColors[first] * 0.4; // the same as getRecessColor
      color = mix(color, dark, smoothstep(recessLimit * 0.8, recessLimit * 1.2, recess));
    }

    // 7. Scratches, chips and rust, only on metal.
    if (isMetal && wearOn[0] + wearOn[1] + wearOn[2] > 0.0) {
      color = addWear(color, zoneColors[first] * 0.6, zoneColors[first + 3], recess);
    }

    // 8. Add the coloured glow (OSL), if there is one.
    color = addGlow(color);

    gl_FragColor = vec4(toView(color), 1.0);
    #include <colorspace_fragment>
  }
`

export function createNmmMaterial() {
  return new THREE.ShaderMaterial({
    vertexShader,
    // PI is not built in to this kind of shader, so define it here.
    defines: { PI: Math.PI, RECESS_SAMPLES, ...metalDefines },
    fragmentShader,
    // Uniforms are values we can change while the app runs.
    // zoneControls.js fills in the colours and sizes.
    uniforms: {
      zoneColors: { value: Array.from({ length: metalDefines.ZONE_COLOR_COUNT }, () => new THREE.Color()) },
      lightDirection: { value: new THREE.Vector3(0, 1, 0) },
      eyePosition: { value: new THREE.Vector3() },
      paintMatrix: { value: new THREE.Matrix4() },
      surfaceKinds: { value: Array(MATERIALS).fill(0) },
      zoneLimits: { value: Array(surfaceIds.length * 4).fill(0) },
      bounceStart: { value: Array(surfaceIds.length).fill(1) },
      softness: { value: Array(surfaceIds.length * 5).fill(0) },
      outlined: { value: Array(surfaceIds.length * 5).fill(0) },
      outlineColor: { value: new THREE.Color('#ff3ea5') },
      // glow.js fills these in.
      glowColors: { value: Array.from({ length: MAX_GLOWS * 4 }, () => new THREE.Color()) },
      glowPosition: { value: Array.from({ length: MAX_GLOWS }, () => new THREE.Vector3()) },
      glowReach: { value: Array(MAX_GLOWS).fill(0) },
      glowSoftness: { value: 0 },
      glowLayers: { value: 0 },
      glowShadowOn: { value: false },
      glowShadow: { value: Array(MAX_GLOWS).fill(null) },
      greyView: { value: false },
      // recess.js fills these in.
      recessOn: { value: false },
      recessMarked: { value: false },
      recessDepth: { value: null },
      recessLens: { value: new THREE.Vector4(1, 1, 0.1, 100) },
      recessSize: { value: new THREE.Vector2(1, 1) },
      recessRadius: { value: 0 },
      recessLimit: { value: 1 },
      roomSize: { value: 3 },
      roomCentre: { value: new THREE.Vector3() },
      focusLabel: { value: -1 },
      focusBackground: { value: new THREE.Color() },
      ...createSkyUniforms(MATERIALS),
      ...createWearUniforms(),
    },
  })
}
