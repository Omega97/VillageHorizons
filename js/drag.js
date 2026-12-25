// ====================== CARD DRAGGING ======================
// Play a card by dragging it: onto a valid tile (cards with a target), or anywhere on the board (other cards).
// Released anywhere else, the card goes back to the hand at no cost.

const CARD_DRAG_THRESHOLD = 5; // Pixels the mouse must move before a click becomes a drag

// The card being pressed or dragged: { name, index, startX, startY, ghost, hoveredHex }
let cardDrag = null;

/** Called when the mouse is pressed on a card in the hand */
function pressCard(e, name, index) {
  if (e.button !== 0) return;
  cardDrag = { name, index, startX: e.clientX, startY: e.clientY, ghost: null, hoveredHex: null };
}

function startCardDrag() {
  const { name, index } = cardDrag;
  selectedCard = TARGET_CARDS.includes(name) ? { name, index } : null;
  keyboardIndex = -1;
  closeMapCursor();
  // This also replaces the pressed card element, so that releasing the mouse on it does not count as a click
  renderHand();
  renderBoard();

  const handEl = document.getElementById('hand');
  const source = handEl.children[game.deck.hand.length - 1 - index]; // The hand is displayed in reverse
  const ghost = createHandStyleCard(name);
  ghost.classList.add('drag-ghost');
  source.classList.add('drag-source');
  document.body.classList.add('dragging-card');
  document.body.appendChild(ghost);
  cardDrag.ghost = ghost;
}

/** What is under the mouse: the tile (if any), and whether the dragged card can be played there */
function getDropTarget(x, y) {
  const el = document.elementFromPoint(x, y);
  const hex = el ? el.closest('.hex') : null;
  if (!TARGET_CARDS.includes(cardDrag.name)) {
    return { hex: null, isValid: Boolean(el && el.closest('#board-viewport')) };
  }
  if (!hex) return { hex: null, isValid: false };
  const key = `${hex.dataset.q},${hex.dataset.r}`;
  const tile = game.board.tiles.get(key);
  return { hex, isValid: Boolean(tile && tile.visible && getValidTargets(game.board).has(key)) };
}

function setHoveredHex(hex, isValid) {
  if (cardDrag.hoveredHex === hex) return;
  if (cardDrag.hoveredHex) cardDrag.hoveredHex.classList.remove('drop-valid', 'drop-invalid');
  if (hex) hex.classList.add(isValid ? 'drop-valid' : 'drop-invalid');
  cardDrag.hoveredHex = hex;
}

function cleanUpCardDrag() {
  setHoveredHex(null);
  cardDrag.ghost.remove();
  document.body.classList.remove('dragging-card');
  document.querySelectorAll('.drag-source').forEach(el => el.classList.remove('drag-source'));
  cardDrag = null;
}

function cancelCardDrag() {
  if (cardDrag && cardDrag.ghost) {
    cleanUpCardDrag();
    deselectCard();
  }
  cardDrag = null;
}

window.addEventListener('mousemove', (e) => {
  if (!cardDrag) return;
  if (!(e.buttons & 1)) { // The button was released outside of the window
    cancelCardDrag();
    return;
  }
  if (!cardDrag.ghost) {
    if (Math.hypot(e.clientX - cardDrag.startX, e.clientY - cardDrag.startY) < CARD_DRAG_THRESHOLD) return;
    startCardDrag();
  }
  // The card floats above the mouse, so that the tile stays visible
  cardDrag.ghost.style.transform = `translate(${e.clientX}px, ${e.clientY}px) translate(-50%, -108%) scale(0.8)`;
  const { hex, isValid } = getDropTarget(e.clientX, e.clientY);
  setHoveredHex(hex, isValid);
});

window.addEventListener('mouseup', async (e) => {
  if (!cardDrag || e.button !== 0) return;
  if (!cardDrag.ghost) { // Not a drag: the click handler of the card takes care of it
    cardDrag = null;
    return;
  }

  const { name } = cardDrag;
  const { hex, isValid } = getDropTarget(e.clientX, e.clientY);
  if (!isValid) {
    cancelCardDrag();
    return;
  }

  cleanUpCardDrag();
  const before = takeSnapshot();
  if (hex) {
    const q = Number(hex.dataset.q);
    const r = Number(hex.dataset.r);
    updateTileInfoDisplay(q, r);
    await playSelectedCardOn(q, r);
    deselectCard(); // In case it could not be played
  } else if (await game.playCard(name)) {
    renderAll();
    animateChanges(before, { x: e.clientX, y: e.clientY });
  }
});

window.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') cancelCardDrag();
});
