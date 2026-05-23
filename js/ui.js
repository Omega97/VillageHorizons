let game;
let selectedCard = null;
const CARD_ASSETS_PATH = 'assets/cards/';

/**
 * Converts a card name into a CSS-safe texture identifier.
 * Example:
 * "Draw 3" -> "draw_3"
 */
function getTextureName(cardName) {
  return cardName
    .toLowerCase()
    .replace(/\s+/g, '_');
}


/**
 * Render the hexagonal board.
 */
function renderBoard() {
  const container = document.getElementById('board');
  if (!container) return;
  container.innerHTML = '';
  if (typeof renderHexGrid === 'function') {
    renderHexGrid(game.board, container);
  }
}

/**
 * Render the player's hand.
 */
function renderHand() {
  const handEl = document.getElementById('hand');
  if (!handEl) return;
  handEl.innerHTML = '';

  // 👇 Reverse the array so the LAST card drawn is rendered FIRST (on the left)
  const reversedHand = [...game.deck.hand].reverse();

  reversedHand.forEach((cardName, i) => {
    const originalIndex = game.deck.hand.length - 1 - i; // Keep track of original position
    const cardData = CARD_TEMPLATES[cardName] || { ap: 1, effect: '' };
    if (!cardData) return;

    const textureName = getTextureName(cardName);
    const cardEl = document.createElement('div');
    cardEl.className = 'card';
    cardEl.style.backgroundImage = `url('${CARD_ASSETS_PATH}card_${textureName}.png')`;

    // 👇 Higher z-index for newer cards (which are now on the left)
    cardEl.style.zIndex = originalIndex + 1;

    cardEl.innerHTML = `
      <strong>${cardName} (${cardData.ap})</strong><br>
      <small>${cardData.effect}</small>
    `;

    cardEl.onclick = () => {
      if (['House', 'Field', 'Expand', 'Axe'].includes(cardName)) {
        selectedCard = { name: cardName, index: originalIndex };
        document.querySelectorAll('.card').forEach(c => c.style.borderColor = '#d4a017');
        cardEl.style.borderColor = '#f4e99b';
        renderBoard();
        return;
      }
      selectedCard = null;
      const success = game.playCard(cardName);
      if (success) renderAll();
    };

    handEl.appendChild(cardEl);
  });
}


/**
 * Render all UI.
 */
function renderAll() {
  const setText = (id, value) => {
    const el = document.getElementById(id);
    if (el) el.textContent = value;
  };

  setText('year', game.year);
  setText('citizens', game.citizens);
  setText('ap', game.ap);
  setText('food', game.food);
  setText('gold', game.gold);
  setText('wood', game.wood);
  setText('stone', game.stone);
  setText('deck-count', game.deck.deck.length);

  // 👇 AP Zero Animation Trigger
  const endTurnBtn = document.getElementById('btn-end-turn');
  if (endTurnBtn) {
    if (game.ap === 0 && !endTurnBtn.classList.contains('pulse-ap-zero')) {
      endTurnBtn.classList.add('pulse-ap-zero');
    } else if (game.ap > 0) {
      endTurnBtn.classList.remove('pulse-ap-zero');
    }
  }

  renderBoard();
  renderHand();
}


/**
 * Updates the tile information panel.
 */
function updateTileInfoDisplay(q, r) {

  const tile = game.board.getTile(q, r);

  const terrainType = tile
    ? tile.type
    : 'Sea';

  const infoEl = document.getElementById('tile-info');

  if (!infoEl) return;

  infoEl.innerHTML = `
    <strong>Hex: ${q}, ${r}</strong><br>
    Type: ${terrainType}
  `;
}
