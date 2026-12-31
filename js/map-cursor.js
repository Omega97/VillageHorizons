// ====================== MAP CURSOR ======================
// Move on the map with the arrow keys, to read what the tiles do or to choose the target of a card.

let mapCursor = null; // { q, r }

// Every key changes the coordinates [q, r] of the tile. The third direction of the hexagons changes both
const MAP_STEPS = {
  ArrowLeft: [-1, 0], ArrowRight: [1, 0],
  ArrowUp: [0, -1], ArrowDown: [0, 1],
  q: [-1, 1], e: [1, -1]
};

const MAP_MARGIN = { top: 40, bottom: 220, side: 90 }; // Pixels between the cursor and the edges of the map

function updateMapCursor() {
  document.getElementById('board-viewport').classList.toggle('is-choosing-tile', selectedCard !== null || mapCursor !== null); // No tilt-shift
  document.querySelectorAll('.map-cursor').forEach(el => el.classList.remove('map-cursor'));
  if (mapCursor) boardView.tiles.get(`${mapCursor.q},${mapCursor.r}`).hex.classList.add('map-cursor');
  updateTargeting();
}

function closeMapCursor() {
  mapCursor = null;
  updateMapCursor();
}

/** Position on the map of the visible tiles among the given ones: [{ q, r, x, y }] */
function getVisibleTiles(keys) {
  return [...keys]
    .filter(key => boardView.tiles.has(key) && game.board.tiles.get(key)?.visible)
    .map(key => {
      const [q, r] = key.split(',').map(Number);
      const { x, y } = boardView.tiles.get(key);
      return { q, r, x, y };
    });
}

function placeMapCursor(q, r) {
  mapCursor = { q, r };
  updateTileInfoDisplay(q, r);
  updateMapCursor();
  keepTileInView(`${q},${r}`);
}

/** Start from the last tile that was looked at (or the village). With a card: from the closest valid target */
function openMapCursor() {
  const start = boardView.tiles.get(infoTile ? `${infoTile.q},${infoTile.r}` : '0,0');
  const distance = tile => Math.hypot(tile.x - start.x, tile.y - start.y);
  const tiles = getVisibleTiles(selectedCard ? getValidTargets(game.board) : boardView.tiles.keys());
  if (tiles.length === 0) return;
  const { q, r } = tiles.reduce((best, tile) => (distance(tile) < distance(best) ? tile : best));
  placeMapCursor(q, r);
}

/** Move by one step on the grid, along one of the three directions of the hexagons */
function moveMapCursor(dq, dr) {
  const q = mapCursor.q + dq;
  const r = mapCursor.r + dr;
  if (boardView.tiles.has(`${q},${r}`) && game.board.getTile(q, r)?.visible) placeMapCursor(q, r);
}

/** Pan the map if a tile is too close to the edges, or behind the hand */
function keepTileInView(key) {
  const view = document.getElementById('board-viewport').getBoundingClientRect();
  const { x, y } = getCenter(boardView.tiles.get(key).hex);
  const left = view.left + MAP_MARGIN.side, right = view.right - MAP_MARGIN.side;
  const top = view.top + MAP_MARGIN.top, bottom = view.bottom - MAP_MARGIN.bottom;
  const dx = Math.max(0, left - x) + Math.min(0, right - x);
  const dy = Math.max(0, top - y) + Math.min(0, bottom - y);
  if (dx !== 0 || dy !== 0) dragBoard(x, y, x + dx, y + dy);
}

/** Handle a key while the map is in use. Returns false if the key is not for the map */
function handleMapKey(key) {
  const step = MAP_STEPS[key.length === 1 ? key.toLowerCase() : key];
  if (!selectedCard && !mapCursor) {
    if (key !== 'ArrowUp') return false;
    openMapCursor(); // Up goes from the hand to the map
    return true;
  }

  if (step) {
    if (mapCursor) moveMapCursor(...step);
    else openMapCursor();
  } else if (key === ' ' || key === 'Enter') {
    if (!mapCursor) {
      openMapCursor();
    } else if (selectedCard && !getValidTargets(game.board).has(`${mapCursor.q},${mapCursor.r}`)) {
      shakeTile(`${mapCursor.q},${mapCursor.r}`, 300); // Not a valid target: nothing happens
    } else {
      const { q, r } = mapCursor;
      closeMapCursor();
      playSelectedCardOn(q, r).then(() => { // Without a card, this only goes back to the hand
        if (selectedCard?.bridgeKey) openMapCursor(); // A bridge can need a second tile
      });
    }
  } else if (key === 'Escape') {
    const position = getSelectedPosition();
    deselectCard(); // Back to the hand, on the same card
    keyboardIndex = position;
    updateHandSelection();
  } else {
    return false;
  }
  return true;
}
