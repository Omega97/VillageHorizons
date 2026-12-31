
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
const CAMERA_FOV = 28;  // Only in 3D: degrees from the bottom to the top of the screen. Higher = stronger perspective (default = 28)

// Board Panning State
const boardPan = {
  x: 0, y: 0, zoom: 1,
  is3D: false, // Whether three.js draws the board: see board3d/main.js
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
    this.bridges = new Map(); // "q,r" -> direction of the bridge: index in HEX_DIRECTIONS (0, 1 or 2)
    this.visibleRadius = FOW_RADIUS;
    this.noise = createNoise(seed);
    this.woodsNoise = createNoise(seed + 999); // Separate noise map for Woods clusters
    this.generateTerrain(BOARD_SIZE-1);
    this.setupStartingArea();
    this.islands = this.findIslands();
  }

  isLand(key) {
    const tile = this.tiles.get(key);
    return Boolean(tile) && tile.type !== 'Sea' && tile.type !== 'Deep Sea';
  }

  /** Water next to land: the only water that can be claimed */
  isCoast(q, r) {
    return !this.isLand(`${q},${r}`) && getHexNeighbors(q, r).some(key => this.isLand(key));
  }

  /** Number of the island of each land tile: "q,r" -> number */
  findIslands() {
    const islands = new Map();
    let count = 0;
    for (const start of this.tiles.keys()) {
      if (!this.isLand(start) || islands.has(start)) continue;
      const toVisit = [start];
      islands.set(start, count);
      while (toVisit.length > 0) {
        for (const key of getHexNeighbors(...toVisit.pop().split(',').map(Number))) {
          if (!this.isLand(key) || islands.has(key)) continue;
          islands.set(key, count);
          toVisit.push(key);
        }
      }
      count++;
    }
    return islands;
  }

  /** Numbers of the islands that can be reached from the village, by land or through the bridges */
  getReachableIslands() {
    const reachable = new Set([this.islands.get('0,0')]);
    let size;
    do { // A bridge can lead to another bridge
      size = reachable.size;
      for (const [key, direction] of this.bridges) {
        const ends = getOppositeTiles(key, direction).map(end => this.islands.get(end));
        if (ends.some(island => reachable.has(island))) ends.forEach(island => reachable.add(island));
      }
    } while (reachable.size > size);
    return reachable;
  }

  /** Where a bridge can go: water between two opposite land tiles, at least one of them owned. "q,r" -> [directions] */
  getBridgeSites() {
    const sites = new Map();
    for (const [land, tile] of this.tiles) {
      if (!tile.owned || !this.isLand(land)) continue;
      getHexNeighbors(...land.split(',').map(Number)).forEach((key, i) => {
        const direction = i % 3; // The last three directions are the opposite of the first three
        if (!this.tiles.has(key) || this.isLand(key) || this.structures.has(key)) return;
        if (!getOppositeTiles(key, direction).every(end => this.isLand(end))) return;
        const directions = sites.get(key) || [];
        if (!directions.includes(direction)) sites.set(key, [...directions, direction]);
      });
    }
    return sites;
  }

  /** The tile of the bridge becomes part of the territory, so that Expand can go on from there */
  placeBridge(q, r, direction) {
    this.placeStructure(q, r, 'Bridge');
    this.bridges.set(`${q},${r}`, direction);
    this.claimTile(q, r);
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
    this.bridges.delete(key);
    return had;
  }

  getStructuresOfType(...types) {
    const result = [];
    for (const [key, structureType] of this.structures.entries()) {
      if (types.includes(structureType)) {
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
/** The two tiles on the opposite sides of a tile, along a direction (0, 1 or 2) */
function getOppositeTiles(key, direction) {
  const neighbors = getHexNeighbors(...key.split(',').map(Number));
  return [neighbors[direction], neighbors[direction + 3]];
}

function getValidTargets(board, cardName = selectedCard?.name) {
  const targets = new Set();
  if (!TARGET_CARDS.includes(cardName)) return targets;
  if (cardName === 'Bridge') {
    const sites = board.getBridgeSites();
    if (!selectedCard?.bridgeKey) return new Set(sites.keys());
    // The tile is chosen, but the bridge could go in more than one direction: choose one of its ends
    return new Set(sites.get(selectedCard.bridgeKey).flatMap(direction => getOppositeTiles(selectedCard.bridgeKey, direction)));
  }
  const reachable = cardName === 'Expand' ? board.getReachableIslands() : null;

  for (const [key, tile] of board.tiles) {
    if (!tile.owned) continue;
    if (cardName === 'Axe') {
      if (tile.type === 'Woods' || tile.type === 'Oak') targets.add(key);
    } else if (STRUCTURES.includes(cardName)) {
      if (tile.type === 'Prairie' && !board.structures.has(key)) targets.add(key);
    } else {
      const [q, r] = key.split(',').map(Number);
      getHexNeighbors(q, r).forEach(nKey => {
        const nTile = board.tiles.get(nKey);
        if (!nTile || nTile.owned) return;
        // Other islands need a bridge, and the open sea cannot be claimed
        const canClaim = board.isLand(nKey) ? reachable.has(board.islands.get(nKey)) : board.isCoast(...nKey.split(',').map(Number));
        if (canClaim) targets.add(nKey);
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
    if (structure === 'Bridge') icons.push(`${icons.pop()} bridge-${board.bridges.get(key)}`);
  }
  return { classes, iconClasses: icons.join('|') };
}

/** Replace the icons of a tile */
/** The picture of the bridge is vertical: turn it along its direction, then project it on the board */
function getBridgeTransform(direction) {
  const { m11, m12, m21, m22 } = getPerspectiveMatrix(CAMERA_AX, CAMERA_AY, CAMERA_AZ, CAMERA_ZOOM);
  return `matrix(${m11}, ${m21}, ${m12}, ${m22}, 0, 0) rotate(${[-60, 0, 60][direction]}deg)`;
}

function updateTileIcons(view, iconClasses) {
  view.icons.forEach(icon => icon.remove());
  view.icons = iconClasses.split('|').filter(Boolean).map(className => {
    const icon = document.createElement('div');
    icon.className = className;
    // translate(-50%, -50%) handles centering, so we pass the exact center coordinates
    icon.style.left = view.iconLeft;
    icon.style.top = view.iconTop;
    // Icons stand upright, but a bridge lies on the board like the tiles. shape: used also by jiggleTile
    const bridge = className.match(/bridge-(\d)/);
    icon.dataset.shape = bridge ? getBridgeTransform(Number(bridge[1])) : `scale(${CAMERA_ZOOM})`;
    icon.style.transform = `translate(-50%, -50%) ${icon.dataset.shape}`;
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
  const isBuilding = STRUCTURES.includes(selectedCard.name) || selectedCard.name === 'Bridge';
  await applySelectedCard(q, r);
  if (game.ap === before.ap) return; // The card was not played
  animateChanges(before, getCenter(boardView.tiles.get(`${q},${r}`).hex), isBuilding ? 'build' : 'play');
  jiggleTile(`${q},${r}`);
}

async function applySelectedCard(q, r) {
  const board = game.board;

  // EXPAND CARD LOGIC
  if (selectedCard && selectedCard.name === 'Expand') {
    if (!getValidTargets(board).has(`${q},${r}`)) {
      await showAlert("⚠️ Can only expand to tiles next to your territory: land of this island, or water next to land!");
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

  if (selectedCard.name === 'Bridge') {
    await applyBridge(`${q},${r}`);
    return;
  }

  // Structure placement
  await tryPlaceStructure(q, r);
}


/** The first tile is where the bridge goes. If it has more than one possible direction, the second is one of its ends */
async function applyBridge(key) {
  const { bridgeKey } = selectedCard;
  if (!getValidTargets(game.board).has(key)) {
    await showAlert(bridgeKey
      ? '⚠️ Choose one of the bright tiles, to decide where the bridge goes!'
      : '⚠️ A Bridge goes on water, between your land and more land on the opposite side!');
    return;
  }

  let directions = game.board.getBridgeSites().get(bridgeKey || key);
  if (bridgeKey) directions = directions.filter(direction => getOppositeTiles(bridgeKey, direction).includes(key));
  if (directions.length > 1) {
    selectedCard.bridgeKey = key;
    showCardInfo('Bridge');
    renderBoard();
    return;
  }
  const [q, r] = (bridgeKey || key).split(',').map(Number);
  await tryPlaceStructure(q, r, directions[0]);
}

// Place structures on tiles
async function tryPlaceStructure(q, r, direction = null) {
  if (!selectedCard) return;
  const cardName = selectedCard.name;
  const success = await game.playCard(cardName, q, r, direction);

  if (success) {
    selectedCard = null;
    moveSelectionAfterUse();
    renderAll();
  } else {
    // Validation failed. playCard() already showed the specific error.
    deselectCard();
  }
}


// ----- Perspective -----
// In 3D, what is farther looks smaller. boardPan and the positions of the tiles are "flat": as if there was no perspective.
// Measured from the middle of the board, a flat point (x, y) is drawn at (x, y) / (1 - tilt * y).

/** Distance of the camera, in pixels */
function getFocalLength(height) {
  return height / 2 / Math.tan(CAMERA_FOV * Math.PI / 360);
}

function getBoardTilt() {
  if (!boardPan.is3D) return 0;
  return 1 / Math.tan(Math.PI / 2 - CAMERA_AX) / getFocalLength(document.getElementById('board-viewport').clientHeight || 1);
}

/** Flat position of a point of the screen */
function flattenPoint(x, y) {
  const view = document.getElementById('board-viewport').getBoundingClientRect();
  const dx = x - view.left - view.width / 2;
  const dy = y - view.top - view.height / 2 + CAMERA_VERTICAL_OFFSET;
  const depth = 1 + getBoardTilt() * dy;
  return { x: dx / depth, y: dy / depth };
}

/** Move the map so that what is at the first point of the screen goes to the second one */
function dragBoard(fromX, fromY, toX, toY) {
  const from = flattenPoint(fromX, fromY);
  const to = flattenPoint(toX, toY);
  setBoardPan(boardPan.x + to.x - from.x, boardPan.y + to.y - from.y);
}

/** Show the board in 3D, or the one made of HTML. In 3D, the latter is invisible but still receives the clicks */
function setBoard3D(is3D) {
  boardPan.is3D = is3D;
  document.getElementById('board-viewport').classList.toggle('is-3d', is3D);
  setBoardPan(boardPan.x, boardPan.y);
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
  document.getElementById('board').style.transform =
    `matrix3d(1, 0, 0, 0, 0, 1, 0, ${-getBoardTilt()}, 0, 0, 1, 0, 0, 0, 0, 1) translate(${boardPan.x}px, ${boardPan.y}px) scale(${zoom})`;
  if (selectedCard) updateTargeting();
}

/** Zoom around a point of the screen, which stays where it is */
function zoomBoard(factor, x, y) {
  const board = document.getElementById('board');
  const zoom = Math.min(Math.max(boardPan.zoom * factor, ZOOM_MIN), ZOOM_MAX);
  const change = zoom / boardPan.zoom;
  if (change === 1) return;
  const point = flattenPoint(x, y);
  boardPan.zoom = zoom;

  // While zooming, the browser stretches the picture it already has. Once done, it draws a sharp one
  board.style.willChange = 'transform';
  clearTimeout(boardPan.sharpenTimer);
  boardPan.sharpenTimer = setTimeout(() => { board.style.willChange = ''; }, 200);

  setBoardPan(boardPan.x + (point.x - boardPan.x) * (1 - change), boardPan.y + (point.y - boardPan.y) * (1 - change));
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
      dragBoard(last.x, last.y, e.clientX, e.clientY);
      return;
    }
    // Two fingers: follow the point in the middle, and zoom by how much they move apart
    const before = Math.hypot(last.x - other.x, last.y - other.y);
    const after = Math.hypot(e.clientX - other.x, e.clientY - other.y);
    const middle = { x: (e.clientX + other.x) / 2, y: (e.clientY + other.y) / 2 };
    dragBoard(middle.x - dx / 2, middle.y - dy / 2, middle.x, middle.y);
    if (before > 0 && after > 0) zoomBoard(after / before, middle.x, middle.y);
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
