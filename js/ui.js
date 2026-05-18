let game;
let selectedCard = null;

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

  game.deck.hand.forEach((cardName, index) => {

    const cardData = CARD_TEMPLATES[cardName];

    if (!cardData) return;

    const textureClass = `texture-${getTextureName(cardName)}`;

    const cardEl = document.createElement('div');

    cardEl.className = `card ${textureClass}`;

    cardEl.innerHTML = `
      <strong>${cardName} (${cardData.ap})</strong><br>
      <small>${cardData.effect}</small>
    `;

    cardEl.onclick = () => {

      // Structure cards require tile placement
      if (['House', 'Field'].includes(cardName)) {

        selectedCard = {
          name: cardName,
          index
        };

        // Reset all borders
        document.querySelectorAll('.card').forEach(card => {
          card.style.borderColor = '#d4a017';
        });

        // Highlight selected card
        cardEl.style.borderColor = '#f4e99b';

        return;
      }

      // Immediate-use cards
      const success = game.playCard(cardName);

      if (success) {
        renderAll();
      }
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

    if (el) {
      el.textContent = value;
    }
  };

  setText('year', game.year);
  setText('citizens', game.citizens);
  setText('ap', game.ap);

  setText('food', game.food);
  setText('gold', game.gold);
  setText('wood', game.wood);
  setText('stone', game.stone);

  setText('deck-count', game.deck.deck.length);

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
