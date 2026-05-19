const HEX_DIRECTIONS = [
  [1, 0], [0, 1], [-1, 1], [-1, 0], [0, -1], [1, -1]
];

function hexToPixel(q, r, size = 35) {
  const x = size * (3/2 * q);
  const y = size * (Math.sqrt(3)/2 * q + Math.sqrt(3) * r);
  return {x, y};
}

function randInt(min, max) {
  return Math.floor(Math.random() * (max - min + 1)) + min;
}

/**
 * Calculates the 2x2 matrix for 3D rotations (X, Y, Z) projected orthographically to 2D + zoom.
 * @param {number} ax - Rotation around X axis (radians)
 * @param {number} ay - Rotation around Y axis (radians)
 * @param {number} az - Rotation around Z axis (radians)
 * @param {number} lambda - Zoom / scale factor
 * @returns {Object} { m11, m12, m21, m22 }
 */
function getPerspectiveMatrix(ax, ay, az, lambda) {
  const cx = Math.cos(ax), sx = Math.sin(ax);
  const cy = Math.cos(ay), sy = Math.sin(ay);
  const cz = Math.cos(az), sz = Math.sin(az);

  // R = Rx * Ry * Rz   (very good for board viewing)
  const m11 = cy * cz;
  const m12 = -cy * sz;
  const m21 = sx * sy * cz + cx * sz;
  const m22 = -sx * sy * sz + cx * cz;

  return {
    m11: lambda * m11,
    m12: lambda * m12,
    m21: lambda * m21,
    m22: lambda * m22
  };
}


// Calculates the distance between two hex tiles in axial coordinates.
function hexDistance(q1, r1, q2, r2) {
  return (Math.abs(q1 - q2) + Math.abs(q1 + r1 - q2 - r2) + Math.abs(r1 - r2)) / 2;
}


// Calculates the distance between two hex tiles in cartesian coordinates.
function hexL2DistancePointy(q1, r1, q2, r2) {
  const h = Math.sqrt(3);
  const x1 = h * q1 + h/2 * r1;
  const y1 = 3/2 * r1;
  const x2 = h * q2 + h/2 * r2;
  const y2 = 3/2 * r2;
  return Math.hypot(x2 - x1, y2 - y1);
}


/**
 * Creates a seedable 2D Perlin noise function.
 * Returns a function noise(x, y) that outputs values in [-1, 1].
 */
function createNoise(seed = 42) {
  const perm = new Uint8Array(512);
  const p = new Uint8Array(256);
  for (let i = 0; i < 256; i++) p[i] = i;

  // Seedable Fisher-Yates shuffle
  let s = seed;
  for (let i = 255; i > 0; i--) {
    s = (s * 16807) % 2147483647;
    const j = s % (i + 1);
    [p[i], p[j]] = [p[j], p[i]];
  }
  for (let i = 0; i < 512; i++) perm[i] = p[i & 255];

  const fade = t => t * t * t * (t * (t * 6 - 15) + 10);
  const lerp = (a, b, t) => a + t * (b - a);
  const grad = (hash, x, y) => {
    const h = hash & 3;
    const u = h < 2 ? x : y;
    const v = h < 2 ? y : x;
    return ((h & 1) ? -u : u) + ((h & 2) ? -v : v);
  };

  return (x, y) => {
    const X = Math.floor(x) & 255;
    const Y = Math.floor(y) & 255;
    x -= Math.floor(x);
    y -= Math.floor(y);
    const u = fade(x);
    const v = fade(y);
    const A = perm[X] + Y;
    const B = perm[X + 1] + Y;
    return lerp(
      lerp(grad(perm[A], x, y), grad(perm[B], x - 1, y), u),
      lerp(grad(perm[A + 1], x, y - 1), grad(perm[B + 1], x - 1, y - 1), u),
      v
    );
  };
}
