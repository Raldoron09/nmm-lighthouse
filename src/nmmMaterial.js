import * as THREE from 'three'
import { palettes } from './palettes.js'

// Room for the main palette plus every palette in the list, five colours each.
export const metalDefines = { ZONE_COLOR_COUNT: 5 * (palettes.length + 1) }

// Runs once for every corner point of a shape: works out where it is on screen.
const vertexShader = /* glsl */ `
  // Where the shape is for painting. Normally that is where you see it, but while
  // the light is locked it stays where the shape was when you locked it.
  uniform mat4 paintMatrix;

  varying vec3 vNormal;    // which way the surface faces
  varying vec3 vPosition;  // where the point is in the scene
  varying vec3 vFromCentre; // where the point is, measured from the shape's centre
  attribute float metal; // which metal this triangle has, 0 = the main palette
  varying float vMetal;
  varying vec3 vGlowNormal;   // the same, but always where you see the shape now
  varying vec3 vGlowPosition;

  void main() {
    vMetal = metal;
    vGlowNormal = mat3(modelMatrix) * normal;
    vGlowPosition = (modelMatrix * vec4(position, 1.0)).xyz;
    vec4 paintPosition = paintMatrix * vec4(position, 1.0);
    vNormal = mat3(paintMatrix) * normal;
    vPosition = paintPosition.xyz;
    vFromCentre = paintPosition.xyz - paintMatrix[3].xyz;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`

// Glow (OSL). The edge highlights use this too.
export const glowShader = /* glsl */ `
  uniform vec3 glowColors[4];  // faint, middle, bright, hot centre
  uniform vec3 glowPosition;
  uniform float glowReach;
  uniform float glowSoftness;
  uniform int glowLayers;      // how many glow zones to show, 0 = no glow
  uniform bool glowShadowOn;
  uniform samplerCube glowShadow; // distance from the glow to the nearest surface, all around it
  varying vec3 vGlowNormal;
  varying vec3 vGlowPosition;

  // 0 before the limit, 1 after it. A crisp edge still blends about one pixel,
  // to avoid jagged lines.
  float past(float limit, float value, float blend) {
    return smoothstep(limit - blend, limit + blend, value);
  }

  // 1 = the glow can reach this point, 0 = something is in the way.
  float glowVisible(vec3 normal) {
    if (!glowShadowOn) return 1.0;
    // Start slightly above the surface, so it does not shade itself.
    vec3 ray = vGlowPosition + normal * 0.015 - glowPosition;
    float distanceHere = length(ray);
    vec3 sideways = normalize(cross(ray, abs(ray.y) < 0.9 * distanceHere ? vec3(0, 1, 0) : vec3(1, 0, 0)));
    vec3 upwards = cross(sideways, ray / distanceHere);
    float clear = 0.0;
    // Look in 9 nearly identical directions, for a smoother shadow edge.
    for (int x = -1; x <= 1; x++) {
      for (int y = -1; y <= 1; y++) {
        vec3 nudge = (sideways * float(x) + upwards * float(y)) * distanceHere * 0.0015;
        float nearest = textureCube(glowShadow, ray + nudge).r;
        clear += nearest == 0.0 || distanceHere < nearest + 0.012 ? 1.0 : 0.0;
      }
    }
    return clear / 9.0;
  }

  // The glow is strongest on surfaces that are close to the source and face it.
  vec3 addGlow(vec3 metal) {
    if (glowLayers == 0) return metal;
    vec3 normal = normalize(vGlowNormal);
    vec3 toGlow = glowPosition - vGlowPosition;
    float closeness = max(1.0 - length(toGlow) / glowReach, 0.0);
    float towards = max((dot(normal, normalize(toGlow)) + 0.35) / 1.35, 0.0);
    float glow = closeness * towards;
    float blend = max(fwidth(glow) * 0.7, max(glowSoftness, 0.0001));
    // The outer zones are see-through, like a glaze, so the metal still shows underneath.
    vec3 color = mix(metal, glowColors[0], 0.55 * past(0.12, glow, blend));
    if (glowLayers > 1) color = mix(color, glowColors[1], 0.8 * past(0.3, glow, blend));
    if (glowLayers > 2) color = mix(color, glowColors[2], past(0.5, glow, blend));
    if (glowLayers > 3) color = mix(color, glowColors[3], past(0.7, glow, blend));
    return mix(metal, color, glowVisible(normal));
  }
`

// Runs once for every pixel: picks one of the five colours.
const fragmentShader = /* glsl */ `
  uniform vec3 zoneColors[ZONE_COLOR_COUNT]; // five colours for each metal
  varying float vMetal;
  uniform vec3 lightDirection;
  uniform vec3 eyePosition; // where you look from, or looked from when you locked the light
  uniform float zoneLimits[4]; // where each zone ends, brightest zone first
  uniform float bounceStart;   // where the weak light from the opposite side begins
  uniform float softness[5];   // how far each edge is blended, 0 = a crisp edge
  uniform float outlined[5];   // 1 = draw a line along this edge
  uniform vec3 outlineColor;
  varying vec3 vNormal;
  varying vec3 vPosition;
  varying vec3 vFromCentre;
  uniform float roomSize;      // size of the pretend room that the metal reflects
  ${glowShader}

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

    // 4. Turn that distance into a flat colour.
    float pixel = max(fwidth(distanceFromLight) * 0.7, 0.0001);
    int first = int(vMetal + 0.5) * 5; // where this metal's colours start in the list
    vec3 color = zoneColors[first + 4];
    color = mix(color, zoneColors[first + 3], past(zoneLimits[0], distanceFromLight, max(pixel, softness[0])));
    color = mix(color, zoneColors[first + 2], past(zoneLimits[1], distanceFromLight, max(pixel, softness[1])));
    color = mix(color, zoneColors[first + 1], past(zoneLimits[2], distanceFromLight, max(pixel, softness[2])));
    color = mix(color, zoneColors[first + 0], past(zoneLimits[3], distanceFromLight, max(pixel, softness[3])));
    color = mix(color, zoneColors[first + 1], past(bounceStart, distanceFromLight, max(pixel, softness[4])));

    // 5. In the painting guide, draw a thin line along the edge you are painting.
    for (int i = 0; i < 5; i++) {
      float edge = i < 4 ? zoneLimits[min(i, 3)] : bounceStart;
      float pixelsAway = abs(distanceFromLight - edge) / pixel;
      color = mix(color, outlineColor, outlined[i] * (1.0 - smoothstep(1.5, 2.5, pixelsAway)));
    }

    // 6. Add the coloured glow (OSL), if there is one.
    color = addGlow(color);

    gl_FragColor = vec4(color, 1.0);
    #include <colorspace_fragment>
  }
`

export function createNmmMaterial() {
  return new THREE.ShaderMaterial({
    vertexShader,
    // PI is not built in to this kind of shader, so define it here.
    defines: { PI: Math.PI, ...metalDefines },
    fragmentShader,
    // Uniforms are values we can change while the app runs.
    // zoneControls.js fills in the colours and sizes.
    uniforms: {
      zoneColors: { value: Array.from({ length: metalDefines.ZONE_COLOR_COUNT }, () => new THREE.Color()) },
      lightDirection: { value: new THREE.Vector3(0, 1, 0) },
      eyePosition: { value: new THREE.Vector3() },
      paintMatrix: { value: new THREE.Matrix4() },
      zoneLimits: { value: [0, 0, 0, 0] },
      bounceStart: { value: 1 },
      softness: { value: [0, 0, 0, 0, 0] },
      outlined: { value: [0, 0, 0, 0, 0] },
      outlineColor: { value: new THREE.Color('#ff3ea5') },
      // glow.js fills these in.
      glowColors: { value: Array.from({ length: 4 }, () => new THREE.Color()) },
      glowPosition: { value: new THREE.Vector3() },
      glowReach: { value: 1 },
      glowSoftness: { value: 0 },
      glowLayers: { value: 0 },
      glowShadowOn: { value: false },
      glowShadow: { value: null },
      roomSize: { value: 3 },
    },
  })
}
