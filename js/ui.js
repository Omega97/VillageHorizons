let game;
let selectedCard = null; // Card waiting for a target tile: { name, index }
let keyboardIndex = -1; // Position selected with the keyboard, from the left (-1 = deck, number of cards = End Turn)
let infoTile = null; // Tile shown in the info panel: { q, r }
const CARD_ASSETS_PATH = 'assets/cards/';
const TARGET_CARDS = ['House', 'Field', 'Expand', 'Axe']; // Cards that need a target tile


/**
 * Converts a card name into a CSS-safe texture identifier.
 */
function getTextureName(cardName) {
  return cardName
    .toLowerCase()
    .replace(/\s+/g, '_');
}

/**
 * Build a card element matching the city-building hand style.
 */
function createHandStyleCard(cardId) {
  const cardData = CARD_TEMPLATES[cardId] || { name: cardId, ap: 1, effect: '' };
  const textureName = getTextureName(cardId);
  const cardEl = document.createElement('div');
  cardEl.className = 'card';
  cardEl.style.backgroundImage = `url('${CARD_ASSETS_PATH}card_${textureName}.png')`;
  cardEl.innerHTML = `
    <strong>${cardData.name} (${cardData.ap})</strong><br>
    <small>${cardData.effect}</small>
  `;
  return cardEl;
}

/**
 * Render the hexagonal board.
 */
function renderBoard() {
  const container = document.getElementById('board');
  if (!container) return;
  if (typeof renderHexGrid === 'function') {
    renderHexGrid(game.board, container);
  }
}

/**
 * Whether a card can be played now: enough AP and resources, and something to use it on.
 */
function canUseCard(cardName) {
  const card = CARD_TEMPLATES[cardName];
  if (!card || card.ap > game.ap || game.getAffordError(card)) return false;
  if (cardName === 'Citizen') return game.citizens < game.getPopulationLimit();
  if (cardName === 'Food') return game.food < game.getFoodLimit();
  if (cardName === 'Draw_3') return game.deck.deck.length > 0;
  if (TARGET_CARDS.includes(cardName)) return getValidTargets(game.board, cardName).size > 0;
  return true;
}

/**
 * Clear the selected card, and restore the normal look of the hand and the board.
 */
function deselectCard() {
  const wasTargeting = selectedCard !== null;
  selectedCard = null;
  keyboardIndex = -1;
  closeMapCursor();
  updateHandSelection();
  if (wasTargeting) renderBoard();
}

/**
 * Use a card from the hand: play it, or select it if it needs a target tile.
 */
async function useCard(index, byKeyboard = false) {
  const cardName = game.deck.hand[index];
  const before = takeSnapshot();
  const cardCenter = getCenter(document.getElementById('hand').children[game.deck.hand.length - 1 - index]);
  const isCancel = selectedCard !== null && selectedCard.index === index; // Using the selected card again
  const position = keyboardIndex;
  deselectCard();
  if (byKeyboard) keyboardIndex = position;

  if (TARGET_CARDS.includes(cardName)) {
    if (!isCancel) selectedCard = { name: cardName, index };
    updateHandSelection();
    renderBoard();
  } else if (await game.playCard(cardName)) {
    moveSelectionAfterUse();
    renderAll();
    animateChanges(before, cardCenter);
  }
}

/**
 * After using a card, the keyboard selection moves to the previous one.
 */
function moveSelectionAfterUse() {
  if (keyboardIndex > 0) keyboardIndex--;
}

/**
 * Highlight the selected card in the hand, the deck, or the End Turn button.
 */
function updateHandSelection() {
  const cards = document.getElementById('hand').children;
  for (let i = 0; i < cards.length; i++) {
    const index = cards.length - 1 - i;
    cards[i].classList.toggle('selected', i === keyboardIndex || (selectedCard !== null && selectedCard.index === index));
  }
  document.getElementById('btn-end-turn').classList.toggle('selected', keyboardIndex === cards.length);
  document.getElementById('deck-pile').classList.toggle('selected', keyboardIndex < 0 && selectedCard === null);
}

/**
 * Render the player's hand.
 */
function renderHand() {
  const handEl = document.getElementById('hand');
  if (!handEl) return;
  const oldCards = getHandFlights(handEl);
  handEl.innerHTML = '';

  const reversedHand = [...game.deck.hand].reverse();

  reversedHand.forEach((cardName, i) => {
    const originalIndex = game.deck.hand.length - 1 - i;
    const cardEl = createHandStyleCard(cardName);
    cardEl.style.zIndex = originalIndex + 1;
    cardEl.dataset.card = cardName;

    if (canUseCard(cardName)) {
      cardEl.onmousedown = (e) => pressCard(e, cardName, originalIndex); // Dragging: see drag.js
      cardEl.onclick = () => useCard(originalIndex);
    } else {
      cardEl.classList.add('unusable');
    }

    handEl.appendChild(cardEl);
  });
  updateHandSelection();
  resumeFlights(handEl, oldCards);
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
  renderResources();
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

  keyboardIndex = Math.min(keyboardIndex, game.deck.hand.length);
  if (selectedCard && !canUseCard(selectedCard.name)) selectedCard = null;
  if (infoTile) updateTileInfoDisplay(infoTile.q, infoTile.r);
  renderBoard();
  renderHand();
}

// What each tile does. A structure takes the place of its terrain
const TILE_DESCRIPTIONS = {
  House: `+${STRUCTURE_INCOME} Gold per turn. Room for ${CITIZENS_PER_HOUSE} Citizens and ${FOOD_PER_HOUSE} Food.`,
  Field: `+${STRUCTURE_INCOME} Food per turn.`,
  Prairie: 'You can build a House or a Field here.',
  Woods: 'Use an Axe to get 3 Wood and turn it into a Prairie.',
  Oak: 'Use an Axe to get 3 Wood and turn it into a Prairie.',
  Mountain: 'Nothing can be built here yet.',
  Beach: 'Nothing can be built here.',
  Sea: 'Nothing can be built here.',
  'Deep Sea': 'Nothing can be built here.'
};

/**
 * Updates the tile information panel.
 */
function updateTileInfoDisplay(q, r) {
  const tile = game.board.getTile(q, r);
  const name = game.board.structures.get(`${q},${r}`) || (tile ? tile.type : 'Sea');
  infoTile = { q, r };

  const infoEl = document.getElementById('tile-info');
  if (!infoEl) return;

  infoEl.innerHTML = `
    <strong>${name}</strong> <small>(${q}, ${r})</small><br>
    <small>${tile && tile.owned ? '✅ Your land' : '🔒 Not yours: claim it with Expand first'}</small><br>
    ${TILE_DESCRIPTIONS[name] || ''}
  `;
}


// ====================== MARKET PHASE ======================
let currentMarketCards = [];
let marketActionTaken = false;

const MARKET_SELL_VALUE = 1;
const MARKET_CLOSE_DELAY = 400; // ms before the market closes, after buying or selling

/**
 * Gold received when selling any card at the market.
 */
function getCardSellValue() {
  return MARKET_SELL_VALUE;
}

/**
 * Show the Market overlay after end of turn
 */
function showMarket() {
  currentMarketCards = getRandomMarketCards(5);
  marketActionTaken = false;

  const overlay = document.getElementById('market-overlay');
  const yearEl = document.getElementById('market-year');

  if (yearEl) yearEl.textContent = game.year;

  hideSellPanel();
  renderMarket();
  overlay.style.display = 'flex';
  selectMarketItem(0, 0);
}

/**
 * Pick N random distinct cards from the full card pool
 */
function getRandomMarketCards(n = 5) {
  const allCardIds = Object.keys(CARD_TEMPLATES);
  const shuffled = [...allCardIds].sort(() => Math.random() - 0.5);
  return shuffled.slice(0, n);
}

function hideSellPanel() {
  const main = document.getElementById('market-main');
  const panel = document.getElementById('market-sell-panel');
  if (main) main.hidden = false;
  if (panel) panel.hidden = true;
}

function showSellPanel() {
  if (marketActionTaken || game.player_cards.length === 0) return;

  const main = document.getElementById('market-main');
  const panel = document.getElementById('market-sell-panel');
  const grid = document.getElementById('market-sell-grid');
  if (!main || !panel || !grid) return;

  grid.innerHTML = '';

  game.player_cards.forEach((cardId, index) => {
    const card = CARD_TEMPLATES[cardId] || { name: cardId };
    const sellValue = getCardSellValue(cardId);

    const slot = document.createElement('div');
    slot.className = 'market-deck-card';

    const wrap = document.createElement('div');
    wrap.className = 'market-card-wrap';
    wrap.appendChild(createHandStyleCard(cardId));
    slot.appendChild(wrap);

    const badge = document.createElement('div');
    badge.className = 'market-price-label market-sell-label';
    badge.textContent = `Sell +${sellValue} 💰`;
    slot.appendChild(badge);

    slot.onclick = () => sellMarketCard(index);
    grid.appendChild(slot);
  });

  main.hidden = true;
  panel.hidden = false;
  selectMarketItem(0, 0);
}

/**
 * Render the market grid
 */
function renderMarket() {
  const grid = document.getElementById('market-grid');
  if (!grid) return;

  grid.innerHTML = '';
  const disabled = marketActionTaken;

  currentMarketCards.forEach(cardId => {
    const card = CARD_TEMPLATES[cardId];
    if (!card) return;

    const canAfford = game.gold >= card.gold;
    const slot = document.createElement('div');
    let slotClass = 'market-card-slot';
    if (disabled) slotClass += ' is-disabled';
    if (!canAfford && !disabled) slotClass += ' is-unaffordable';
    slot.className = slotClass;

    const wrap = document.createElement('div');
    wrap.className = 'market-card-wrap';
    wrap.appendChild(createHandStyleCard(cardId));

    if (!canAfford && !disabled) {
      const overlay = document.createElement('div');
      overlay.className = 'market-unaffordable-overlay';
      wrap.appendChild(overlay);
    }

    slot.appendChild(wrap);

    const badge = document.createElement('div');
    badge.className = 'market-price-label market-buy-label';
    badge.textContent = `Buy ${card.gold} 💰`;
    slot.appendChild(badge);

    if (canAfford && !disabled) {
      slot.onclick = () => {
        if (marketActionTaken) return;
        buyMarketCard(cardId);
      };
    }
    grid.appendChild(slot);
  });

  const sellSlot = document.createElement('div');
  sellSlot.className = 'market-sell-slot' + (disabled || game.player_cards.length === 0 ? ' is-disabled' : '');
  sellSlot.innerHTML = `
    <div class="sell-icon">💰</div>
    <div>SELL ONE CARD</div>
    <small style="opacity:0.75;">from your deck for Gold</small>
  `;
  sellSlot.onclick = () => {
    if (marketActionTaken) return;
    showSellPanel();
  };
  grid.appendChild(sellSlot);

  const cancelBtn = document.getElementById('market-sell-cancel');
  if (cancelBtn && !cancelBtn.dataset.bound) {
    cancelBtn.dataset.bound = '1';
    cancelBtn.onclick = () => {
      hideSellPanel();
      selectMarketItem(0, 0);
    };
  }

  const skipBtn = document.getElementById('market-skip');
  if (skipBtn) {
    skipBtn.classList.toggle('is-disabled', disabled);
    if (!skipBtn.dataset.bound) {
      skipBtn.dataset.bound = '1';
      skipBtn.onclick = () => skipMarketPhase();
    }
  }
}

function skipMarketPhase() {
  if (marketActionTaken) return;
  marketActionTaken = true;
  hideSellPanel();
  endMarketPhase();
}

/**
 * Buy a card from the market (only once per market phase)
 */
async function buyMarketCard(cardId) {
  const card = CARD_TEMPLATES[cardId];
  if (!card || marketActionTaken) return;

  if (game.gold < card.gold) {
    await showAlert(`Not enough Gold! You need ${card.gold} Gold.`);
    return;
  }

  if (!await showConfirm(`Buy ${card.name} for ${card.gold} Gold?`)) return;

  game.gold -= card.gold;
  game.player_cards.push(cardId);
  marketActionTaken = true;

  hideSellPanel();
  renderMarket();
  setTimeout(endMarketPhase, MARKET_CLOSE_DELAY);
}

/**
 * Sell one card from the player's permanent deck for Gold.
 */
async function sellMarketCard(index) {
  if (marketActionTaken || index < 0 || index >= game.player_cards.length) return;

  const cardId = game.player_cards[index];
  const card = CARD_TEMPLATES[cardId] || { name: cardId };
  const sellValue = getCardSellValue(cardId);

  if (!await showConfirm(`Sell ${card.name} for ${sellValue} Gold?`)) return;

  game.player_cards.splice(index, 1);
  game.gold += sellValue;
  marketActionTaken = true;

  hideSellPanel();
  renderMarket();
  setTimeout(endMarketPhase, MARKET_CLOSE_DELAY);
}

/**
 * End market phase and move to next turn
 */
function endMarketPhase() {
  const overlay = document.getElementById('market-overlay');
  if (overlay) overlay.style.display = 'none';

  // game.year was already advanced at the end of the turn, so the year that just ended is the previous one
  if (Math.random() < getEventChance(game.year - 1)) {
    showEventPhase();
  } else {
    endEventPhase(); // No event: go straight to the next year
  }
}

// ====================== EVENT PHASE ======================
let currentEventCard = null;
let currentEventResult = null;

async function showEventPhase() {
  currentEventCard = drawEventCard(game.player_cards);
  if (!currentEventCard) {
    await showAlert('No cards in your deck — the spirits stay quiet.');
    endEventPhase();
    return;
  }

  // 1. Reveal the card
  startUpkeep(); // Blocks the game until the player continues
  revealEventCard(currentEventCard);
  await upkeepPause(EVENT_REVEAL_DURATION);
  document.getElementById('event-reveal').hidden = true;

  // 2. The board and the resources change
  const before = takeEventSnapshot();
  currentEventResult = game.resolveAdverseEvent(currentEventCard);
  const wasBoardHit = await animateEvent(before, EVENT_ICONS[currentEventCard] || '💥');

  // 3. Say what happened
  const { message, details } = currentEventResult;
  const extra = wasBoardHit ? [] : details.filter(detail => !message.includes(detail));
  document.getElementById('event-message').textContent = [message, ...extra].join(' ');
  document.getElementById('event-result').hidden = false;
}

function revealEventCard(cardId) {
  const severity = getEventSeverity(game.year);
  const meta = getAdverseMeta(cardId, severity);
  document.getElementById('event-card-wrap').replaceChildren(createHandStyleCard(cardId));
  document.getElementById('event-severity').textContent = `Severity ${severity}`;
  document.getElementById('event-title').textContent = meta.title;
  document.getElementById('event-description').textContent = meta.description;
  document.getElementById('event-continue').onclick = endEventPhase;

  const reveal = document.getElementById('event-reveal');
  reveal.hidden = false;
  document.getElementById('event-result').hidden = true;
  document.getElementById('event-overlay').style.display = 'flex';
  reveal.animate({ transform: ['scale(0.3)', 'scale(1.08)', 'scale(1)'], opacity: [0, 1, 1] }, { duration: 350, easing: 'ease-out' });
}

function endEventPhase() {
  const overlay = document.getElementById('event-overlay');
  if (overlay) overlay.style.display = 'none';
  endUpkeep();

  currentEventCard = null;
  currentEventResult = null;
  game._prepareTurn();
  keyboardIndex = 0; // Not the deck, so that pressing Space does not spend AP by mistake
  renderAll();
  animateDrawnCards(game.deck.hand.length);
}
