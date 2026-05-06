class Board {
  constructor() {
    // Tiles
    this.tiles = new Map(); // position: key = "q,r" → tile
    // Structures
    this.structures = new Map();
    this.generateStartingIsland();
  }

  generateStartingIsland() {
    // Center house
    this.placeStructure(0, 0, 'House');
    // 6 surrounding tiles
    for (let i = 0; i < 6; i++) {
      const [dq, dr] = HEX_DIRECTIONS[i];
      this.tiles.set(`${dq},${dr}`, {type: i % 2 === 0 ? 'Prairie' : 'Woods'});
    }
    this.placeStructure(1, 0, 'Field'); // one starting field
  }

  placeStructure(q, r, type) {
    const key = `${q},${r}`;
    this.structures.set(key, type);
    if (!this.tiles.has(key)) this.tiles.set(key, {type: 'Prairie'});
  }

  getTile(q, r) {
    return this.tiles.get(`${q},${r}`);
  }
}

// 2D hex tiles board
function renderHexGrid(board, container) {
  container.innerHTML = '';
  const size = 40;
  // Dynamic centering prevents the map from being clipped or pushed off-screen
  const offsetX = container.clientWidth / 2;
  const offsetY = container.clientHeight / 2;

  for (let q = -4; q <= 4; q++) {
    for (let r = -4; r <= 4; r++) {
      const tile = board.getTile(q, r);
      if (!tile && Math.abs(q) + Math.abs(r) > 5) continue;

      const key = `${q},${r}`;
      const hex = document.createElement('div');
      hex.className = 'hex';

      const pixel = hexToPixel(q, r, size);
      hex.style.left = `${offsetX + pixel.x}px`;
      hex.style.top = `${offsetY + pixel.y}px`;

      let content = tile ? tile.type[0] : '?';
      if (board.structures.has(key)) {
        content += board.structures.get(key) === 'House' ? '🏠' : '🌾';
        hex.classList.add('placed');
      }
      hex.innerHTML = `<div class="label">${content}</div>`;
      hex.onclick = () => tryPlaceStructure(q, r);
      container.appendChild(hex);
    }
  }
}
