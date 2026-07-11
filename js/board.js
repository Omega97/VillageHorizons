
// Random seed
const RANDOM_SEED = 42

// FoW (set to -1 to disable Fog of War completely and improve loading speed)
const FOW_RADIUS = -1;

// World generation hyperparameters
const BOARD_SIZE = 20  // (tiny=5, small=10, medium=20, large=40)
const noiseScale = 0.18;  // Lower = larger biomes (default = 0.18)
const woodsNoiseScale = 0.33; // Controls patch size of woods clusters (default = 0.33)
const falloffPower = 1.30;  // Higher = sharper island edges (default = 1.30)
const islandRadius = 1.40;  // Normalized island radius in [0, 1] (default = 1.40)

// Elevations
const mountainElevation = 0.62;  // default = 0.65
const woodsElevation = 0.30;  // default = 0.30
const oakElevation = 0.22;
const prairieElevation = 0.25;  // default = 0.25
const beachElevation = 0.20;  // default = 0.20
const deepSeaElevation = 0.10; // Tiles below this become Deep Sea (default = 0.10)

// Camera angles configuration
const CAMERA_AX = 0.9;  // (default = 0.9)
const CAMERA_AY = 0.0;  // (default = 0.0)
const CAMERA_AZ = 0.2;  // (default = 0.2) try also -0.2
const CAMERA_ZOOM = 0.64;  // Camera zoom (default = 0.64)

// Board Panning State
const boardPan = {
  x: 0, y: 0,
  isDragging: false,
  hasMoved: false,
  startX: 0, startY: 0
};


// ----------------------------------------------------------------


// Board - all the tiles that constitute the world terrain
class Board {
  constructor(seed = RANDOM_SEED) {
    this.tiles = new Map();
    this.structures = new Map();
    this.visibleRadius = FOW_RADIUS;
    this.noise = createNoise(seed);
    this.woodsNoise = createNoise(seed + 999); // Separate noise map for Woods clusters
    this.generateTerrain(BOARD_SIZE-1);
    this.setupStartingArea();
  }

  /** Procedurally generates island → archipelago → ocean */
  generateTerrain(maxRadius) {
    for (let q = -maxRadius; q <= maxRadius; q++) {
      for (let r = -maxRadius; r <= maxRadius; r++) {
        if (Math.abs(q + r) > maxRadius) continue;

        const dist = hexL2DistancePointy(q, r, 0, 0);
        const normalizedDist = dist / maxRadius / islandRadius;
        const falloff = Math.max(0, 1 - Math.pow(normalizedDist, falloffPower));

        // Primary elevation map
        const n = (this.noise(q * noiseScale, r * noiseScale) + 1) / 2;
        const elevation = n * falloff;

        // 1️⃣ Base terrain assignment
        let type = 'Deep Sea';
        if (elevation > mountainElevation) {
          type = 'Mountain';
        } else if (elevation > prairieElevation) {
          type = 'Prairie'; // Covers 0.25 → 0.65
        } else if (elevation > beachElevation) {
          type = 'Beach';
        } else if (elevation > deepSeaElevation) {
          type = 'Sea';
        }

        // 2️⃣ Forest generation (two types)
        // Woods can only spawn if elevation > threshold, noise map allows it, AND base tile is Prairie
        if (type === 'Prairie') {
          const wVal = (this.woodsNoise(q * woodsNoiseScale, r * woodsNoiseScale) + 1) / 2;

          if (elevation > woodsElevation && wVal > 0.5) {
            type = 'Woods';           // Dark Spruce forest (higher elevation)
          }
          else if (elevation > oakElevation && wVal > 0.45) {
            type = 'Oak';             // Lighter Oak forest (lower elevation)
          }
        }

        this.tiles.set(`${q},${r}`, { type, owned: false, visible: false });
      }
    }
  }

  /** Guarantees a safe, buildable starting zone & initial vision */
  setupStartingArea() {
    const startCoords = [[0, 0], ...HEX_DIRECTIONS];
    startCoords.forEach(([q, r]) => {
      const key = `${q},${r}`;
      const tile = this.tiles.get(key);
      if (tile) {
        tile.type = 'Prairie';
        tile.owned = true;
        tile.visible = true;
      }
    });

    // Reveal surrounding area
    this.revealRadius(0, 0, this.visibleRadius);

    // Place initial structures
    this.placeStructure(0, 0, 'House');
    this.placeStructure(0, -1, 'Field');
    this.placeStructure(1, -1, 'Field');
  }

  /** Claims a tile and reveals surrounding area */
  claimTile(q, r) {
    const key = `${q},${r}`;
    let tile = this.tiles.get(key);
    if (!tile) {
      tile = { type: 'Sea', owned: false, visible: false };
      this.tiles.set(key, tile);
    }
    tile.owned = true;

    // Only reveal if FoW is active
    if (this.visibleRadius >= 0) {
      this.revealRadius(q, r, this.visibleRadius);
    } else {
      tile.visible = true;
    }
  }

  /** Sets visible=true for all tiles within hex distance <= radius */
  revealRadius(cx, cy, radius) {
    // Special case: -1 means "reveal everything" (no fog of war)
    if (radius < 0) {
      for (const [key, tile] of this.tiles.entries()) {
        tile.visible = true;
      }
      return;
    }

    // Normal limited reveal
    for (let q = cx - radius; q <= cx + radius; q++) {
      for (let r = cy - radius; r <= cy + radius; r++) {
        if (hexDistance(cx, cy, q, r) <= radius) {
          const key = `${q},${r}`;
          let tile = this.tiles.get(key);
          if (!tile) {
            tile = { type: 'Sea', owned: false, visible: false };
            this.tiles.set(key, tile);
          }
          tile.visible = true;
        }
      }
    }
  }

  placeStructure(q, r, type) {
    const key = `${q},${r}`;
    this.structures.set(key, type);
    if (!this.tiles.has(key)) {
      this.tiles.set(key, { type: 'Prairie', owned: false, visible: false });
    }
  }

  getTile(q, r) {
    return this.tiles.get(`${q},${r}`);
  }

  removeStructure(q, r) {
    const key = `${q},${r}`;
    const had = this.structures.has(key);
    this.structures.delete(key);
    return had;
  }

  getStructuresOfType(type) {
    const result = [];
    for (const [key, structureType] of this.structures.entries()) {
      if (structureType === type) {
        const [q, r] = key.split(',').map(Number);
        result.push({ q, r, type: structureType });
      }
    }
    return result;
  }

  getOwnedTiles(filterFn = () => true) {
    const result = [];
    for (const [key, tile] of this.tiles.entries()) {
      if (!tile.owned || !filterFn(tile, key)) continue;
      const [q, r] = key.split(',').map(Number);
      result.push({ q, r, tile });
    }
    return result;
  }

  isBorderTile(q, r) {
    return getHexNeighbors(q, r).some(key => {
      const neighbor = this.tiles.get(key);
      return !neighbor || !neighbor.owned;
    });
  }

  getBorderOwnedTilesWithoutStructures() {
    return this.getOwnedTiles((tile, key) => {
      const [q, r] = key.split(',').map(Number);
      return !this.structures.has(key) && this.isBorderTile(q, r);
    });
  }

  burnTile(q, r) {
    const key = `${q},${r}`;
    const hadStructure = this.structures.delete(key);
    const tile = this.tiles.get(key);
    let terrainChanged = false;
    if (tile && (tile.type === 'Woods' || tile.type === 'Oak')) {
      tile.type = 'Prairie';
      terrainChanged = true;
    }
    return { q, r, hadStructure, terrainChanged };
  }

  unclaimTile(q, r) {
    const tile = this.tiles.get(`${q},${r}`);
    if (!tile) return false;
    tile.owned = false;
    return true;
  }
}


// Helper: Get axial neighbors of a hex
function getHexNeighbors(q, r) {
  return HEX_DIRECTIONS.map(([dq, dr]) => `${q + dq},${r + dr}`);
}

// 2D hex tiles board
function renderHexGrid(board, container) {
  container.innerHTML = '';
  const board_size = BOARD_SIZE;
  const s = board_size - 1;
  const tile_distance = 51;

  const halfW = 48.5; // Half of hex width (97px / 2)
  const halfH = 42;   // Half of hex height (84px / 2)

  // Use the viewport size, NOT the transformed board layer
  const viewport = document.getElementById('board-viewport');
  const centerX = viewport.clientWidth / 2;
  const cameraVerticalOffset = 45   // camera offset (default = 45)
  const centerY = viewport.clientHeight / 2 - cameraVerticalOffset;

  const { m11, m12, m21, m22 } = getPerspectiveMatrix(CAMERA_AX, CAMERA_AY, CAMERA_AZ, CAMERA_ZOOM);

  // Compute valid Expand targets if card is selected
  let expandTargets = new Set();
  if (selectedCard && selectedCard.name === 'Expand') {
    for (const [key, tile] of board.tiles.entries()) {
      if (tile.owned) {
        const [q, r] = key.split(',').map(Number);
        getHexNeighbors(q, r).forEach(nKey => {
          const nTile = board.tiles.get(nKey);
          if (nTile && !nTile.owned) expandTargets.add(nKey);
        });
      }
    }
  }

  // Compute valid Axe targets if card is selected
  let axeTargets = new Set();
  if (selectedCard && selectedCard.name === 'Axe') {
    for (const [key, tile] of board.tiles.entries()) {
      if (tile.owned && (tile.type === 'Woods' || tile.type === 'Oak')) {
        axeTargets.add(key);
      }
    }
  }

  for (let q = -s; q <= s; q++) {
    for (let r = -s; r <= s; r++) {
      if (Math.abs(r) > s || Math.abs(q) > s || Math.abs(q + r) > s) continue;

      const tile = board.getTile(q, r);
      const isVisible = tile && tile.visible;
      const key = `${q},${r}`;
      const hex = document.createElement('div');
      hex.className = 'hex';

      const terrainType = isVisible ? tile.type.toLowerCase().replace(/\s+/g, '-') : 'sea';
      hex.classList.add(terrainType);

      if (!isVisible) hex.classList.add('fogged');
      if (expandTargets.has(key)) hex.classList.add('expand-target');
      if (axeTargets.has(key)) hex.classList.add('axe-target'); // axe

      if (isVisible && board.structures.has(key)) {
        const structType = board.structures.get(key);
        hex.classList.add(`has-${structType.toLowerCase()}`);
        hex.classList.add('placed');
      }

      const pixel = hexToPixel(q, r, tile_distance);
      const transformedX = (m11 * pixel.x) + (m12 * pixel.y);
      const transformedY = (m21 * pixel.x) + (m22 * pixel.y);

      // Camera location
      hex.style.left = `${centerX + transformedX - halfW}px`;
      hex.style.top = `${centerY + transformedY - halfH}px`;

      hex.style.transform = `matrix(${m11}, ${m21}, ${m12}, ${m22}, 0, 0)`;
      hex.style.transformOrigin = 'center';
      hex.innerHTML = '';

      // Click handler
      hex.onclick = async () => {
        if (!isVisible) return;
        if (boardPan.hasMoved) return; // Ignore if we just panned

        updateTileInfoDisplay(q, r);

        // EXPAND CARD LOGIC
        if (selectedCard && selectedCard.name === 'Expand') {
          if (expandTargets.has(key)) {
            if (game.spendAP(CARD_TEMPLATES.Expand.ap)) {
              board.claimTile(q, r);
              const idx = game.deck.hand.indexOf('Expand');
              if (idx !== -1) game.deck.hand.splice(idx, 1);
              game.deck.discard.push('Expand');
              selectedCard = null;
              renderAll();
            } else {
              await showAlert("Not enough AP to expand!");
            }
          } else {
            await showAlert("⚠️ Can only expand to unowned tiles adjacent to your territory!");
          }
          return; // Stop here
        }

        // Structure placement
        if (typeof tryPlaceStructure === 'function') await tryPlaceStructure(q, r);
      };

      container.appendChild(hex);

      // Overlays (only render if tile is visible)
      if (isVisible) {
        // translate(-50%, -50%) handles centering, so we pass the EXACT center coordinates
        const iconCenterX = centerX + transformedX;
        const iconCenterY = centerY + transformedY;
        const iconTransform = `translate(-50%, -50%) scale(${CAMERA_ZOOM})`;

        if (terrainType === 'woods' || terrainType === 'oak') {
          const tree = document.createElement('div');
          tree.className = 'tile-icon tree-icon';

          // Use different icon for Oak
          if (terrainType === 'oak') {
            tree.classList.add('oak-icon');
          }

          tree.style.left = `${iconCenterX}px`;
          tree.style.top = `${iconCenterY}px`;
          tree.style.transform = iconTransform;
          container.appendChild(tree);
        }
        if (terrainType === 'mountain') {
          const mountain = document.createElement('div');
          mountain.className = 'tile-icon mount-icon';
          mountain.style.left = `${iconCenterX}px`;
          mountain.style.top = `${iconCenterY}px`;
          mountain.style.transform = iconTransform;
          container.appendChild(mountain);
        }
        if (board.structures.has(key)) {
          const structType = board.structures.get(key);
          const icon = document.createElement('div');
          icon.className = 'tile-icon';
          if (structType === 'House') icon.classList.add('house-icon');
          if (structType === 'Field') icon.classList.add('field-icon');
          icon.style.left = `${iconCenterX}px`;
          icon.style.top = `${iconCenterY}px`;
          icon.style.transform = iconTransform;
          container.appendChild(icon);
        }
      }

    }
  }
}


// Place structures on tiles
async function tryPlaceStructure(q, r) {
  if (!selectedCard) return;
  const cardName = selectedCard.name;
  const success = await game.playCard(cardName, q, r);

  if (success) {
    selectedCard = null;
    renderAll();
  } else {
    // Validation failed. playCard() already showed the specific error.
    selectedCard = null;
  }
}


// Panning
function initBoardPanning(container) {
  container.style.transform = 'translate3d(0, 0, 0)'; // Initialize GPU layer

  container.addEventListener('mousedown', (e) => {
    if (e.button !== 0) return;
    boardPan.isDragging = true;
    boardPan.hasMoved = false;
    boardPan.startX = e.clientX - boardPan.x;
    boardPan.startY = e.clientY - boardPan.y;
    e.preventDefault();
  });

  window.addEventListener('mousemove', (e) => {
    if (!boardPan.isDragging) return;
    const newX = e.clientX - boardPan.startX;
    const newY = e.clientY - boardPan.startY;

    if (Math.abs(newX - boardPan.x) > 2 || Math.abs(newY - boardPan.y) > 2) {
      boardPan.hasMoved = true;
      boardPan.x = newX;
      boardPan.y = newY;
      container.style.transform = `translate3d(${boardPan.x}px, ${boardPan.y}px, 0)`;
    }
  });

  window.addEventListener('mouseup', () => {
    boardPan.isDragging = false;
    boardPan.hasMoved = false;
  });
}
