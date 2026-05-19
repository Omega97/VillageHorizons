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
 * @param {number} ay - Rotation around Y axis (radians)  ← NEW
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
