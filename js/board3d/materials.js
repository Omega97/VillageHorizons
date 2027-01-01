// ====================== MATERIALS ======================
// The materials of the board. All of them read the "tile states": a small texture with one pixel per tile, which says
// how bright the tile is and if it is highlighted. So everything on a tile (ground, trees, water) changes together.
import * as THREE from 'three';

export const SUN_DIRECTION = new THREE.Vector3(-0.8, 0.85, -0.3).normalize();
const GLINT_DIRECTION = new THREE.Vector3(-0.5, 0.65, -0.62).normalize(); // A bit off the sun, so that the waves sparkle towards the player
export const WATER_LEVEL = 0.17;
export const STATE_SIZE = 64; // Pixels of the side of the texture: it must be larger than the map

/** One pixel per tile: brightness, red (disaster, wrong tile), gold ring (valid tile), white ring (mouse, keyboard) */
export const tileStates = new THREE.DataTexture(new Uint8Array(STATE_SIZE * STATE_SIZE * 4), STATE_SIZE, STATE_SIZE);

/** Soft noise that repeats, made once: reading it is much faster than computing it for every pixel */
function createNoiseTexture() {
  const SIZE = 256;
  const data = new Uint8Array(SIZE * SIZE);
  const smooth = t => t * t * (3 - 2 * t);
  const layers = [[16, 0.55], [32, 0.3], [64, 0.15]].map(([cells, weight]) => ({ cells, weight, values: Float32Array.from({ length: cells * cells }, Math.random) }));
  const sums = new Float64Array(SIZE * SIZE);
  for (const { cells, weight, values } of layers) {
    for (let y = 0; y < SIZE; y++) {
      const j = Math.floor(y * cells / SIZE);
      const t = smooth(y * cells / SIZE - j);
      const row = j * cells, nextRow = (j + 1) % cells * cells;
      for (let x = 0; x < SIZE; x++) {
        const i = Math.floor(x * cells / SIZE), next = (i + 1) % cells;
        const s = smooth(x * cells / SIZE - i);
        sums[y * SIZE + x] += weight * ((values[row + i] * (1 - s) + values[row + next] * s) * (1 - t) + (values[nextRow + i] * (1 - s) + values[nextRow + next] * s) * t);
      }
    }
  }
  for (let i = 0; i < data.length; i++) data[i] = Math.round(sums[i] * 255);
  const texture = new THREE.DataTexture(data, SIZE, SIZE, THREE.RedFormat);
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.minFilter = texture.magFilter = THREE.LinearFilter;
  texture.needsUpdate = true;
  return texture;
}

// Shared by all the materials
export const uniforms = {
  uTime: { value: 0 },
  uStates: { value: tileStates },
  uRadius: { value: 0 }, // Radius of the map, in tiles
  uNoise: { value: createNoiseTexture() },
  uLightMap: { value: null }, // See lighting.js
  uLightSize: { value: 1 }    // Half of the side of the light map, on the board
};

const NOISE = /* glsl */`
  float hash(vec2 p) {
    p = fract(p * vec2(123.34, 456.21));
    p += dot(p, p + 45.32);
    return fract(p.x * p.y);
  }
  float noise(vec2 p) {
    vec2 i = floor(p), f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y);
  }
  float fbm(vec2 p) {
    return noise(p) * 0.55 + noise(p * 2.1 + 7.3) * 0.3 + noise(p * 4.3 + 1.7) * 0.15;
  }`;

/** Where the sun arrives. The light map is made in lighting.js: height of the things, height of their shadow, average height around */
export const LIGHT_MAP = /* glsl */`
  uniform sampler2D uNoise;
  uniform sampler2D uLightMap;
  uniform float uLightSize;

  vec3 lightMapAt(vec2 p) { return texture2D(uLightMap, p / (2.0 * uLightSize) + 0.5).rgb; }
  /** Where the ray of sun that goes through a point touches the ground */
  vec2 alongSun(vec3 p) { return p.xz - vec2(${(SUN_DIRECTION.x / SUN_DIRECTION.y).toFixed(4)}, ${(SUN_DIRECTION.z / SUN_DIRECTION.y).toFixed(4)}) * p.y; }
  /** Shadow of the clouds that pass by: 0 to 1 */
  float cloudsAt(vec3 p) { return smoothstep(0.5, 0.7, texture2D(uNoise, (alongSun(p) * 0.075 + vec2(uTime * 0.02, uTime * 0.008)) / 16.0).r); }
  /** Little light arrives where everything around is higher */
  float occlusionAt(vec3 p, vec3 map) { return 1.0 - 0.5 * smoothstep(0.02, 0.6, map.b - p.y); }`;

export const TILE_STATE = /* glsl */`
  uniform sampler2D uStates;
  uniform float uTime;
  uniform float uRadius;

  /** Coordinates (q, r) of the tile at a point of the ground */
  vec2 tileAt(vec2 p) {
    float q = p.x / 1.5;
    float r = p.y / 1.7320508 - q * 0.5;
    vec3 c = vec3(q, r, -q - r);
    vec3 k = floor(c + 0.5);
    vec3 d = abs(k - c);
    if (d.x > d.y && d.x > d.z) k.x = -k.y - k.z;
    else if (d.y > d.z) k.y = -k.x - k.z;
    return k.xy;
  }
  /** 0 in the center of the tile, 1 on its sides */
  float edgeDistance(vec2 p, vec2 tile) {
    vec2 l = p - vec2(1.5 * tile.x, 0.8660254 * tile.x + 1.7320508 * tile.y);
    return max(max(abs(dot(l, vec2(0.8660254, 0.5))), abs(l.y)), abs(dot(l, vec2(-0.8660254, 0.5)))) / 0.8660254;
  }
  bool isOnMap(vec2 tile) {
    return max(max(abs(tile.x), abs(tile.y)), abs(tile.x + tile.y)) <= uRadius + 0.5;
  }
  /** Brightness and highlights */
  vec3 applyTileState(vec3 color, vec3 p) {
    vec2 tile = tileAt(p.xz);
    if (!isOnMap(tile)) tile = vec2(uRadius, 0.0); // The sea around the map is as bright as its edge
    vec4 state = texture2D(uStates, (tile + 32.5) / 64.0);
    color *= state.r;
    color = mix(color, vec3(1.0, 0.07, 0.02), state.g * (0.5 + 0.2 * sin(uTime * 14.0)));
    float ring = p.y < 0.7 ? smoothstep(0.8, 0.9, edgeDistance(p.xz, tile)) : 0.0;
    float glow = p.y < 0.7 ? 0.16 : 0.0;
    color += vec3(1.0, 0.62, 0.12) * state.b * (ring * (0.75 + 0.25 * sin(uTime * 4.0)) + glow);
    color += vec3(0.95, 0.97, 1.0) * state.a * (ring * 0.9 + glow * 0.5);
    return color;
  }`;

/** Add the tile states to a material of three.js. surface: GLSL that changes diffuseColor. light: GLSL that adds light. wind: how much it moves */
function extend(material, { name, surface = '', light = '', vertex = '', attributes = '', varyings = '', wind = 0 }) {
  material.customProgramCacheKey = () => name;
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>\nvarying vec3 vWorld;\nuniform float uTime;\n${attributes}\n${varyings}`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>\n${vertex}
        #if ${wind > 0 ? 1 : 0}
          vec2 root = instanceMatrix[3].xz;
          float gust = sin(uTime * 1.3 + root.x * 0.5 + root.y * 0.35) + 0.5 * sin(uTime * 2.9 + root.x * 1.7 - root.y);
          transformed.xz += vec2(0.8, 0.3) * gust * ${wind.toFixed(3)} * position.y * position.y;
        #endif`)
      .replace('#include <project_vertex>', `#include <project_vertex>
        vec4 worldPoint = vec4(transformed, 1.0);
        #ifdef USE_INSTANCING
          worldPoint = instanceMatrix * worldPoint;
        #endif
        vWorld = (modelMatrix * worldPoint).xyz;`);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>\nvarying vec3 vWorld;\n${varyings}\n${NOISE}\n${TILE_STATE}\n${LIGHT_MAP}`)
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>\n${surface}`)
      .replace('#include <opaque_fragment>', `#include <opaque_fragment>
        vec3 lightMap = lightMapAt(vWorld.xz);
        ${light}
        gl_FragColor.rgb *= occlusionAt(vWorld, lightMap) * (1.0 - 0.38 * cloudsAt(vWorld));
        gl_FragColor.rgb = applyTileState(gl_FragColor.rgb, vWorld);`);
  };
  return material;
}

/** Ground of a tile: the surface has the color of the tile, the sides show the layers of the soil */
function createGround(name, surface, roughness) {
  return extend(new THREE.MeshStandardMaterial({ roughness, metalness: 0, flatShading: true }), {
    name,
    attributes: 'attribute float top;',
    varyings: 'varying float vTop;',
    vertex: 'vTop = top;',
    surface: `
      float grain = fbm(vWorld.xz * 9.0);
      float patches = fbm(vWorld.xz * 1.3 + 3.0);
      ${surface}
      float layer = fbm(vec2(vWorld.x + vWorld.z, vWorld.y * 14.0) * 1.6);
      diffuseColor.rgb = mix(mix(vec3(0.17, 0.085, 0.04), vec3(0.34, 0.2, 0.1), layer), diffuseColor.rgb, vTop);`
  });
}

export function createMaterials() {
  const painted = { vertexColors: true, flatShading: true };
  const materials = {
    ground: createGround('ground', `
      diffuseColor.rgb *= 0.72 + 0.32 * grain + 0.24 * patches;
      diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(1.35, 1.15, 0.6), smoothstep(0.5, 0.75, patches) * 0.6);`, 0.9),
    sand: createGround('sand', `
      float ripples = sin((vWorld.x * 0.8 + vWorld.z) * 26.0 + patches * 9.0);
      diffuseColor.rgb *= 0.86 + 0.2 * grain + 0.035 * ripples;
      roughnessFactor = mix(0.45, 0.9, grain);`, 0.7), // Wet here and there
    matte: extend(new THREE.MeshStandardMaterial({ ...painted, roughness: 0.78 }), { name: 'matte', surface: 'diffuseColor.rgb *= 0.88 + 0.24 * fbm((vWorld.xz + vWorld.y) * 14.0);' }),
    leaves: extend(new THREE.MeshStandardMaterial({ ...painted, roughness: 0.72 }), {
      name: 'leaves',
      wind: 0.045,
      // The sun goes through the leaves, and shines on their edges
      light: `
        #if NUM_DIR_LIGHTS > 0
          float through = clamp(0.55 - 0.6 * dot(normal, directionalLights[0].direction), 0.0, 1.0);
          float edge = pow(1.0 - clamp(dot(normal, normalize(vViewPosition)), 0.0, 1.0), 3.0);
          float sunny = smoothstep(-0.25, 0.2, vWorld.y - lightMap.g);
          gl_FragColor.rgb += diffuseColor.rgb * vec3(1.0, 0.95, 0.35) * sunny * (0.55 * through + 0.8 * edge);
        #endif`
    }),
    // Polished gold: it reflects the sky
    metal: extend(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.16, metalness: 1, emissive: '#5a3300', emissiveIntensity: 0.5 }), { name: 'metal' }),
    glass: extend(new THREE.MeshPhysicalMaterial({ ...painted, roughness: 0.04, clearcoat: 1, emissive: '#ff9d2e', emissiveIntensity: 0.55 }), { name: 'glass' })
  };
  return materials;
}

/** Half transparent version of a material, for the preview of a building */
export function createGhost(material) {
  const ghost = material.clone();
  ghost.transparent = true;
  ghost.opacity = 0.62;
  ghost.customProgramCacheKey = material.customProgramCacheKey;
  ghost.onBeforeCompile = material.onBeforeCompile;
  return ghost;
}

// ===== Sky =====
// It is never seen directly: it lights the board, and the water and the gold reflect it
export function createSky() {
  return new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    uniforms: { uSun: { value: SUN_DIRECTION } },
    vertexShader: /* glsl */`
      varying vec3 vDirection;
      void main() {
        vDirection = position;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }`,
    fragmentShader: /* glsl */`
      varying vec3 vDirection;
      uniform vec3 uSun;
      ${NOISE}
      void main() {
        vec3 d = normalize(vDirection);
        float h = max(d.y, 0.0);
        vec3 color = mix(vec3(0.95, 0.86, 0.74), vec3(0.42, 0.68, 0.98), smoothstep(0.0, 0.3, h));
        color = mix(color, vec3(0.1, 0.3, 0.74), smoothstep(0.25, 1.0, h));
        float glow = max(dot(d, uSun), 0.0);
        color += vec3(1.0, 0.75, 0.45) * (pow(glow, 8.0) * 0.45 + pow(glow, 90.0) * 2.0);
        vec2 p = d.xz / (h + 0.22) * 2.6;
        float cloud = smoothstep(0.58, 0.8, fbm(p) + 0.12 * noise(p * 9.0)) * smoothstep(0.02, 0.2, h);
        color = mix(color, vec3(1.25, 1.2, 1.15) * (0.75 + 0.45 * fbm(p * 1.7 + 0.4)), cloud * 0.7);
        color = mix(color, vec3(0.12, 0.2, 0.22), smoothstep(0.0, -0.12, d.y)); // Below the horizon: the sea
        gl_FragColor = vec4(color, 1.0);
      }`
  });
}

// ===== Water =====
// Attributes: depth (0 = shallow, 1 = deep) and shore (1 = next to land)
export function createWater(reflection, reflectionMatrix) {
  return new THREE.ShaderMaterial({
    uniforms: {
      ...uniforms,
      uReflection: { value: reflection },
      uReflectionMatrix: { value: reflectionMatrix },
      uSun: { value: GLINT_DIRECTION }
    },
    vertexShader: /* glsl */`
      attribute float depth;
      attribute float shore;
      uniform mat4 uReflectionMatrix;
      varying vec3 vWorld;
      varying vec4 vMirror;
      varying float vDepth;
      varying float vShore;
      void main() {
        vDepth = depth;
        vShore = shore;
        vec4 world = modelMatrix * vec4(position, 1.0);
        vWorld = world.xyz;
        vMirror = uReflectionMatrix * world;
        gl_Position = projectionMatrix * viewMatrix * world;
      }`,
    fragmentShader: /* glsl */`
      uniform sampler2D uReflection;
      uniform vec3 uSun;
      varying vec3 vWorld;
      varying vec4 vMirror;
      varying float vDepth;
      varying float vShore;
      ${NOISE}
      ${TILE_STATE}
      ${LIGHT_MAP}

      /** Slope of the waves */
      vec2 waves(vec2 p, float t) {
        vec2 slope = vec2(0.0);
        slope += vec2(0.8, 0.6) * cos(dot(p, vec2(0.8, 0.6)) * 2.1 + t * 1.1) * 0.05;
        slope += vec2(-0.5, 0.86) * cos(dot(p, vec2(-0.5, 0.86)) * 3.7 + t * 1.5) * 0.04;
        slope += vec2(0.95, -0.3) * cos(dot(p, vec2(0.95, -0.3)) * 6.3 - t * 1.9) * 0.03;
        vec2 a = p * 3.2 + vec2(t * 0.35, t * 0.2), b = p * 7.1 - vec2(t * 0.3, t * 0.42);
        const float e = 0.12;
        slope += vec2(noise(a + vec2(e, 0)) - noise(a - vec2(e, 0)), noise(a + vec2(0, e)) - noise(a - vec2(0, e))) * 0.32;
        slope += vec2(noise(b + vec2(e, 0)) - noise(b - vec2(e, 0)), noise(b + vec2(0, e)) - noise(b - vec2(0, e))) * 0.22;
        return slope;
      }

      void main() {
        vec2 p = vWorld.xz;
        vec2 slope = waves(p, uTime);
        vec3 lightMap = lightMapAt(p + slope * 0.6);
        float sunny = smoothstep(-0.2, 0.05, vWorld.y - lightMap.g) * (1.0 - cloudsAt(vWorld)); // Shadows of the land and of the clouds
        vec3 normal = normalize(vec3(-slope.x, 1.0, -slope.y));
        vec3 view = normalize(cameraPosition - vWorld);

        float depth = clamp(vDepth + (fbm(p * 0.8) - 0.5) * 0.35, 0.0, 1.0);
        vec3 color = mix(vec3(0.05, 0.5, 0.5), vec3(0.012, 0.2, 0.36), smoothstep(0.0, 0.5, depth));
        color = mix(color, vec3(0.006, 0.06, 0.17), smoothstep(0.45, 1.0, depth));
        // Light on the sandy bottom, near the shore
        float light = pow(1.0 - abs(noise(p * 3.0 + slope * 6.0 + uTime * 0.25) * 2.0 - 1.0), 5.0);
        color += vec3(0.25, 0.4, 0.32) * light * (1.0 - smoothstep(0.05, 0.6, depth)) * 0.45 * sunny;
        color += vec3(0.0, 0.05, 0.06) * (slope.x + slope.y) * 4.0;

        vec2 mirror = vMirror.xy / vMirror.w + normal.xz * vec2(0.05, 0.08);
        vec3 reflection = texture2D(uReflection, clamp(mirror, 0.002, 0.998)).rgb;
        float fresnel = 0.36 + 0.64 * pow(1.0 - max(dot(normal, view), 0.0), 3.0);
        color *= 0.55 + 0.45 * sunny;
        color = mix(color, reflection * (0.6 + 0.12 * sunny), clamp(fresnel, 0.0, 1.0));

        // Sparkles of the sun: tiny waves that catch the light only for a moment
        float sparkle = smoothstep(0.62, 0.95, noise(p * 13.0 + uTime * 0.9) * noise(p * 17.0 - uTime * 1.1) * 1.9);
        float glint = pow(max(dot(reflect(-uSun, normal), view), 0.0), 130.0);
        color += vec3(1.0, 0.88, 0.68) * glint * (0.12 + sparkle * 3.0) * sunny;

        // Foam: a line on the shore, and waves that arrive
        float rough = fbm(p * 5.0 + slope * 3.0);
        float wave = sin(vShore * 9.0 - uTime * 1.4 + rough * 3.0) * 0.5 + 0.5;
        float foam = smoothstep(0.86, 0.99, vShore + (rough - 0.5) * 0.22);
        foam = max(foam, smoothstep(0.45, 0.95, vShore) * smoothstep(0.82, 1.0, wave) * rough * 1.1);
        color = mix(color, vec3(0.93, 0.98, 1.0), clamp(foam, 0.0, 1.0) * (0.6 + 0.25 * sunny));

        vec2 tile = tileAt(p);
        if (isOnMap(tile)) color = mix(color, vec3(0.75, 0.9, 1.0), smoothstep(0.965, 0.995, edgeDistance(p, tile)) * 0.09);
        gl_FragColor = vec4(applyTileState(color, vWorld), 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`
  });
}

// ===== Smoke =====
// One point for each puff. Attribute puff: moment of its life when it starts (0 to 1)
export function createSmoke() {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    uniforms: { ...uniforms, uScale: { value: 1 } },
    vertexShader: /* glsl */`
      attribute float puff;
      uniform float uTime;
      uniform float uScale;
      varying float vAge;
      void main() {
        vAge = fract(puff + uTime * 0.16);
        vec3 p = position + vec3(0.3 * vAge * vAge + 0.03 * sin(uTime + puff * 20.0), vAge * 0.75, 0.1 * vAge);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
        gl_PointSize = uScale * (0.1 + 0.3 * vAge) / gl_Position.w;
      }`,
    fragmentShader: /* glsl */`
      varying float vAge;
      void main() {
        float d = length(gl_PointCoord - 0.5) * 2.0;
        float alpha = smoothstep(1.0, 0.1, d) * smoothstep(0.0, 0.12, vAge) * (1.0 - vAge) * 0.42;
        gl_FragColor = vec4(vec3(0.86, 0.86, 0.9), alpha);
        #include <colorspace_fragment>
      }`
  });
}
