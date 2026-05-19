class Board {
  constructor() {
    // Tiles
    this.tiles = new Map(); // position: key = "q,r" → tile
    // Structures
    this.structures = new Map();
    this.generateStartingIsland();
  }

  // World Generation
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

// Camera angles configuration (tweak these to adjust the POV)
const CAMERA_AX = 0.9;   // X-axis tilt
const CAMERA_AY = 0.;   // Y-axis tilt (0.0)
const CAMERA_AZ = -0.1;  // Z-axis rotation
const CAMERA_ZOOM = 1.; // Overall scale

// 2D hex tiles board
function renderHexGrid(board, container) {
  container.innerHTML = '';
  const board_size = 5;
  const s = board_size - 1;
  const tile_distance = 51;
  const offsetX = container.clientWidth / 2 - 50;
  const offsetY = container.clientHeight / 2 - 100;

  // 🔢 Compute perspective matrix ONCE per render
  const { m11, m12, m21, m22 } = getPerspectiveMatrix(CAMERA_AX, CAMERA_AY, CAMERA_AZ, CAMERA_ZOOM);

  for (let q = -s; q <= s; q++) {
    for (let r = -s; r <= s; r++) {
      if (Math.abs(r) > s || Math.abs(q) > s || Math.abs(q + r) > s) continue;

      const tile = board.getTile(q, r);
      const key = `${q},${r}`;
      const hex = document.createElement('div');
      hex.className = 'hex';

      const terrainType = tile ? tile.type.toLowerCase() : 'sea';
      hex.classList.add(terrainType);

      // Structure background override & border
      if (board.structures.has(key)) {
        const structType = board.structures.get(key);
        hex.classList.add(`has-${structType.toLowerCase()}`);
        hex.classList.add('placed');
      }

      const pixel = hexToPixel(q, r, tile_distance);
      const transformedX = (m11 * pixel.x) + (m12 * pixel.y);
      const transformedY = (m21 * pixel.x) + (m22 * pixel.y);

      // Position & skew the hex tile
      hex.style.left = `${offsetX + transformedX}px`;
      hex.style.top = `${offsetY + transformedY}px`;
      hex.style.transform = `matrix(${m11}, ${m21}, ${m12}, ${m22}, 0, 0)`;
      hex.style.transformOrigin = 'center';
      hex.innerHTML = '';

      // Click handler
      hex.onclick = () => {
        updateTileInfoDisplay(q, r);
        if (typeof tryPlaceStructure === 'function') tryPlaceStructure(q, r);
      };
      container.appendChild(hex);

      // 🌲 UPRIGHT TREE OVERLAY
      if (terrainType === 'woods') {
        const tree = document.createElement('div');
        tree.className = 'tile-icon tree-icon';
        tree.style.left = `${offsetX + transformedX + 48.5}px`;
        tree.style.top = `${offsetY + transformedY + 42}px`;
        container.appendChild(tree);
      }

      // 🏠🌾 UPRIGHT STRUCTURE OVERLAYS
      if (board.structures.has(key)) {
        const structType = board.structures.get(key);
        const icon = document.createElement('div');
        icon.className = 'tile-icon';
        if (structType === 'House') icon.classList.add('house-icon');
        if (structType === 'Field') icon.classList.add('field-icon');
        icon.style.left = `${offsetX + transformedX + 48.5}px`;
        icon.style.top = `${offsetY + transformedY + 42}px`;
        container.appendChild(icon);
      }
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
