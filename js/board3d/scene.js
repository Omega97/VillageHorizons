// ====================== 3D SCENE ======================
// Turns the tiles of the board into 3D objects. Tile (q, r) is centered on (1.5 q, y, √3 (r + q / 2)).
import * as THREE from 'three';
import { createTile, createModels, createRandom } from 'board3d/models';
import { WATER_LEVEL, createMaterials, createGhost, createSmoke, createWater } from 'board3d/materials';

const { PI, max, min, hypot } = Math;
const SQRT3 = Math.sqrt(3);

export const LAND_HEIGHT = 0.3;
export const WATER_HEIGHT = WATER_LEVEL;
const BEACH_HEIGHT = 0.23;
export const EFFECTS_LAYER = 2; // What the water does not reflect

const GROUND_COLORS = {
  prairie: '#6fae45', woods: '#3f7034', oak: '#5b9440', mountain: '#7f7b78', beach: '#ecd08e', field: '#b98f3c'
};

export const getTileCenter = (q, r) => ({ x: 1.5 * q, z: SQRT3 * (r + q / 2) });
const splitKey = key => key.split(',').map(Number);

// ===== Things on a tile =====

/** Random points on a tile, far enough from each other */
function scatter(random, count, radius, distance) {
  const points = [];
  for (let i = 0; i < count * 12 && points.length < count; i++) {
    const angle = random() * 2 * PI;
    const d = Math.sqrt(random()) * radius;
    const point = { x: d * Math.cos(angle), z: d * Math.sin(angle) };
    if (points.every(p => hypot(p.x - point.x, p.z - point.z) > distance)) points.push(point);
  }
  return points;
}

const BUILDINGS = {
  house: { model: 'House', turn: 0.35, scale: 1.4 },
  house_2: { model: 'House_2', turn: 0.35, scale: 1.4 },
  house_3: { model: 'House_3', turn: 0.35, scale: 1.4 },
  granary: { model: 'Granary', turn: 0, scale: 1.25 }
};
const CHIMNEYS = { House: [0.2, 0.78, -0.13], House_2: [0.22, 1.13, -0.13], House_3: [0.27, 1.42, -0.14] }; // Where the smoke comes out

/** The models on a tile: [{ model, x, y, z, turn, scale }], relative to the center of the tile.
 *  look: { terrain, structure, direction }. facing: angle of the side of the buildings that has the door */
export function getTileModels(q, r, { terrain, structure, direction }, facing) {
  const random = createRandom((q + 50) * 977 + (r + 50) * 131);
  const place = (model, point, size, spread = 0.3) => ({
    model, x: point.x, y: LAND_HEIGHT, z: point.z, turn: random() * 2 * PI, scale: size * (1 - spread / 2 + random() * spread)
  });
  const center = { x: 0, z: 0 };

  if (structure === 'field') {
    const plants = [];
    for (let row = -3; row <= 3; row++) {
      for (let i = -5; i <= 5; i++) {
        const point = { x: i * 0.155 + (random() - 0.5) * 0.05, z: row * 0.22 };
        if (hypot(point.x, point.z) < 0.78) plants.push(place('wheat', point, 1.15));
      }
    }
    return plants;
  }
  if (structure === 'bridge') {
    const [dq, dr] = HEX_DIRECTIONS[direction];
    const { x, z } = getTileCenter(dq, dr);
    return [{ model: 'Bridge', ...center, y: WATER_HEIGHT - 0.04, turn: Math.atan2(x, z), scale: 1 }];
  }
  if (structure) {
    const { model, turn, scale } = BUILDINGS[structure];
    return [
      { model, ...center, y: LAND_HEIGHT, turn: facing + turn, scale },
      ...scatter(random, 14, 0.8, 0.1).filter(p => hypot(p.x, p.z) > 0.72).map(p => place('grass', p, 1))
    ];
  }
  if (terrain === 'woods') return scatter(random, 8, 0.72, 0.3).map(p => place('spruce', p, 1.15, 0.6));
  if (terrain === 'oak') return scatter(random, 5, 0.6, 0.42).map(p => place('oak', p, 1.1, 0.5));
  if (terrain === 'mountain') {
    return [{ ...place(`mountain${Math.floor(random() * 3)}`, center, 1.05, 0.3) }];
  }
  if (terrain === 'prairie') {
    const plants = scatter(random, 7, 0.75, 0.2).map(p => place('grass', p, 1.1, 0.6));
    if (random() < 0.25) plants.push(place('rock', scatter(random, 1, 0.6, 0)[0], 1, 0.8));
    return plants;
  }
  if (terrain === 'beach' && random() < 0.35) {
    return scatter(random, 2, 0.6, 0.2).map(p => ({ ...place('rock', p, 0.9, 0.8), y: BEACH_HEIGHT }));
  }
  return [];
}

export function getMatrix({ x, y, z, turn, scale }, center) {
  return new THREE.Matrix4().compose(
    new THREE.Vector3(center.x + x, y, center.z + z),
    new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), turn),
    new THREE.Vector3(scale, scale, scale)
  );
}

// ===== Water =====
const CORNERS = Array.from({ length: 6 }, (_, i) => [Math.cos(i * PI / 3), Math.sin(i * PI / 3)]);

function distanceToSegment(x, z, ax, az, bx, bz) {
  const t = min(max(((x - ax) * (bx - ax) + (z - az) * (bz - az)) / ((bx - ax) ** 2 + (bz - az) ** 2), 0), 1);
  return hypot(x - ax - t * (bx - ax), z - az - t * (bz - az));
}

/** One surface for all the water. Every point knows how deep the water is, and how close the land is */
function createWaterGeometry(looks, radius) {
  const DIVISIONS = 5;
  const position = [], depth = [], shore = [];
  const isLand = key => looks.has(key) && !looks.get(key).isWater;
  const getDepth = key => (isLand(key) ? 0 : looks.get(key)?.terrain === 'sea' ? 0.42 : 1);

  for (const [key, look] of looks) {
    const [q, r] = splitKey(key);
    const center = getTileCenter(q, r);
    const near = [key, ...getHexNeighbors(q, r)].map(other => ({ key: other, ...getTileCenter(...splitKey(other)), depth: getDepth(other) }));
    const coasts = near.filter(tile => isLand(tile.key));
    if (!look.isWater) {
      if (coasts.length === near.length) continue; // The land hides it
    }

    // Sides of the land around
    const sides = (look.isWater ? coasts : []).flatMap(tile => CORNERS.map(([ax, az], i) => {
      const [bx, bz] = CORNERS[(i + 1) % 6];
      return [tile.x + ax, tile.z + az, tile.x + bx, tile.z + bz];
    }));

    const getPoint = (x, z) => {
      let sum = 0, weights = 0;
      for (const tile of near) {
        const weight = max(0, 1.75 - hypot(x - tile.x, z - tile.z)) ** 2;
        sum += weight * tile.depth;
        weights += weight;
      }
      const fromCenter = max(Math.abs(x) / 1.5, Math.abs(z / SQRT3 - x / 3), Math.abs(z / SQRT3 + x / 3));
      const edge = min(max(fromCenter - radius + 1.5, 0), 1); // Towards the open sea around the map
      let distance = look.isWater ? 1 : 0;
      for (const [ax, az, bx, bz] of sides) distance = min(distance, distanceToSegment(x, z, ax, az, bx, bz));
      return { x, z, depth: sum / weights + (1 - sum / weights) * edge, shore: 1 - distance };
    };

    for (let i = 0; i < 6; i++) {
      const [a, b] = [CORNERS[i], CORNERS[(i + 1) % 6]];
      const points = []; // Many triangles share the same point: compute it once
      const at = (u, v) => {
        const point = points[u * (DIVISIONS + 1) + v] ??= getPoint(center.x + (a[0] * u + b[0] * v) / DIVISIONS, center.z + (a[1] * u + b[1] * v) / DIVISIONS);
        position.push(point.x, WATER_HEIGHT, point.z);
        depth.push(point.depth);
        shore.push(point.shore);
      };
      for (let u = 0; u < DIVISIONS; u++) {
        for (let v = 0; u + v < DIVISIONS; v++) {
          at(u, v); at(u, v + 1); at(u + 1, v);
          if (u + v < DIVISIONS - 1) { at(u + 1, v); at(u, v + 1); at(u + 1, v + 1); }
        }
      }
    }
  }

  // The open sea, a little lower
  const S = 400;
  for (const [x, z] of [[-S, -S], [-S, S], [S, -S], [S, -S], [-S, S], [S, S]]) {
    position.push(x, WATER_HEIGHT - 0.02, z);
    depth.push(1);
    shore.push(0);
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
  geometry.setAttribute('depth', new THREE.Float32BufferAttribute(depth, 1));
  geometry.setAttribute('shore', new THREE.Float32BufferAttribute(shore, 1));
  return geometry;
}

// ===== World =====

/** All the 3D objects of the board */
export class World {
  constructor(facing, reflection, reflectionMatrix) {
    this.facing = facing;
    this.group = new THREE.Group();
    this.models = createModels();
    this.materials = createMaterials();
    this.ghosts = Object.fromEntries(Object.entries(this.materials).map(([name, material]) => [name, createGhost(material)]));
    this.landTile = createTile(LAND_HEIGHT);
    this.beachTile = createTile(BEACH_HEIGHT);

    this.water = new THREE.Mesh(new THREE.BufferGeometry(), createWater(reflection, reflectionMatrix));
    this.water.layers.set(EFFECTS_LAYER);
    this.smoke = new THREE.Points(new THREE.BufferGeometry(), createSmoke());
    this.smoke.layers.set(EFFECTS_LAYER);
    for (const object of [this.water, this.smoke]) object.frustumCulled = false;
    this.group.add(this.water, this.smoke);

    this.meshes = [];         // Everything that depends on the tiles
    this.previews = [];
    this.instances = new Map(); // "q,r" -> [{ mesh, index, matrix }], to move the things on a tile
  }

  /** Draw many copies of a geometry. items: [{ key, matrix, color }] */
  addMesh(geometry, material, items, list = this.meshes) {
    if (items.length === 0) return;
    const mesh = new THREE.InstancedMesh(geometry, material, items.length);
    mesh.frustumCulled = false;
    mesh.castShadow = mesh.receiveShadow = !material.transparent;
    items.forEach(({ key, matrix, color }, index) => {
      mesh.setMatrixAt(index, matrix);
      if (color) mesh.setColorAt(index, color);
      if (!key) return;
      if (!this.instances.has(key)) this.instances.set(key, []);
      this.instances.get(key).push({ mesh, index, matrix });
    });
    this.group.add(mesh);
    list.push(mesh);
  }

  /** Copies of the models. items: [{ key, model, matrix }] */
  addModels(items, materials, list) {
    const groups = new Map();
    for (const item of items) {
      if (!groups.has(item.model)) groups.set(item.model, []);
      groups.get(item.model).push(item);
    }
    for (const [model, copies] of groups) {
      for (const [material, geometry] of Object.entries(this.models[model])) this.addMesh(geometry, materials[material], copies, list);
    }
  }

  clear(list) {
    for (const mesh of list) {
      this.group.remove(mesh);
      mesh.dispose(); // Only the copies: the models are used again
    }
    list.length = 0;
  }

  /** looks: "q,r" -> { terrain, structure, direction, isWater, isOwned } */
  update(looks, radius) {
    this.clear(this.meshes);
    this.instances.clear();

    const land = [], sand = [], models = [], chimneys = [];
    for (const [key, look] of looks) {
      const [q, r] = splitKey(key);
      const center = getTileCenter(q, r);
      if (!look.isWater) {
        const color = new THREE.Color(GROUND_COLORS[look.structure === 'field' ? 'field' : look.terrain]);
        const matrix = new THREE.Matrix4().makeTranslation(center.x, 0, center.z);
        (look.terrain === 'beach' ? sand : land).push({ key, matrix, color });
      }
      for (const item of getTileModels(q, r, look, this.facing)) {
        const matrix = getMatrix(item, center);
        models.push({ key, model: item.model, matrix });
        if (CHIMNEYS[item.model]) chimneys.push(new THREE.Vector3(...CHIMNEYS[item.model]).applyMatrix4(matrix));
      }
      if (look.isOwned) {
        getHexNeighbors(q, r).forEach((neighbor, i) => { // Side i of the hexagon faces HEX_DIRECTIONS[i]
          if (looks.get(neighbor)?.isOwned) return;
          const side = getTileCenter(...HEX_DIRECTIONS[i]);
          const matrix = getMatrix({ x: side.x / 2, y: LAND_HEIGHT + 0.02, z: side.z / 2, turn: Math.atan2(side.x, side.z), scale: 1 }, center);
          models.push({ model: 'borderSide', matrix });
        });
      }
    }
    this.addMesh(this.landTile, this.materials.ground, land);
    this.addMesh(this.beachTile, this.materials.sand, sand);
    this.addModels(models, this.materials, this.meshes);

    // The land never becomes water: the surface of the water is made once for each board
    const coast = [...looks].map(([, look]) => look.terrain).map(terrain => (terrain === 'sea' ? 's' : terrain === 'deep-sea' ? 'd' : 'l')).join('');
    if (coast !== this.coast) {
      this.coast = coast;
      this.water.geometry.dispose();
      this.water.geometry = createWaterGeometry(looks, radius);
    }

    const PUFFS = 7;
    const points = chimneys.flatMap(point => Array.from({ length: PUFFS }, () => point));
    this.smoke.geometry.dispose();
    this.smoke.geometry = new THREE.BufferGeometry().setFromPoints(points);
    this.smoke.geometry.setAttribute('puff', new THREE.Float32BufferAttribute(points.map((_, i) => i / PUFFS + Math.floor(i / PUFFS) * 0.37), 1));
    this.smoke.visible = points.length > 0;
  }

  /** Previews of every model, too small to be seen. Drawing them once prepares their materials: otherwise the game stops
   *  for a moment when the first real preview appears */
  addInvisiblePreviews() {
    const matrix = new THREE.Matrix4().makeScale(0, 0, 0);
    this.addModels(Object.keys(this.models).map(model => ({ model, matrix })), this.ghosts, this.previews);
  }

  /** Half transparent building on a tile. null: none */
  setPreview(key, look) {
    this.clear(this.previews);
    if (!key) return;
    const [q, r] = splitKey(key);
    const items = getTileModels(q, r, look, this.facing)
      .filter(({ model }) => model !== 'grass')
      .map(item => ({ model: item.model, matrix: getMatrix(item, getTileCenter(q, r)) }));
    this.addModels(items, this.ghosts, this.previews);
  }

  /** Deform everything on a tile: wide and high are factors, dx is a distance */
  moveTile(key, { wide = 1, high = 1, dx = 0 } = {}) {
    const { x, z } = getTileCenter(...splitKey(key));
    const change = new THREE.Matrix4().makeTranslation(x + dx, 0, z)
      .multiply(new THREE.Matrix4().makeScale(wide, high, wide))
      .multiply(new THREE.Matrix4().makeTranslation(-x, 0, -z));
    for (const { mesh, index, matrix } of this.instances.get(key) || []) {
      mesh.setMatrixAt(index, change.clone().multiply(matrix));
      mesh.instanceMatrix.needsUpdate = true;
    }
  }
}
