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

// 2D hex tiles board - NO FOG OF WAR
function renderHexGrid(board, container) {
  container.innerHTML = '';

  // Board size
  const board_size = 5;
  const s = board_size - 1;
  const tile_distance = 51;

  // Dynamic centering prevents the map from being clipped or pushed off-screen
  const offsetX = container.clientWidth / 2 - 50;
  const offsetY = container.clientHeight / 2 - 100; // Extra offset upwards

  for (let q = -s; q <= s; q++) {
    for (let r = -s; r <= s; r++) {

      // Make the map hexagonal
      if (Math.abs(r) > s || Math.abs(q) > s || Math.abs(q + r) > s) {
          continue;
        }

      const tile = board.getTile(q, r);
      const key = `${q},${r}`;
      const hex = document.createElement('div');
      hex.className = 'hex';

      // Apply terrain-specific CSS class (default to 'sea' for undefined tiles)
      const terrainType = tile ? tile.type.toLowerCase() : 'sea';
      hex.classList.add(terrainType);

      // ===== Matrix transformation =====
      const pixel = hexToPixel(q, r, tile_distance);

      // Define perspective matrix:
      const m11 = 1.0;
      const m12 = -0.10;
      const m21 = 0.06;
      const m22 = 0.7;

      // 1. Transform the 2D layout coordinate of the hex position
      const transformedX = (m11 * pixel.x) + (m12 * pixel.y);
      const transformedY = (m21 * pixel.x) + (m22 * pixel.y);

      // Apply coordinates to top-left positioning
      hex.style.left = `${offsetX + transformedX}px`;
      hex.style.top = `${offsetY + transformedY}px`;

      // 2. Deform the physical hex shape using the CSS transformation matrix
      // CSS matrix mapping order: matrix(m11, m21, m12, m22, translationX, translationY)
      hex.style.transform = `matrix(${m11}, ${m21}, ${m12}, ${m22}, 0, 0)`;
      hex.style.transformOrigin = 'center';

      // Show terrain letter or '~' for Sea/undefined
      let content = tile ? tile.type[0] : '~';
      if (board.structures.has(key)) {
        content += board.structures.get(key) === 'House' ? '🏠' : '🌾';
        hex.classList.add('placed');
      }
      hex.innerHTML = `<div class="label">${content}</div>`;

      // Tile info
      hex.onclick = () => {
        updateTileInfoDisplay(q, r);
        if (typeof tryPlaceStructure === 'function') {
           tryPlaceStructure(q, r);
        }
      };

      container.appendChild(hex);
    }
  }
}

// Place structures on tiles
function tryPlaceStructure(q, r) {
  // Check if a card was previously clicked
  if (!selectedCard) return;

  const cardName = selectedCard.name;
  const cardData = CARD_TEMPLATES[cardName];

  // 2. Click a tile & 3. Place the field on that tile
  // We use game.playCard which already handles AP costs and placement
  const success = game.playCard(cardName, q, r);

  if (success) {
    // 4. Discard the card (already handled by game.playCard internal logic )
    selectedCard = null; // Clear the selection
    renderAll();        // Refresh the UI to show the new structure
  } else {
    alert("Cannot place structure! Not enough AP or resources.");
    selectedCard = null;
  }
}
