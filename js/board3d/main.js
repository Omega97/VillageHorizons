// ====================== 3D BOARD ======================
// Draws the board with three.js. The board made of HTML (board.js) is still there, but it is invisible: it receives the
// clicks, and its classes say how every tile looks. This file watches it and draws the same thing in 3D, with a camera that
// matches it exactly (see getBoardTilt). If the browser cannot do 3D, the board made of HTML is simply shown.
import * as THREE from 'three';
import { LAND_HEIGHT, WATER_HEIGHT, EFFECTS_LAYER, World } from 'board3d/scene';
import { Lighting } from 'board3d/lighting';
import { SUN_DIRECTION, STATE_SIZE, createSky, tileStates, uniforms } from 'board3d/materials';

const SKY_LAYER = 1; // Only the water sees the sky

// When the device is too slow, use the next one. trees: whether the water reflects the land too, and not only the sky.
// mist: see Lighting.setSize
const QUALITIES = [
  { pixels: 2, trees: true, mist: { scale: 4, steps: 16 } },
  { pixels: 1.25, trees: true, mist: { scale: 4, steps: 12 } },
  { pixels: 1, trees: false, mist: { scale: 5, steps: 8 } },
  { pixels: 0.7, trees: false, mist: { scale: 1, steps: 0 } }
];
const SLOW_FRAME = 34;    // ms (default = 34, about 30 frames per second)
const TOO_SLOW_FRAME = 80; // ms. If even the lowest quality is slower than this, go back to 2D (default = 80)
const CALM_FRAME = 30;    // ms between two frames when only the water moves, to save battery (default = 30)
const MIRROR_STRETCH = 1.7; // Small waves make the reflections longer (default = 1.7)
const ACTIVE_TIME = 1500; // ms of smooth motion after the last input (default = 1500)

class Board3D {
  constructor() {
    const canvas = document.createElement('canvas');
    canvas.id = 'board-3d';
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.05;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.autoUpdate = false; // The sun does not move: only when the tiles change

    this.viewport = document.getElementById('board-viewport');
    this.viewport.prepend(canvas);
    canvas.addEventListener('webglcontextlost', () => { this.isLost = true; });

    // Directions on the ground of the right and of the bottom of the screen, the same as in the board made of HTML
    const { m11, m12, m21, m22 } = getPerspectiveMatrix(CAMERA_AX, CAMERA_AY, CAMERA_AZ, 1);
    this.towardsPlayer = new THREE.Vector3(m21, 0, m22).normalize();
    this.camera = new THREE.PerspectiveCamera();
    this.camera.layers.enable(EFFECTS_LAYER);
    this.mirrorCamera = new THREE.PerspectiveCamera();
    this.mirrorCamera.layers.enable(SKY_LAYER);

    this.scene = new THREE.Scene();
    this.reflection = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: 4 });
    this.reflectionMatrix = new THREE.Matrix4();
    this.world = new World(Math.atan2(m21, m22), this.reflection.texture, this.reflectionMatrix);
    this.scene.add(this.world.group);
    this.addLights();
    this.lighting = new Lighting();
    this.lighting.overlay.layers.set(EFFECTS_LAYER);
    this.scene.add(this.lighting.overlay);

    this.looks = new Map();
    this.wantedStates = new Float32Array(STATE_SIZE * STATE_SIZE * 4);
    this.states = new Float32Array(this.wantedStates.length);
    this.motions = new Map(); // "q,r" -> { start, duration, shape }: see moveTile
    this.quality = 0;
    this.view = '';
    this.lastInput = this.lastFrame = this.lastTick = 0;
    this.frameTimes = [];
    this.isChanged = true;
    this.isReady = false; // See prepare

    // Everything that changes in the board made of HTML
    new MutationObserver(() => { this.isChanged = true; })
      .observe(document.getElementById('board'), { attributes: true, attributeFilter: ['class'], childList: true, subtree: true });
    for (const type of ['pointermove', 'pointerdown', 'wheel', 'keydown']) {
      window.addEventListener(type, () => { this.lastInput = performance.now(); }, { passive: true, capture: true });
    }
    requestAnimationFrame(time => this.tick(time));
  }

  addLights() {
    const sky = new THREE.Mesh(new THREE.SphereGeometry(300, 32, 16), createSky());
    sky.frustumCulled = false;
    this.scene.environmentIntensity = 0.55; // The environment itself: see prepare
    sky.layers.set(SKY_LAYER);
    this.scene.add(sky);
    this.sky = sky;

    const sun = new THREE.DirectionalLight('#ffe2b8', 3.6);
    sun.position.copy(SUN_DIRECTION).multiplyScalar(80);
    sun.castShadow = true;
    const size = BOARD_SIZE * Math.sqrt(3);
    Object.assign(sun.shadow.camera, { left: -size, right: size, top: size, bottom: -size, near: 10, far: 150 });
    const pixels = Math.min(matchMedia('(pointer: coarse)').matches ? 2048 : 4096, this.renderer.capabilities.maxTextureSize);
    sun.shadow.mapSize.set(pixels, pixels);
    sun.shadow.normalBias = 0.03;
    sun.shadow.bias = -0.0004;
    this.scene.add(sun);
  }

  // ===== Tiles =====

  /** Read the board made of HTML */
  readBoard() {
    const looks = new Map();
    let signature = '';
    for (const [key, { hex, iconClasses }] of boardView.tiles) {
      const has = name => hex.classList.contains(name);
      const terrain = has('fogged') ? 'deep-sea' : ['prairie', 'woods', 'oak', 'mountain', 'beach', 'sea', 'deep-sea'].find(has);
      const structure = ['field', 'house', 'house_2', 'house_3', 'granary', 'bridge'].find(name => has(`has-${name}`)) || null;
      const direction = structure === 'bridge' ? Number(iconClasses.match(/bridge-(\d)/)[1]) : null;
      const isOwned = Boolean(game.board.tiles.get(key)?.owned);
      looks.set(key, { terrain, structure, direction, isOwned, isWater: terrain === 'sea' || terrain === 'deep-sea' });
      signature += `${terrain}${structure}${direction}${isOwned},`;
      this.readTileState(key, hex);
    }
    if (signature !== this.signature) {
      this.signature = signature;
      this.looks = looks;
      this.world.update(looks, BOARD_SIZE - 1);
      uniforms.uLightSize.value = (BOARD_SIZE - 1) * Math.sqrt(3) + 2;
      this.areShadowsOld = true; // See render
    }
    uniforms.uRadius.value = BOARD_SIZE - 1;
    this.readPreview();
  }

  /** Brightness and highlights of a tile: see tileStates */
  readTileState(key, hex) {
    const [q, r] = key.split(',').map(Number);
    const has = name => hex.classList.contains(name);
    const isTarget = hex.className.includes('-target');
    const isWrong = has('drop-invalid') || (has('map-cursor') && (has('dimmed') || has('dimmed-more')));
    const isPointed = has('drop-valid') || has('map-cursor') || (isTarget && key === this.hoveredKey);
    const brightness = has('fogged') ? 0.3 : has('dimmed-more') ? 0.32 : has('dimmed') ? 0.5 : 1;
    this.wantedStates.set([
      brightness,
      has('event-hit') ? 1 : isWrong ? 0.55 : 0,
      has('event-gift') ? 1 : isTarget ? 0.55 : 0,
      isWrong ? 0 : isPointed ? 1 : key === this.hoveredKey ? 0.3 : 0
    ], ((r + STATE_SIZE / 2) * STATE_SIZE + q + STATE_SIZE / 2) * 4);
  }

  readPreview() {
    if (previewKey === this.preview) return; // See targeting.js
    this.preview = previewKey;
    if (!previewKey) return this.world.setPreview(null);
    const [name, key] = previewKey.split(' ');
    const direction = name === 'Bridge' ? game.board.getBridgeSites().get(key)[0] : null;
    this.world.setPreview(key, { ...this.looks.get(key), structure: name.toLowerCase(), direction });
  }

  /** The tiles become darker or brighter little by little. Returns whether something changed */
  updateStates(seconds) {
    const step = getMotionSpeed() === 0 ? 1 : 1 - Math.exp(-seconds * 14);
    const pixels = tileStates.image.data;
    let isMoving = false;
    for (let i = 0; i < this.states.length; i++) {
      const difference = this.wantedStates[i] - this.states[i];
      if (difference === 0) continue;
      this.states[i] = Math.abs(difference) < 0.004 ? this.wantedStates[i] : this.states[i] + difference * step;
      pixels[i] = Math.round(this.states[i] * 255);
      isMoving = true;
    }
    if (isMoving) tileStates.needsUpdate = true;
    return isMoving;
  }

  // ===== Motion of a tile =====

  /** shape(t): how the tile is deformed, with t from 0 to 1. See World.moveTile */
  moveTile(key, duration, shape) {
    if (getMotionSpeed() === 0) return;
    this.motions.set(key, { start: performance.now(), duration: duration * getMotionSpeed(), shape });
  }

  shake(key, duration) {
    this.moveTile(key, duration, t => ({ dx: 0.07 * Math.sin(t * duration / 19) * (1 - t * t) }));
  }

  /** Like jello */
  jiggle(key) {
    this.moveTile(key, 700, t => {
      const wave = Math.sin(t * 19) * Math.exp(-t * 4.5) * (1 - t);
      return { wide: 1 + 0.13 * wave, high: 1 - 0.5 * wave };
    });
  }

  updateMotions(time) {
    for (const [key, { start, duration, shape }] of this.motions) {
      const t = Math.max(0, (time - start) / duration);
      this.world.moveTile(key, t < 1 ? shape(t) : {});
      if (t >= 1) this.motions.delete(key);
    }
  }

  // ===== Camera =====

  /** Look at the same point as the board made of HTML. Returns whether something changed */
  updateCamera() {
    const width = this.viewport.clientWidth;
    const height = this.viewport.clientHeight;
    const pixels = Math.min(devicePixelRatio, 2) * Math.min(1, QUALITIES[this.quality].pixels / Math.min(devicePixelRatio, 2));
    const view = [width, height, pixels, boardPan.x, boardPan.y, boardPan.zoom, this.quality].join();
    if (view === this.view || width === 0 || height === 0) return false;
    const { renderer, camera, mirrorCamera } = this;
    const size = [width, height, pixels, this.quality].join();
    if (this.size !== size) {
      this.size = size;
      renderer.setPixelRatio(pixels);
      renderer.setSize(width, height, false);
      this.reflection.setSize(Math.ceil(width * pixels / 2), Math.ceil(height * pixels / 2));
      this.lighting.setSize(width * pixels, height * pixels, QUALITIES[this.quality].mist);
    }
    this.view = view;

    // The point of the ground in the middle: see setBoardPan
    const { m11, m12, m21, m22 } = getPerspectiveMatrix(CAMERA_AX, CAMERA_AY, CAMERA_AZ, CAMERA_ZOOM);
    const scale = -1 / (boardPan.zoom * TILE_DISTANCE * (m11 * m22 - m12 * m21));
    const target = new THREE.Vector3(scale * (m22 * boardPan.x - m12 * boardPan.y), LAND_HEIGHT, scale * (m11 * boardPan.y - m21 * boardPan.x));

    const focal = getFocalLength(height); // Pixels
    const distance = focal / (TILE_DISTANCE * CAMERA_ZOOM * boardPan.zoom);
    camera.position.copy(this.towardsPlayer).multiplyScalar(Math.sin(CAMERA_AX) * distance).add(target);
    camera.position.y += Math.cos(CAMERA_AX) * distance;
    camera.lookAt(target);
    camera.fov = CAMERA_FOV;
    camera.aspect = width / height;
    camera.near = distance * 0.3;
    camera.far = distance * 4;
    camera.setViewOffset(width, height, 0, CAMERA_VERTICAL_OFFSET, width, height); // It also updates the projection
    camera.updateMatrixWorld();
    this.world.smoke.material.uniforms.uScale.value = focal * pixels;

    // The same camera under the water, as in a mirror. It sees a bit more, because the picture is not centered
    const halfHeight = height / 2 + CAMERA_VERTICAL_OFFSET;
    mirrorCamera.position.set(camera.position.x, 2 * WATER_HEIGHT - camera.position.y, camera.position.z);
    mirrorCamera.lookAt(target.x, 2 * WATER_HEIGHT - target.y, target.z);
    mirrorCamera.fov = 2 * Math.atan(halfHeight / focal) * 180 / Math.PI;
    mirrorCamera.aspect = width / 2 / halfHeight;
    mirrorCamera.near = camera.near;
    mirrorCamera.far = 1000;
    mirrorCamera.updateProjectionMatrix();
    mirrorCamera.updateMatrixWorld();
    this.sky.position.copy(mirrorCamera.position);
    this.reflectionMatrix.set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1)
      .multiply(mirrorCamera.projectionMatrix).multiply(mirrorCamera.matrixWorldInverse);
    this.clipUnderWater();
    return true;
  }

  /** The mirror must not see what is under the water: tilt its near plane until it lies on the surface (Lengyel's method) */
  clipUnderWater() {
    const { projectionMatrix, projectionMatrixInverse, matrixWorldInverse } = this.mirrorCamera;
    const plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -WATER_HEIGHT).applyMatrix4(matrixWorldInverse);
    const clip = new THREE.Vector4(plane.normal.x, plane.normal.y, plane.normal.z, plane.constant);
    const p = projectionMatrix.elements;
    const corner = new THREE.Vector4((Math.sign(clip.x) + p[8]) / p[0], (Math.sign(clip.y) + p[9]) / p[5], -1, (1 + p[10]) / p[14]);
    clip.multiplyScalar(2 / clip.dot(corner));
    [p[2], p[6], p[10], p[14]] = [clip.x, clip.y, clip.z + 1, clip.w];
    projectionMatrixInverse.copy(projectionMatrix).invert();
  }

  // ===== Start =====

  /**
   * The graphics card needs a while to prepare the materials. Ask for all of them now and draw only when they are ready:
   * otherwise the first picture would stop the whole page.
   */
  async prepare() {
    this.isPreparing = true;
    const { renderer, scene, world, lighting } = this;
    // A rehearsal that draws nothing: it only asks for the materials that make the environment
    const rehearsal = this.createEnvironment(Object.create(renderer, { render: { value: (...args) => { renderer.compile(...args); } } }));
    scene.environment = rehearsal.target.texture;
    this.updateCamera();
    this.readBoard();
    world.addInvisiblePreviews();
    // The reflection needs its own version of the materials
    const isEffect = object => object.layers.mask === 1 << EFFECTS_LAYER;
    const isSky = object => object === this.sky;
    this.compile(this.reflection, object => !isEffect(object), this.mirrorCamera);
    this.compile(null, object => !isSky(object), this.camera);
    this.compile(lighting.mist, null, lighting.camera, lighting.mistPass);
    renderer.setRenderTarget(null);
    while (!this.isLost && !renderer.info.programs.every(program => program.isReady())) await new Promise(resolve => setTimeout(resolve, 10));
    if (this.isLost) return this.viewport.classList.remove('is-preparing');

    const { generator, target } = this.createEnvironment(renderer);
    scene.environment = target.texture;
    generator.dispose();
    rehearsal.generator.dispose();
    rehearsal.target.dispose();
    this.render();
    if (!this.preview) world.setPreview(null);
    this.isReady = true;
    this.viewport.classList.remove('is-preparing');
  }

  /** The light that arrives from the whole sky. renderer: see prepare */
  createEnvironment(renderer) {
    const sky = new THREE.Mesh(this.sky.geometry, this.sky.material);
    sky.frustumCulled = false;
    const scene = new THREE.Scene();
    scene.add(sky);
    const generator = new THREE.PMREMGenerator(renderer);
    const target = generator.fromScene(scene, 0.02, 0.1, 1000);
    return { generator, target };
  }

  /** Ask for the materials of some objects of the scene, to draw them on a target. */
  compile(target, filter, camera, root = this.scene) {
    const objects = [], kinds = new Set();
    root.traverse((object) => {
      if (!object.isMesh && !object.isPoints) return;
      // One request for each kind of object: the others would get the same answer
      const kind = [object.material.id, object.layers.mask, object.isInstancedMesh, Boolean(object.instanceColor), object.receiveShadow, ...Object.keys(object.geometry.attributes)].join();
      if (!kinds.has(kind)) objects.push(object);
      kinds.add(kind);
    });
    const chosen = filter ? objects.filter(filter) : objects;
    this.renderer.setRenderTarget(target);
    this.renderer.compile({ traverse: callback => chosen.forEach(callback), traverseVisible: () => {} }, camera, this.scene);
  }

  // ===== Drawing =====

  tick(time) {
    requestAnimationFrame(next => this.tick(next));
    const isOn = !this.isLost && getSetting('board') === '3D';
    if (isOn && !this.isPreparing && boardView.board) this.prepare();
    if ((isOn && this.isReady) !== boardPan.is3D) setBoard3D(isOn && this.isReady);
    if (!isOn || !this.isReady) return;

    const isStill = getMotionSpeed() === 0; // Then draw only when something changes
    this.checkSpeed(time - this.lastTick);
    this.lastTick = time;
    const isCalm = time - this.lastInput > ACTIVE_TIME && this.motions.size === 0;
    const isMoved = this.updateCamera();
    if (isCalm && !isStill && !this.isChanged && !isMoved && time - this.lastFrame < CALM_FRAME) return;

    const hoveredKey = mouseOnBoard?.key || null;
    const isRead = this.isChanged || hoveredKey !== this.hoveredKey;
    this.hoveredKey = hoveredKey;
    this.isChanged = false;
    if (isRead) this.readBoard();
    const seconds = Math.min((time - this.lastFrame) / 1000, 0.1);
    const isFading = this.updateStates(seconds);
    const isMoving = this.motions.size > 0;
    this.updateMotions(time);
    this.lastFrame = time;
    if (isStill && !isRead && !isFading && !isMoved && !isMoving) return;
    if (!isStill) uniforms.uTime.value += seconds;
    this.render();
  }

  render() {
    const { renderer, scene, world } = this;
    if (this.areShadowsOld) {
      this.areShadowsOld = false;
      this.lighting.updateMap(renderer, scene, world.previews);
      renderer.shadowMap.needsUpdate = true;
    }
    world.group.visible = QUALITIES[this.quality].trees;
    world.group.scale.y = MIRROR_STRETCH;
    world.group.position.y = WATER_HEIGHT * (1 - MIRROR_STRETCH); // The surface of the water stays where it is
    renderer.setRenderTarget(this.reflection);
    renderer.render(scene, this.mirrorCamera);
    world.group.visible = true;
    world.group.scale.y = 1;
    world.group.position.y = 0;
    this.lighting.render(renderer, this.camera);
    renderer.setRenderTarget(null);
    renderer.render(scene, this.camera);
  }

  /** Lower the quality if the last frames were slow */
  checkSpeed(duration) {
    if (duration > 500) { // The page was hidden
      this.frameTimes.length = 0;
      return;
    }
    this.frameTimes.push(duration);
    const total = this.frameTimes.reduce((a, b) => a + b);
    if (total < 1500) return;
    const average = total / this.frameTimes.length;
    this.frameTimes.length = 0;
    if (average <= SLOW_FRAME) return;
    if (this.quality < QUALITIES.length - 1) {
      this.quality++;
    } else if (average > TOO_SLOW_FRAME) {
      console.warn('The 3D board is too slow on this device: 2D from now on. The menu can change it back.');
      setSetting('board', '2D');
      this.quality = 0; // In case the player tries again
    }
  }
}

try {
  window.board3D = new Board3D();
} catch (e) {
  console.warn('This browser cannot draw the board in 3D:', e.message);
  document.getElementById('board-3d')?.remove();
  document.getElementById('board-viewport').classList.remove('is-preparing');
}
