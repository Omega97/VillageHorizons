let game;
let selectedCard = null;
const CARD_ASSETS_PATH = 'assets/cards/';


/**
 * Converts a card name into a CSS-safe texture identifier.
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

  const reversedHand = [...game.deck.hand].reverse();

  reversedHand.forEach((cardName, i) => {
    const originalIndex = game.deck.hand.length - 1 - i;
    const cardData = CARD_TEMPLATES[cardName] || { ap: 1, effect: '' };

    const textureName = getTextureName(cardName);
    const cardEl = document.createElement('div');
    cardEl.className = 'card';
    cardEl.style.backgroundImage = `url('${CARD_ASSETS_PATH}card_${textureName}.png')`;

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

  // AP Zero Animation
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
  const terrainType = tile ? tile.type : 'Sea';

  const infoEl = document.getElementById('tile-info');
  if (!infoEl) return;

  infoEl.innerHTML = `
    <strong>Hex: ${q}, ${r}</strong><br>
    Type: ${terrainType}
  `;
}


// ====================== MARKET PHASE ======================
let currentMarketCards = [];
let marketActionTaken = false;

/**
 * Show the Market overlay after end of turn
 */
function showMarket() {
  currentMarketCards = getRandomMarketCards(5);
  marketActionTaken = false;   // Reset for new market phase

  const overlay = document.getElementById('market-overlay');
  const yearEl = document.getElementById('market-year');

  if (yearEl) yearEl.textContent = game.year;

  renderMarket();
  overlay.style.display = 'flex';
}

/**
 * Pick N random distinct cards from the full card pool
 */
function getRandomMarketCards(n = 5) {
  const allCardIds = Object.keys(CARD_TEMPLATES);
  const shuffled = [...allCardIds].sort(() => Math.random() - 0.5);
  return shuffled.slice(0, n);
}

/**
 * Render the market grid
 */
function renderMarket() {
  const grid = document.getElementById('market-grid');
  if (!grid) return;

  grid.innerHTML = '';

  // 5 buyable cards
  currentMarketCards.forEach(cardId => {
    const card = CARD_TEMPLATES[cardId];
    if (!card) return;

    const div = document.createElement('div');
    div.className = 'market-card';
    div.style.opacity = marketActionTaken ? '0.4' : '1';
    div.style.pointerEvents = marketActionTaken ? 'none' : 'auto';

    div.innerHTML = `
      <div class="name">${card.name}</div>
      <div class="cost">💰 ${card.gold} Gold</div>
      <div class="effect">${card.effect}</div>
    `;

    div.onclick = () => {
      if (marketActionTaken) return;
      buyMarketCard(cardId);
    };
    grid.appendChild(div);
  });

  // 6th slot: Remove a card from deck
  const removeSlot = document.createElement('div');
  removeSlot.id = 'market-remove-slot';
  removeSlot.style.opacity = marketActionTaken ? '0.4' : '1';
  removeSlot.style.pointerEvents = marketActionTaken ? 'none' : 'auto';
  removeSlot.innerHTML = `
    <div style="font-size:1.8em; margin-bottom:8px;">🗑️</div>
    <div>REMOVE ONE CARD</div>
    <small style="opacity:0.7;">from your deck</small>
  `;
  removeSlot.onclick = () => {
    if (marketActionTaken) return;
    showRemoveCardSelector();
  };
  grid.appendChild(removeSlot);
}

/**
 * Buy a card from the market (only once per market phase)
 */
function buyMarketCard(cardId) {
  const card = CARD_TEMPLATES[cardId];
  if (!card || marketActionTaken) return;

  if (game.gold < card.gold) {
    alert(`Not enough Gold! You need ${card.gold} Gold.`);
    return;
  }

  if (confirm(`Buy ${card.name} for ${card.gold} Gold?`)) {
    game.gold -= card.gold;
    game.player_cards.push(cardId);
    marketActionTaken = true;
    alert(`✅ ${card.name} added to your deck!`);

    renderMarket();
    setTimeout(endMarketPhase, 900);
  }
}

/**
 * Remove one card from player's permanent deck
 */
function showRemoveCardSelector() {
  if (marketActionTaken || game.player_cards.length === 0) return;

  let message = "Choose a card to REMOVE from your deck:\n\n";
  game.player_cards.forEach((cardId, i) => {
    const card = CARD_TEMPLATES[cardId] || { name: cardId };
    message += `${i + 1}. ${card.name}\n`;
  });

  const input = prompt(message + "\nEnter the number of the card to remove:");
  if (input === null) return;

  const index = parseInt(input) - 1;
  if (index >= 0 && index < game.player_cards.length) {
    const removed = game.player_cards[index];
    game.player_cards.splice(index, 1);
    marketActionTaken = true;
    alert(`🗑️ ${removed} removed from your deck.`);

    renderMarket();
    setTimeout(endMarketPhase, 900);
  }
}

/**
 * End market phase and move to next turn
 */
function endMarketPhase() {
  const overlay = document.getElementById('market-overlay');
  if (overlay) overlay.style.display = 'none';

  game._prepareTurn();
  renderAll();
}
