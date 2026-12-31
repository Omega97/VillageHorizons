// ====================== VOLUMETRIC LIGHT ======================
// Sunbeams and mist between the mountains, the trees and the clouds. The sun never moves and the board is almost flat, so:
// 1. The "light map", a picture of the board from above, says how high the things are, and how high their shadow reaches.
//    It is made again only when the tiles change. The materials use it too: see LIGHT_MAP in materials.js
// 2. Every frame, a small picture of the lit mist is made: a few steps along each line of sight, each one reads the light map
// 3. The small picture is blurred and drawn over the board
import * as THREE from 'three';
import { LIGHT_MAP, SUN_DIRECTION, TILE_STATE, WATER_LEVEL, uniforms } from 'board3d/materials';

const HEIGHT_MAP_SIZE = 1024; // Pixels
const LIGHT_MAP_SIZE = 512;
const HIGHEST = 3;            // No model is taller than this
const MIST_TOP = 4.5;         // Height where the mist ends (default = 4.5)
const MIST_DENSITY = 0.13;    // How thick the mist is. 0: no mist and no sunbeams (default = 0.13)

const FULL_SCREEN = /* glsl */`
  varying vec2 vUv;
  void main() {
    vUv = position.xy * 0.5 + 0.5;
    gl_Position = vec4(position.xy, 0.0, 1.0);
  }`;

function createPass(settings) {
  const material = new THREE.ShaderMaterial({ vertexShader: FULL_SCREEN, depthTest: false, depthWrite: false, ...settings });
  const mesh = new THREE.Mesh(new THREE.BufferGeometry(), material); // One triangle, larger than the screen
  mesh.geometry.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3));
  mesh.frustumCulled = false;
  return mesh;
}

export class Lighting {
  constructor() {
    const target = { type: THREE.HalfFloatType, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter };
    this.heightMap = new THREE.WebGLRenderTarget(HEIGHT_MAP_SIZE, HEIGHT_MAP_SIZE, target);
    this.lightMap = new THREE.WebGLRenderTarget(LIGHT_MAP_SIZE, LIGHT_MAP_SIZE, { ...target, depthBuffer: false });
    this.mist = new THREE.WebGLRenderTarget(4, 4, { ...target, depthBuffer: false });
    uniforms.uLightMap.value = this.lightMap.texture;
    this.camera = new THREE.Camera(); // The passes do not need a real one
    this.steps = 0;

    // Seen from above: the highest point wins
    this.heightMaterial = new THREE.ShaderMaterial({
      side: THREE.DoubleSide,
      uniforms,
      vertexShader: /* glsl */`
        uniform float uLightSize;
        varying float vHeight;
        void main() {
          vec4 p = vec4(position, 1.0);
          #ifdef USE_INSTANCING
            p = instanceMatrix * p;
          #endif
          p = modelMatrix * p;
          vHeight = p.y;
          gl_Position = vec4(p.xz / uLightSize, 0.9 - 0.4 * p.y, 1.0);
        }`,
      fragmentShader: 'varying float vHeight;\nvoid main() { gl_FragColor = vec4(vHeight, 0.0, 0.0, 1.0); }'
    });

    this.lightPass = createPass({
      uniforms: { ...uniforms, uHeightMap: { value: this.heightMap.texture }, uSun: { value: SUN_DIRECTION } },
      fragmentShader: /* glsl */`
        uniform sampler2D uHeightMap;
        uniform float uLightSize;
        uniform vec3 uSun;
        varying vec2 vUv;
        void main() {
          float height = max(texture2D(uHeightMap, vUv).r, ${WATER_LEVEL.toFixed(3)});
          // Go towards the sun: what is on the way hides it up to a certain height
          vec2 way = uSun.xz / uSun.y / (2.0 * uLightSize);
          float shadow = 0.0;
          for (int i = 1; i <= 40; i++) {
            float up = float(i) * ${(HIGHEST / 40).toFixed(4)};
            shadow = max(shadow, texture2D(uHeightMap, vUv + way * up).r - up);
          }
          // Average height of the surroundings
          float sum = 0.0, weights = 0.0;
          for (int x = -3; x <= 3; x++) for (int y = -3; y <= 3; y++) {
            vec2 d = vec2(x, y) * 0.17;
            float weight = exp(-dot(d, d) * 4.0);
            sum += weight * max(texture2D(uHeightMap, vUv + d / (2.0 * uLightSize)).r, ${WATER_LEVEL.toFixed(3)});
            weights += weight;
          }
          gl_FragColor = vec4(height, shadow, sum / weights, 1.0);
        }`
    });

    this.mistPass = createPass({
      uniforms: { ...uniforms, uSun: { value: SUN_DIRECTION }, uInverse: { value: new THREE.Matrix4() }, uEye: { value: new THREE.Vector3() }, uSteps: { value: 1 } },
      fragmentShader: /* glsl */`
        uniform mat4 uInverse;
        uniform vec3 uEye;
        uniform vec3 uSun;
        uniform float uSteps;
        varying vec2 vUv;
        ${TILE_STATE}
        ${LIGHT_MAP}
        void main() {
          vec4 far = uInverse * vec4(vUv * 2.0 - 1.0, 1.0, 1.0);
          vec3 ray = normalize(far.xyz / far.w - uEye);
          ray.y = min(ray.y, -0.05);
          float start = max((${MIST_TOP.toFixed(2)} - uEye.y) / ray.y, 0.0);
          float end = (${WATER_LEVEL.toFixed(3)} - uEye.y) / ray.y;
          float stride = (end - start) / uSteps;
          // Every pixel starts from a different point, so that the steps cannot be seen
          float t = start + stride * fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));

          float light = 0.0, shade = 0.0, clear = 1.0;
          for (int i = 0; i < 24; i++) {
            if (float(i) >= uSteps) break;
            vec3 p = uEye + ray * t;
            vec3 map = lightMapAt(p.xz);
            if (p.y < map.r) break; // Behind this there is something solid
            vec2 onGround = alongSun(p);
            float beams = smoothstep(0.5, 0.64, texture2D(uNoise, onGround * 0.03 + uTime * vec2(0.0011, 0.0006)).r);
            float sun = smoothstep(-0.06, 0.16, p.y - map.g) * (1.0 - 0.9 * cloudsAt(p)) * (0.1 + 2.3 * beams);
            float drift = texture2D(uNoise, p.xz * 0.012 + vec2(uTime * 0.0016, p.y * 0.02)).r;
            float density = ${MIST_DENSITY.toFixed(3)} * exp(-0.42 * p.y) * (0.45 + 1.1 * drift);
            float part = clear * (1.0 - exp(-density * stride));
            light += part * sun;
            shade += part;
            clear -= part;
            t += stride;
          }
          // More light when looking towards the sun
          float forward = 0.8 + 0.5 * pow(max(dot(normalize(ray.xz), normalize(uSun.xz)), 0.0), 2.0);
          vec3 color = vec3(1.0, 0.8, 0.52) * light * forward * 0.95 + vec3(0.3, 0.42, 0.6) * shade * 0.1;
          vec3 ground = uEye + ray * end;
          vec2 tile = tileAt(ground.xz);
          float brightness = isOnMap(tile) ? texture2D(uStates, (tile + 32.5) / 64.0).r : texture2D(uStates, (vec2(uRadius, 0.0) + 32.5) / 64.0).r;
          gl_FragColor = vec4(color * brightness, 1.0);
        }`
    });

    // Drawn over the board, in the same scene
    this.overlay = createPass({
      transparent: true,
      blending: THREE.CustomBlending,
      blendSrc: THREE.OneMinusDstColorFactor, // It adds light, but what is already bright never becomes plain white
      blendDst: THREE.OneFactor,
      blendSrcAlpha: THREE.ZeroFactor,
      blendDstAlpha: THREE.OneFactor,
      toneMapped: false,
      uniforms: { uMist: { value: this.mist.texture }, uPixel: { value: new THREE.Vector2() } },
      fragmentShader: /* glsl */`
        uniform sampler2D uMist;
        uniform vec2 uPixel;
        varying vec2 vUv;
        void main() {
          vec4 mist = texture2D(uMist, vUv) * 0.28;
          for (int i = 0; i < 4; i++) {
            float a = float(i) * 1.5708;
            mist += texture2D(uMist, vUv + vec2(cos(a), sin(a)) * uPixel * 1.4) * 0.105;
            mist += texture2D(uMist, vUv + vec2(cos(a + 0.785), sin(a + 0.785)) * uPixel * 2.4) * 0.075;
          }
          gl_FragColor = mist;
        }`
    });
    this.overlay.renderOrder = 100;
  }

  /** The tiles have changed */
  updateMap(renderer, scene, hidden) {
    hidden.forEach(mesh => { mesh.visible = false; });
    scene.overrideMaterial = this.heightMaterial;
    renderer.setRenderTarget(this.heightMap);
    renderer.render(scene, this.camera);
    scene.overrideMaterial = null;
    hidden.forEach(mesh => { mesh.visible = true; });
    renderer.setRenderTarget(this.lightMap);
    renderer.render(this.lightPass, this.camera);
    renderer.setRenderTarget(null);
  }

  /** width and height of the board, in pixels. scale: how much smaller the mist is. steps: 0 for no mist */
  setSize(width, height, { scale, steps }) {
    this.steps = steps;
    this.overlay.visible = steps > 0;
    if (steps === 0) return;
    this.mist.setSize(Math.ceil(width / scale), Math.ceil(height / scale));
    this.overlay.material.uniforms.uPixel.value.set(1 / this.mist.width, 1 / this.mist.height);
    this.mistPass.material.uniforms.uSteps.value = steps;
  }

  render(renderer, camera) {
    if (this.steps === 0) return;
    const { uInverse, uEye } = this.mistPass.material.uniforms;
    uInverse.value.multiplyMatrices(camera.matrixWorld, camera.projectionMatrixInverse);
    uEye.value.copy(camera.position);
    renderer.setRenderTarget(this.mist);
    renderer.render(this.mistPass, this.camera);
    renderer.setRenderTarget(null);
  }
}
