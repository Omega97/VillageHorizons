// ====================== CHOOSING A TILE ======================
// While a card needs a tile: an arrow from the card to the tile, and a preview of the building with what it would give.

let mouseOnBoard = null; // Where the mouse is on the map: { x, y, key }. key: the tile, if any

window.addEventListener('pointermove', (e) => {
  if (e.pointerType !== 'mouse') return;
  const isOnBoard = e.target instanceof Element && e.target.closest('#board-viewport');
  const hex = isOnBoard && e.target.closest('.hex');
  mouseOnBoard = isOnBoard ? { x: e.clientX, y: e.clientY, key: hex ? `${hex.dataset.q},${hex.dataset.r}` : null } : null;
  if (selectedCard) updateTargeting();
});

/** Tile that the player is pointing at, while dragging, with the keyboard or with the mouse */
function getPointedKey() {
  if (cardDrag?.ghost) return cardDrag.hoveredHex ? `${cardDrag.hoveredHex.dataset.q},${cardDrag.hoveredHex.dataset.r}` : null;
  if (mapCursor) return `${mapCursor.q},${mapCursor.r}`;
  return mouseOnBoard?.key || null;
}

/** Called when the card, the pointed tile or the map change */
function updateTargeting() {
  const key = selectedCard ? getPointedKey() : null;
  const hex = key && boardView.tiles.get(key)?.hex;
  const isValid = Boolean(hex) && hex.classList.contains(`${selectedCard.name.toLowerCase()}-target`); // See renderHexGrid
  updateTargetArrow(hex, isValid);
  updateTilePreview(isValid ? key : null);
}

// ===== Arrow =====
const ARROW_GAP = 22; // Pixels between the tip and the center of a valid tile, so that the preview can be seen (default = 22)

function updateTargetArrow(hex, isValid) {
  const svg = document.getElementById('target-arrow');
  let end = null;
  if (selectedCard && !cardDrag?.ghost) end = (mapCursor || isValid) && hex ? getCenter(hex) : mouseOnBoard;
  if (end && isValid) end = { x: end.x, y: end.y + ARROW_GAP * boardPan.zoom };
  const card = selectedCard && document.getElementById('hand').children[game.deck.hand.length - 1 - selectedCard.index];
  svg.toggleAttribute('hidden', !end || !card);
  if (!end || !card) return;

  const rect = card.getBoundingClientRect();
  const start = { x: rect.left + rect.width / 2, y: rect.top };
  const bend = { x: start.x, y: end.y - Math.abs(start.y - end.y) * 0.15 }; // It leaves the card upwards
  const angle = Math.atan2(end.y - bend.y, end.x - bend.x);
  const tip = side => `${end.x - 16 * Math.cos(angle + side * 0.5)} ${end.y - 16 * Math.sin(angle + side * 0.5)}`;
  svg.firstElementChild.setAttribute('d', `M${start.x} ${start.y}Q${bend.x} ${bend.y} ${end.x} ${end.y}M${tip(1)}L${end.x} ${end.y}L${tip(-1)}`);
  svg.classList.toggle('is-valid', isValid);
}

// ===== Preview =====
let previewKey = null; // "card tile" on screen now

function updateTilePreview(key) {
  const isBuilding = key && !selectedCard.bridgeKey && (STRUCTURES.includes(selectedCard.name) || selectedCard.name === 'Bridge');
  const newKey = isBuilding ? `${selectedCard.name} ${key}` : null;
  if (newKey === previewKey) return;
  previewKey = newKey;
  document.querySelectorAll('.tile-preview').forEach(el => el.remove());
  if (!isBuilding) return;

  const { name } = selectedCard;
  const { iconLeft, iconTop } = boardView.tiles.get(key);
  const icon = document.createElement('div');
  icon.className = `tile-icon tile-preview ${name.toLowerCase()}-icon`;
  const shape = name === 'Bridge' ? getBridgeTransform(game.board.getBridgeSites().get(key)[0]) : `scale(${CAMERA_ZOOM})`;
  icon.style.transform = `translate(-50%, -50%) ${shape}`;
  const elements = [icon];
  if (name !== 'Bridge') {
    const label = document.createElement('div');
    label.className = 'tile-preview tile-gain';
    label.textContent = formatGain(name, game.getBuildGain(name, key));
    elements.push(label);
  }
  for (const el of elements) {
    el.style.left = iconLeft;
    el.style.top = iconTop;
  }
  document.getElementById('board').append(...elements);
}

/** Like "+2 🍞". A building that gives nothing here says it: "+0 🍞" */
function formatGain(name, gain) {
  const parts = Object.entries(gain).filter(([, amount]) => amount !== 0);
  if (parts.length === 0) parts.push([HOUSES.includes(name) ? 'gold' : 'food', 0]);
  return parts.map(([resource, amount]) => `+${amount} ${RESOURCE_ICONS[resource]}`).join(' ');
}
