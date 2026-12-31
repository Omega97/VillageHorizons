// ====================== 3D MODELS ======================
// Everything that stands on the tiles, made of simple shapes: there are no files to load.
// The distance from the center of a tile to its corners is 1. Models stand on y = 0.
import * as THREE from 'three';

const { PI, sin, cos, sqrt, abs, max, min } = Math;

/** Numbers that look random, but are always the same for the same seed */
export function createRandom(seed) {
  let s = (abs(Math.floor(seed)) % 2147483646) + 1;
  for (let i = 0; i < 3; i++) s = (s * 16807) % 2147483647;
  return () => (s = (s * 16807) % 2147483647) / 2147483647;
}

/** Give one color to a shape, then turn it and move it. Without an index, so that the faces can be flat */
function paint(geometry, color, { at = [0, 0, 0], turn = [0, 0, 0], scale = [1, 1, 1] } = {}) {
  const shape = geometry.index ? geometry.toNonIndexed() : geometry;
  shape.applyMatrix4(new THREE.Matrix4().compose(
    new THREE.Vector3(...at), new THREE.Quaternion().setFromEuler(new THREE.Euler(...turn)), new THREE.Vector3(...scale)
  ));
  const { r, g, b } = new THREE.Color(color);
  const colors = new Float32Array(shape.attributes.position.count * 3);
  for (let i = 0; i < colors.length; i += 3) colors.set([r, g, b], i);
  shape.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  return shape;
}

/** Join painted shapes into one */
function merge(shapes) {
  const result = new THREE.BufferGeometry();
  for (const name of ['position', 'normal', 'color']) {
    const arrays = shapes.map(shape => shape.attributes[name].array);
    const all = new Float32Array(arrays.reduce((sum, array) => sum + array.length, 0));
    let offset = 0;
    for (const array of arrays) {
      all.set(array, offset);
      offset += array.length;
    }
    result.setAttribute(name, new THREE.BufferAttribute(all, 3));
  }
  return result;
}

/** A shape from its triangles, with flat faces */
function fromTriangles(points) {
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(points.flat(2), 3));
  geometry.computeVertexNormals();
  return geometry;
}

const box = (w, h, d) => new THREE.BoxGeometry(w, h, d);
const cylinder = (top, bottom, h, sides) => new THREE.CylinderGeometry(top, bottom, h, sides);

// ===== Ground =====

/** A hexagonal tile, with a soft edge. Attribute "top": 1 on the surface, 0 on the sides, which show the soil */
export function createTile(height) {
  const bevel = 0.055;
  // [radius, height, top]. The tiles touch each other on a thin ledge of soil, so that no water is seen between them
  const rings = [[1, 0, 0], [1, height - bevel, 0], [0.978, height - bevel, 0], [0.978, height - bevel, 1], [0.978 - bevel, height, 1], [0, height, 1]];
  const at = ([radius, y], i) => [radius * cos(i * PI / 3), y, radius * sin(i * PI / 3)];
  const triangles = [];
  const top = [];
  for (let k = 0; k < rings.length - 1; k++) {
    if (k === 2) continue; // Same place: only the color changes
    for (let i = 0; i < 6; i++) {
      const [a, b, c, d] = [at(rings[k], i), at(rings[k], i + 1), at(rings[k + 1], i), at(rings[k + 1], i + 1)];
      triangles.push([a, c, b]);
      if (rings[k + 1][0] > 0) triangles.push([b, c, d]);
      top.push(...Array(rings[k + 1][0] > 0 ? 6 : 3).fill(rings[k][2]));
    }
  }
  const geometry = fromTriangles(triangles);
  geometry.setAttribute('top', new THREE.Float32BufferAttribute(top, 1));
  return geometry;
}

/** A rocky peak with snow */
function createMountain(seed) {
  const random = createRandom(seed);
  const SIDES = 14;
  const RINGS = 6;
  const height = 1.25 + random() * 0.45;
  const lean = [(random() - 0.5) * 0.25, (random() - 0.5) * 0.25];
  const ridges = Array.from({ length: SIDES }, () => 0.78 + random() * 0.4);
  const points = [];
  for (let k = 0; k <= RINGS; k++) {
    const t = k / RINGS; // 0 = base, 1 = peak
    points.push(Array.from({ length: SIDES }, (_, i) => {
      const angle = (i + (k % 2) / 2) * 2 * PI / SIDES;
      const radius = (1 - t) * 0.86 * (k === 0 ? 1 : ridges[i] * (0.9 + random() * 0.2));
      const y = k === 0 ? -0.03 : height * Math.pow(t, 1.25) * (k === RINGS ? 1 : 0.86 + random() * 0.28);
      return [radius * cos(angle) + lean[0] * t, y, radius * sin(angle) + lean[1] * t];
    }));
  }
  const triangles = [];
  for (let k = 0; k < RINGS; k++) {
    for (let i = 0; i < SIDES; i++) {
      const j = (i + 1) % SIDES;
      const [a, b, c, d] = [points[k][i], points[k][j], points[k + 1][i], points[k + 1][j]];
      if (k % 2 === 0) triangles.push([a, c, b], [b, c, d]);
      else triangles.push([a, d, b], [a, c, d]);
    }
  }
  const geometry = paint(fromTriangles(triangles), '#ffffff');
  const { position, normal, color } = geometry.attributes;
  const rock = new THREE.Color('#7d7a80');
  const dark = new THREE.Color('#5b5963');
  const snow = new THREE.Color('#f4f8ff');
  for (let i = 0; i < position.count; i += 3) {
    const y = (position.getY(i) + position.getY(i + 1) + position.getY(i + 2)) / 3;
    const isSnow = y > height * (0.62 - normal.getY(i) * 0.22);
    const c = isSnow ? snow : rock.clone().lerp(dark, random());
    for (let j = i; j < i + 3; j++) color.setXYZ(j, c.r, c.g, c.b);
  }
  return geometry;
}

// ===== Plants =====
function createSpruce() {
  return merge([
    paint(cylinder(0.025, 0.04, 0.2, 5), '#5a3d28', { at: [0, 0.1, 0] }),
    paint(new THREE.ConeGeometry(0.2, 0.36, 7), '#1f5233', { at: [0, 0.32, 0] }),
    paint(new THREE.ConeGeometry(0.155, 0.32, 7), '#2a6a3f', { at: [0, 0.5, 0], turn: [0, 0.5, 0] }),
    paint(new THREE.ConeGeometry(0.1, 0.28, 7), '#3a8050', { at: [0, 0.68, 0], turn: [0, 1, 0] })
  ]);
}

function createOak() {
  const crown = (radius, color, at) => paint(new THREE.IcosahedronGeometry(radius, 1), color, { at, scale: [1, 0.86, 1] });
  return merge([
    paint(cylinder(0.03, 0.05, 0.26, 5), '#6b4a30', { at: [0, 0.13, 0] }),
    crown(0.2, '#4f8a35', [0, 0.4, 0]),
    crown(0.14, '#5f9c3f', [0.13, 0.34, 0.06]),
    crown(0.13, '#6cab48', [-0.1, 0.47, 0.07]),
    crown(0.12, '#437a2e', [-0.05, 0.34, -0.13])
  ]);
}

/** A tuft of thin leaves. With ears: wheat */
function createTuft(seed, { leaves, height, spread, color, ears = null }) {
  const random = createRandom(seed);
  return merge(Array.from({ length: leaves }, () => {
    const h = height * (0.75 + random() * 0.4);
    const turn = [(random() - 0.5) * spread, random() * PI, (random() - 0.5) * spread];
    const at = [(random() - 0.5) * 0.09, 0, (random() - 0.5) * 0.09];
    const leaf = paint(new THREE.ConeGeometry(0.012, h, 3).translate(0, h / 2, 0), color, { at, turn });
    if (!ears) return [leaf];
    return [leaf, paint(new THREE.ConeGeometry(0.022, 0.11, 4).translate(0, h, 0), ears, { at, turn })];
  }).flat());
}

// ===== Buildings =====

/** Roof with two slopes, along x */
function createRoof(width, height, depth) {
  const [x, z] = [width / 2, depth / 2];
  const [a, b, c, d] = [[-x, 0, z], [x, 0, z], [x, 0, -z], [-x, 0, -z]];
  const [e, f] = [[-x, height, 0], [x, height, 0]];
  return fromTriangles([[a, b, f], [a, f, e], [c, d, e], [c, e, f], [b, c, f], [d, a, e], [a, c, b], [a, d, c]]);
}

function createHouse() {
  const wall = '#f0e4c9', wood = '#5f4029', roof = '#cf5236', stone = '#8d8a88';
  const matte = [
    paint(box(0.74, 0.07, 0.54), stone, { at: [0, 0.035, 0] }),
    paint(box(0.68, 0.34, 0.48), wall, { at: [0, 0.22, 0] }),
    paint(createRoof(0.84, 0.32, 0.68), roof, { at: [0, 0.38, 0] }),
    paint(box(0.86, 0.03, 0.05), '#8e3322', { at: [0, 0.695, 0] }),
    paint(box(0.1, 0.32, 0.1), stone, { at: [0.2, 0.62, -0.13] }),
    paint(box(0.13, 0.22, 0.03), wood, { at: [0, 0.17, 0.245] }),
    // The small wing on the side
    paint(box(0.3, 0.24, 0.3), wall, { at: [-0.4, 0.12, 0.13] }),
    paint(createRoof(0.38, 0.2, 0.42), '#bd4a31', { at: [-0.42, 0.24, 0.13] })
  ];
  for (const x of [-0.34, 0.34]) for (const z of [-0.24, 0.24]) matte.push(paint(box(0.045, 0.34, 0.045), wood, { at: [x, 0.22, z] }));
  for (const z of [-0.24, 0.24]) matte.push(paint(box(0.7, 0.035, 0.035), wood, { at: [0, 0.375, z] }));
  const glass = [];
  for (const x of [-0.19, 0.2]) {
    matte.push(paint(box(0.14, 0.14, 0.02), wood, { at: [x, 0.23, 0.243] }));
    glass.push(paint(box(0.1, 0.1, 0.02), '#ffd58a', { at: [x, 0.23, 0.252] }));
  }
  glass.push(paint(box(0.02, 0.1, 0.12), '#ffd58a', { at: [0.345, 0.23, 0] }));
  return { matte: merge(matte), glass: merge(glass) };
}

/** House II: a ground floor of stone, and a wider floor of wood above it */
function createBigHouse() {
  const wall = '#f0e4c9', wood = '#5f4029', stone = '#8d8a88', stones = ['#a5a19c', '#b7b3ad', '#96928e'];
  const matte = [
    paint(box(0.8, 0.07, 0.6), '#77736f', { at: [0, 0.035, 0] }),
    paint(box(0.7, 0.36, 0.5), stone, { at: [0, 0.23, 0] }),
    paint(box(0.84, 0.045, 0.64), wood, { at: [0, 0.425, 0] }),
    paint(box(0.78, 0.3, 0.58), wall, { at: [0, 0.59, 0] }),
    paint(createRoof(0.96, 0.38, 0.8), '#b8452f', { at: [0, 0.72, 0] }),
    paint(box(0.98, 0.035, 0.055), '#7d2c1e', { at: [0, 1.095, 0] }),
    paint(box(0.12, 0.42, 0.12), stone, { at: [0.22, 0.92, -0.13] }),
    paint(box(0.15, 0.03, 0.15), '#77736f', { at: [0.22, 1.13, -0.13] }),
    paint(box(0.15, 0.24, 0.03), wood, { at: [0, 0.19, 0.255] }),
    paint(box(0.24, 0.05, 0.12), stones[1], { at: [0, 0.05, 0.33] })
  ];
  // Blocks that stick out of the stone walls
  const random = createRandom(11);
  for (let row = 0; row < 4; row++) {
    for (let i = 0; i < 5; i++) {
      const color = stones[Math.floor(random() * 3)];
      const x = -0.28 + i * 0.14 + (row % 2 ? 0.03 : -0.03);
      const y = 0.115 + row * 0.085;
      if (abs(x) > 0.1) matte.push(paint(box(0.12, 0.07, 0.02), color, { at: [x, y, 0.25] }));
      matte.push(paint(box(0.12, 0.07, 0.02), color, { at: [x, y, -0.25] }));
      if (i < 4) for (const side of [-0.35, 0.35]) matte.push(paint(box(0.02, 0.07, 0.11), color, { at: [side, y, -0.18 + i * 0.12] }));
    }
  }
  for (const x of [-0.39, -0.13, 0.13, 0.39]) for (const z of [-0.29, 0.29]) matte.push(paint(box(0.045, 0.3, 0.045), wood, { at: [x, 0.59, z] }));
  for (const z of [-0.29, 0.29]) matte.push(paint(box(0.82, 0.04, 0.04), wood, { at: [0, 0.72, z] }));
  const glass = [];
  const addWindow = (x, y, z) => {
    matte.push(paint(box(0.15, 0.15, 0.02), wood, { at: [x, y, z] }));
    glass.push(paint(box(0.11, 0.11, 0.02), '#ffd58a', { at: [x, y, z + 0.009] }));
  };
  for (const x of [-0.26, 0, 0.26]) addWindow(x, 0.59, 0.293);
  for (const x of [-0.22, 0.22]) addWindow(x, 0.24, 0.258);
  for (const x of [-0.395, 0.395]) glass.push(paint(box(0.02, 0.12, 0.14), '#ffd58a', { at: [x, 0.59, 0] }));
  return { matte: merge(matte), glass: merge(glass) };
}

/** House III: two floors of stone and one of wood, with green tiles and a golden tip */
function createManor() {
  const wall = '#f0e4c9', wood = '#5f4029', stones = ['#a5a19c', '#b7b3ad', '#96928e'], tiles = '#3f8a78';
  const matte = [
    paint(box(0.96, 0.07, 0.74), '#77736f', { at: [0, 0.035, 0] }),
    paint(box(0.86, 0.36, 0.62), '#8d8a88', { at: [0, 0.23, 0] }),
    // A small roof all around, between the first two floors
    paint(new THREE.CylinderGeometry(0.56, 0.74, 0.09, 4, 1).rotateY(PI / 4), tiles, { at: [0, 0.45, 0], scale: [1, 1, 0.76] }),
    paint(box(0.76, 0.28, 0.54), '#9a9691', { at: [0, 0.62, 0] }),
    paint(box(0.9, 0.045, 0.68), wood, { at: [0, 0.78, 0] }),
    paint(box(0.82, 0.27, 0.6), wall, { at: [0, 0.93, 0] }),
    paint(createRoof(1.02, 0.4, 0.84), tiles, { at: [0, 1.05, 0] }),
    paint(box(1.04, 0.035, 0.055), '#2b6154', { at: [0, 1.445, 0] }),
    paint(box(0.2, 0.26, 0.03), '#a4503a', { at: [0, 0.2, 0.315] }),
    paint(box(0.32, 0.05, 0.14), stones[1], { at: [0, 0.05, 0.42] })
  ];
  for (const x of [-0.27, 0.27]) {
    matte.push(paint(box(0.12, 0.42, 0.12), '#8d8a88', { at: [x, 1.22, -0.14] }));
    matte.push(paint(box(0.15, 0.03, 0.15), '#77736f', { at: [x, 1.43, -0.14] }));
  }
  const random = createRandom(23);
  for (let row = 0; row < 4; row++) {
    for (let i = 0; i < 6; i++) {
      const color = stones[Math.floor(random() * 3)];
      const x = -0.35 + i * 0.14 + (row % 2 ? 0.02 : -0.02);
      const y = 0.115 + row * 0.085;
      if (abs(x) > 0.13) matte.push(paint(box(0.12, 0.07, 0.02), color, { at: [x, y, 0.31] }));
      if (i < 5) for (const side of [-0.43, 0.43]) matte.push(paint(box(0.02, 0.07, 0.11), color, { at: [side, y, -0.24 + i * 0.12] }));
    }
  }
  for (const x of [-0.41, -0.14, 0.14, 0.41]) for (const z of [-0.3, 0.3]) matte.push(paint(box(0.045, 0.27, 0.045), '#a4503a', { at: [x, 0.93, z] }));
  for (const z of [-0.3, 0.3]) matte.push(paint(box(0.86, 0.04, 0.04), wood, { at: [0, 1.05, z] }));
  const glass = [];
  const addWindow = (x, y, z) => {
    matte.push(paint(box(0.15, 0.15, 0.02), wood, { at: [x, y, z] }));
    glass.push(paint(box(0.11, 0.11, 0.02), '#ffd58a', { at: [x, y, z + 0.009] }));
  };
  for (const x of [-0.275, 0, 0.275]) addWindow(x, 0.93, 0.303);
  for (const x of [-0.25, 0, 0.25]) addWindow(x, 0.63, 0.273);
  for (const x of [-0.28, 0.28]) addWindow(x, 0.24, 0.32);
  for (const [x, y] of [[0.415, 0.93], [0.385, 0.63]]) for (const side of [-x, x]) glass.push(paint(box(0.02, 0.12, 0.14), '#ffd58a', { at: [side, y, 0] }));
  const metal = [-0.5, 0.5].map(x => paint(new THREE.IcosahedronGeometry(0.045, 2), '#ffc24d', { at: [x, 1.49, 0] }));
  return { matte: merge(matte), glass: merge(glass), metal: merge(metal) };
}

function createGranary() {
  const matte = [
    paint(cylinder(0.4, 0.44, 0.12, 12), '#8d8a88', { at: [0, 0.06, 0] }),
    paint(cylinder(0.37, 0.34, 0.46, 12), '#c99a5b', { at: [0, 0.33, 0] }),
    paint(new THREE.ConeGeometry(0.54, 0.44, 12), '#d9b45a', { at: [0, 0.76, 0] }),
    paint(new THREE.ConeGeometry(0.36, 0.34, 12), '#e6c56d', { at: [0, 0.9, 0] }),
    paint(box(0.18, 0.28, 0.05), '#5f4029', { at: [0, 0.26, 0.35] })
  ];
  const metal = [paint(new THREE.IcosahedronGeometry(0.05, 2), '#ffc24d', { at: [0, 1.1, 0] })];
  for (const y of [0.2, 0.46]) metal.push(paint(new THREE.TorusGeometry(y > 0.3 ? 0.368 : 0.352, 0.014, 6, 24), '#b98a45', { at: [0, y, 0], turn: [PI / 2, 0, 0] }));
  // Two sacks next to the door
  matte.push(paint(new THREE.IcosahedronGeometry(0.09, 1), '#cdb58a', { at: [0.24, 0.08, 0.42], scale: [1, 1.15, 0.9] }));
  matte.push(paint(new THREE.IcosahedronGeometry(0.075, 1), '#bfa577', { at: [0.36, 0.07, 0.32], scale: [1, 1.1, 0.9] }));
  return { matte: merge(matte), metal: merge(metal) };
}

/** Along z, from one side of the tile to the opposite one */
function createBridge() {
  const LENGTH = sqrt(3) + 0.34;
  const PLANKS = 15;
  const arch = t => 0.2 + 0.26 * sin(t * PI);
  const shapes = [];
  const point = i => ({ z: (i / PLANKS - 0.5) * LENGTH, y: arch(min(max(i / PLANKS, 0), 1)) });
  for (let i = 0; i < PLANKS; i++) {
    const [a, b] = [point(i), point(i + 1)];
    const slope = -Math.atan2(b.y - a.y, b.z - a.z);
    const middle = [(a.y + b.y) / 2, (a.z + b.z) / 2];
    shapes.push(paint(box(0.56, 0.05, LENGTH / PLANKS * 0.88), i % 2 ? '#9a6b40' : '#8a5d36', { at: [0, ...middle], turn: [slope, 0, 0] }));
    for (const x of [-0.27, 0.27]) {
      shapes.push(paint(box(0.045, 0.045, LENGTH / PLANKS * 1.08), '#6f4829', { at: [x, middle[0] + 0.24, middle[1]], turn: [slope, 0, 0] }));
      if (i % 3 === 1) shapes.push(paint(box(0.05, 0.28, 0.05), '#6f4829', { at: [x, middle[0] + 0.12, middle[1]] }));
    }
  }
  for (const z of [-0.42, 0.42]) for (const x of [-0.2, 0.2]) shapes.push(paint(cylinder(0.05, 0.06, 0.5, 6), '#5a3d28', { at: [x, 0.16, z] }));
  return { matte: merge(shapes) };
}

/** Every model: { material: geometry }. See MATERIALS in materials.js */
export function createModels() {
  return {
    spruce: { leaves: createSpruce() },
    oak: { leaves: createOak() },
    grass: { leaves: createTuft(5, { leaves: 6, height: 0.13, spread: 1.1, color: '#7fb455' }) },
    wheat: { leaves: createTuft(8, { leaves: 6, height: 0.24, spread: 0.5, color: '#d8a93a', ears: '#f2cf62' }) },
    rock: { matte: paint(new THREE.IcosahedronGeometry(0.08, 0), '#8f8d92', { scale: [1.2, 0.7, 1] }) },
    mountain0: { matte: createMountain(3) },
    mountain1: { matte: createMountain(14) },
    mountain2: { matte: createMountain(27) },
    House: createHouse(),
    House_2: createBigHouse(),
    House_3: createManor(),
    Granary: createGranary(),
    Bridge: createBridge(),
    borderSide: { metal: paint(new THREE.CapsuleGeometry(0.034, 0.93, 3, 8), '#ffc24d', { turn: [0, 0, PI / 2] }) }
  };
}
