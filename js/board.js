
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
  x: 0, y: 0, zoom: 1,
  hasMoved: false, // Whether the map moved since the button (or the finger) went down
  sharpenTimer: null
};
const ZOOM_MIN = 0.5; // (default = 0.5)
const ZOOM_MAX = 2.5; // (default = 2.5)
const TOUCH_THRESHOLD = 10; // Like PAN_THRESHOLD, but fingers are less precise
const PAN_THRESHOLD = 5; // Pixels the mouse must move before a click becomes a drag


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

// ----------------------------------------------------------------
// Board rendering: the tiles are built once, then only the ones that changed are updated.

const TILE_DISTANCE = 51;
const HEX_HALF_W = 48.5; // Half of hex width (97px / 2)
const HEX_HALF_H = 42;   // Half of hex height (84px / 2)
const CAMERA_VERTICAL_OFFSET = 45; // (default = 45)

// The board currently on screen. tiles: "q,r" -> { hex, icons, x, y, iconLeft, iconTop, classes, iconClasses }
// border: SVG path of the line around the territory
const boardView = { board: null, tiles: new Map(), border: null };

/** Tiles a card can target (by default, the selected card) */
function getValidTargets(board, cardName = selectedCard?.name) {
  const targets = new Set();
  if (!TARGET_CARDS.includes(cardName)) return targets;

  for (const [key, tile] of board.tiles) {
    if (!tile.owned) continue;
    if (cardName === 'Axe') {
      if (tile.type === 'Woods' || tile.type === 'Oak') targets.add(key);
    } else if (cardName === 'House' || cardName === 'Field') {
      if (tile.type === 'Prairie' && !board.structures.has(key)) targets.add(key);
    } else {
      const [q, r] = key.split(',').map(Number);
      getHexNeighbors(q, r).forEach(nKey => {
        const nTile = board.tiles.get(nKey);
        if (nTile && !nTile.owned) targets.add(nKey);
      });
    }
  }
  return targets;
}

/** Create one element per tile. Coordinates are relative to the center of the board. */
function buildHexGrid(board, container) {
  const s = BOARD_SIZE - 1;
  const { m11, m12, m21, m22 } = getPerspectiveMatrix(CAMERA_AX, CAMERA_AY, CAMERA_AZ, CAMERA_ZOOM);
  const fragment = document.createDocumentFragment();

  boardView.board = board;
  boardView.tiles.clear();

  for (let q = -s; q <= s; q++) {
    for (let r = -s; r <= s; r++) {
      if (Math.abs(q + r) > s) continue;

      const pixel = hexToPixel(q, r, TILE_DISTANCE);
      const x = (m11 * pixel.x) + (m12 * pixel.y);
      const y = (m21 * pixel.x) + (m22 * pixel.y);

      const hex = document.createElement('div');
      hex.dataset.q = q;
      hex.dataset.r = r;
      hex.style.left = `${x - HEX_HALF_W}px`;
      hex.style.top = `${y - HEX_HALF_H}px`;
      hex.style.transform = `matrix(${m11}, ${m21}, ${m12}, ${m22}, 0, 0)`;
      hex.style.transformOrigin = 'center';
      fragment.appendChild(hex);

      boardView.tiles.set(`${q},${r}`, {
        hex, icons: [], x, y, iconLeft: `${x}px`, iconTop: `${y}px`, classes: '', iconClasses: ''
      });
    }
  }

  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.id = 'territory';
  boardView.border = document.createElementNS('http://www.w3.org/2000/svg', 'path');
  svg.appendChild(boardView.border);
  fragment.appendChild(svg);

  container.replaceChildren(fragment);
  container.onclick = onBoardClick; // One handler for all the tiles
}

/** Draw a line along the sides between an owned tile and one that is not owned */
function renderTerritory(board) {
  const { m11, m12, m21, m22 } = getPerspectiveMatrix(CAMERA_AX, CAMERA_AY, CAMERA_AZ, CAMERA_ZOOM);
  const corners = [0, 1, 2, 3, 4, 5].map(i => {
    const x = TILE_DISTANCE * Math.cos(i * Math.PI / 3);
    const y = TILE_DISTANCE * Math.sin(i * Math.PI / 3);
    return [m11 * x + m12 * y, m21 * x + m22 * y];
  });

  let path = '';
  for (const { q, r } of board.getOwnedTiles()) {
    const view = boardView.tiles.get(`${q},${r}`);
    if (!view) continue;
    getHexNeighbors(q, r).forEach((key, i) => { // Side i of the hexagon faces HEX_DIRECTIONS[i]
      if (board.tiles.get(key)?.owned) return;
      const [x1, y1] = corners[i];
      const [x2, y2] = corners[(i + 1) % 6];
      path += `M${(view.x + x1).toFixed(1)} ${(view.y + y1).toFixed(1)}L${(view.x + x2).toFixed(1)} ${(view.y + y2).toFixed(1)}`;
    });
  }
  boardView.border.setAttribute('d', path);
}

/** CSS classes of a tile, and of the icons on top of it (separated by "|") */
function getTileAppearance(board, key, targetingClass) {
  const tile = board.tiles.get(key);
  if (!tile || !tile.visible) {
    return { classes: `hex sea fogged${targetingClass}`, iconClasses: '' };
  }

  const terrain = tile.type.toLowerCase().replace(/\s+/g, '-');
  let classes = `hex ${terrain}${targetingClass}`;
  const icons = [];
  if (terrain === 'woods') icons.push('tile-icon tree-icon');
  if (terrain === 'oak') icons.push('tile-icon tree-icon oak-icon');
  if (terrain === 'mountain') icons.push('tile-icon mount-icon');

  const structure = board.structures.get(key);
  if (structure) {
    classes += ` has-${structure.toLowerCase()} placed`;
    icons.push(`tile-icon ${structure.toLowerCase()}-icon`);
  }
  return { classes, iconClasses: icons.join('|') };
}

/** Replace the icons of a tile */
function updateTileIcons(view, iconClasses) {
  view.icons.forEach(icon => icon.remove());
  view.icons = iconClasses.split('|').filter(Boolean).map(className => {
    const icon = document.createElement('div');
    icon.className = className;
    // translate(-50%, -50%) handles centering, so we pass the exact center coordinates
    icon.style.left = view.iconLeft;
    icon.style.top = view.iconTop;
    icon.style.transform = `translate(-50%, -50%) scale(${CAMERA_ZOOM})`;
    return icon;
  });
  view.hex.after(...view.icons);
}

// 2D hex tiles board
function renderHexGrid(board, container) {
  if (boardView.board !== board) buildHexGrid(board, container);

  // Center on the viewport, NOT on the transformed board layer
  const viewport = document.getElementById('board-viewport');
  container.style.left = `${viewport.clientWidth / 2}px`;
  container.style.top = `${viewport.clientHeight / 2 - CAMERA_VERTICAL_OFFSET}px`;

  // While a card with a target is selected: mark the valid targets, dim all the other tiles
  const isTargeting = selectedCard !== null;
  const targets = getValidTargets(board);
  const getTargetingClass = key => {
    if (!isTargeting) return '';
    if (targets.has(key)) return ` ${selectedCard.name.toLowerCase()}-target`;
    return board.tiles.get(key)?.owned ? ' dimmed' : ' dimmed-more';
  };

  for (const [key, view] of boardView.tiles) {
    const { classes, iconClasses } = getTileAppearance(board, key, getTargetingClass(key));
    if (view.classes !== classes) {
      view.hex.className = classes;
      view.classes = classes;
    }
    if (view.iconClasses !== iconClasses) {
      updateTileIcons(view, iconClasses);
      view.iconClasses = iconClasses;
    }
  }
  renderTerritory(board);
  updateMapCursor();
}

async function onBoardClick(e) {
  const hex = e.target.closest('.hex');
  if (!hex || boardPan.hasMoved) return; // Ignore if we just panned

  const q = Number(hex.dataset.q);
  const r = Number(hex.dataset.r);
  const board = game.board;
  const tile = board.getTile(q, r);
  if (!tile || !tile.visible) return;

  updateTileInfoDisplay(q, r);
  if (selectedCard) await playSelectedCardOn(q, r);
  else jiggleTile(`${q},${r}`);
}

/** Play the selected card (if any) on a tile */
async function playSelectedCardOn(q, r) {
  if (!selectedCard) return;
  const before = takeSnapshot();
  await applySelectedCard(q, r);
  if (game.ap === before.ap) return; // The card was not played
  animateChanges(before, getCenter(boardView.tiles.get(`${q},${r}`).hex));
  jiggleTile(`${q},${r}`);
}

async function applySelectedCard(q, r) {
  const board = game.board;

  // EXPAND CARD LOGIC
  if (selectedCard && selectedCard.name === 'Expand') {
    if (!getValidTargets(board).has(`${q},${r}`)) {
      await showAlert("⚠️ Can only expand to unowned tiles adjacent to your territory!");
    } else if (!game.spendAP(CARD_TEMPLATES.Expand.ap)) {
      await showAlert("Not enough AP to expand!");
    } else {
      board.claimTile(q, r);
      const idx = game.deck.hand.indexOf('Expand');
      if (idx !== -1) game.deck.hand.splice(idx, 1);
      game.deck.discard.push('Expand');
      selectedCard = null;
      moveSelectionAfterUse();
      renderAll();
    }
    return; // Stop here
  }

  // Structure placement
  await tryPlaceStructure(q, r);
}


// Place structures on tiles
async function tryPlaceStructure(q, r) {
  if (!selectedCard) return;
  const cardName = selectedCard.name;
  const success = await game.playCard(cardName, q, r);

  if (success) {
    selectedCard = null;
    moveSelectionAfterUse();
    renderAll();
  } else {
    // Validation failed. playCard() already showed the specific error.
    deselectCard();
  }
}


/** Move the map. There is always a tile in the middle of the screen, so the map cannot get lost */
function setBoardPan(x, y) {
  const { zoom } = boardPan;

  // Coordinates (q, r) of the point in the middle, and its distance from the center in tiles. See hexToPixel
  const { m11, m12, m21, m22 } = getPerspectiveMatrix(CAMERA_AX, CAMERA_AY, CAMERA_AZ, CAMERA_ZOOM);
  const scale = -1 / (zoom * TILE_DISTANCE * (m11 * m22 - m12 * m21));
  const q = scale * (m22 * x - m12 * y) / 1.5;
  const r = scale * (m11 * y - m21 * x) / Math.sqrt(3) - q / 2;
  const excess = Math.max(1, hexDistance(0, 0, q, r) / (BOARD_SIZE - 1));

  boardPan.x = x / excess;
  boardPan.y = y / excess;
  document.getElementById('board').style.transform = `translate3d(${boardPan.x}px, ${boardPan.y}px, 0) scale(${zoom})`;
}

/** Zoom around a point of the screen, which stays where it is */
function zoomBoard(factor, x, y) {
  const board = document.getElementById('board');
  const zoom = Math.min(Math.max(boardPan.zoom * factor, ZOOM_MIN), ZOOM_MAX);
  const change = zoom / boardPan.zoom;
  if (change === 1) return;
  const origin = board.getBoundingClientRect();
  boardPan.zoom = zoom;

  // While zooming, the browser stretches the picture it already has. Once done, it draws a sharp one
  board.style.willChange = 'transform';
  clearTimeout(boardPan.sharpenTimer);
  boardPan.sharpenTimer = setTimeout(() => { board.style.willChange = ''; }, 200);

  setBoardPan(boardPan.x + (x - origin.left) * (1 - change), boardPan.y + (y - origin.top) * (1 - change));
}

/** Drag the map with the mouse or a finger. Zoom with the wheel or two fingers */
function initBoardPanning(viewport) {
  const pointers = new Map(); // Buttons and fingers that are down on the map: id -> { x, y }

  viewport.addEventListener('pointerdown', (e) => {
    if (e.button !== 0) return;
    pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    boardPan.hasMoved = pointers.size > 1; // Two fingers never count as a click
  });

  window.addEventListener('pointermove', (e) => {
    const last = pointers.get(e.pointerId);
    if (!last) return;
    if (!(e.buttons & 1)) { // Released outside of the window
      pointers.delete(e.pointerId);
      return;
    }
    const dx = e.clientX - last.x;
    const dy = e.clientY - last.y;
    const threshold = e.pointerType === 'mouse' ? PAN_THRESHOLD : TOUCH_THRESHOLD;
    if (!boardPan.hasMoved && Math.hypot(dx, dy) < threshold) return;
    boardPan.hasMoved = true;
    pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });

    const other = [...pointers].find(([id]) => id !== e.pointerId)?.[1];
    if (!other) {
      setBoardPan(boardPan.x + dx, boardPan.y + dy);
      return;
    }
    // Two fingers: follow the point in the middle, and zoom by how much they move apart
    const before = Math.hypot(last.x - other.x, last.y - other.y);
    const after = Math.hypot(e.clientX - other.x, e.clientY - other.y);
    setBoardPan(boardPan.x + dx / 2, boardPan.y + dy / 2);
    if (before > 0 && after > 0) zoomBoard(after / before, (e.clientX + other.x) / 2, (e.clientY + other.y) / 2);
  });

  // Keep hasMoved: the click event comes after this one, and must be ignored after a drag.
  // The next pointerdown resets it.
  for (const type of ['pointerup', 'pointercancel']) {
    window.addEventListener(type, (e) => pointers.delete(e.pointerId));
  }

  viewport.addEventListener('wheel', (e) => {
    e.preventDefault(); // Do not zoom the page (trackpads)
    const pixels = e.deltaMode === 0 ? e.deltaY : e.deltaY * 33; // Some browsers count in lines
    zoomBoard(Math.exp(-pixels * (e.ctrlKey ? 0.01 : 0.0015)), e.clientX, e.clientY);
  }, { passive: false });
}
