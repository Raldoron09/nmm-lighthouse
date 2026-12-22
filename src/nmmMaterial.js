import * as THREE from 'three'

// Runs once for every corner point of a shape: works out where it is on screen.
const vertexShader = /* glsl */ `
  varying vec3 vNormal;    // which way the surface faces
  varying vec3 vPosition;  // where the point is in the scene
  varying vec3 vFromCentre; // where the point is, measured from the shape's centre

  void main() {
    vec4 worldPosition = modelMatrix * vec4(position, 1.0);
    vNormal = mat3(modelMatrix) * normal;
    vPosition = worldPosition.xyz;
    vFromCentre = worldPosition.xyz - modelMatrix[3].xyz;
    gl_Position = projectionMatrix * viewMatrix * worldPosition;
  }
`

// Runs once for every pixel: picks one of the five colours.
const fragmentShader = /* glsl */ `
  uniform vec3 zoneColors[5];
  uniform vec3 lightDirection;
  uniform float zoneLimits[4]; // where each zone ends, brightest zone first
  uniform float bounceStart;   // where the weak light from the opposite side begins
  uniform float roomSize;      // size of the pretend room that the metal reflects

  varying vec3 vNormal;
  varying vec3 vPosition;
  varying vec3 vFromCentre;

  // 0 before the limit, 1 after it. Only about one pixel is blended, to avoid jagged edges.
  float past(float limit, float value, float pixel) {
    return smoothstep(limit - pixel, limit + pixel, value);
  }

  void main() {
    // 1. Bounce your line of sight off the surface, like a mirror.
    vec3 lookDirection = normalize(vPosition - cameraPosition);
    vec3 bounced = reflect(lookDirection, normalize(vNormal));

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
    vec3 color = zoneColors[4];
    color = mix(color, zoneColors[3], past(zoneLimits[0], distanceFromLight, pixel));
    color = mix(color, zoneColors[2], past(zoneLimits[1], distanceFromLight, pixel));
    color = mix(color, zoneColors[1], past(zoneLimits[2], distanceFromLight, pixel));
    color = mix(color, zoneColors[0], past(zoneLimits[3], distanceFromLight, pixel));
    color = mix(color, zoneColors[1], past(bounceStart, distanceFromLight, pixel));

    gl_FragColor = vec4(color, 1.0);
    #include <colorspace_fragment>
  }
`

export function createNmmMaterial() {
  return new THREE.ShaderMaterial({
    vertexShader,
    // PI is not built in to this kind of shader, so define it here.
    defines: { PI: Math.PI },
    fragmentShader,
    // Uniforms are values we can change while the app runs.
    // zoneControls.js fills in the colours and sizes.
    uniforms: {
      zoneColors: { value: Array.from({ length: 5 }, () => new THREE.Color()) },
      lightDirection: { value: new THREE.Vector3(0, 1, 0) },
      zoneLimits: { value: [0, 0, 0, 0] },
      bounceStart: { value: 1 },
      roomSize: { value: 3 },
    },
  })
}
