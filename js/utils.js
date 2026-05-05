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
