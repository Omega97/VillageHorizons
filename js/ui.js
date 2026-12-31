let game;
let selectedCard = null; // Card waiting for a target tile: { name, index }
let keyboardIndex = -1; // Position selected with the keyboard, from the left (-1 = deck, number of cards = End Turn)
let infoTile = null; // Tile shown in the info panel: { q, r }
let infoCard = null; // Name of the selected card, shown in the info panel instead of the tile
let hoveredCard = null; // Name of the card under the mouse: it comes before the others
const CARD_ASSETS_PATH = 'assets/cards/';
const TARGET_CARDS = [...STRUCTURES, 'Expand', 'Axe', 'Bridge']; // Cards that need a target tile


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
  cardEl.style.backgroundImage = `url('${CARD_ASSETS_PATH}card_${textureName}.webp')`;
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
 * Why a card cannot be played now, or null if it can.
 */
function getCardProblem(cardName) {
  const card = CARD_TEMPLATES[cardName];
  if (!card) return 'Unknown card.';
  if (card.ap > game.ap) return `Not enough AP: it needs ${card.ap}, and you have ${game.ap}.`;
  for (const [name, amount] of Object.entries(card.cost)) {
    if (amount > game[name]) return `Not enough ${name[0].toUpperCase()}${name.slice(1)}: it needs ${amount}, and you have ${game[name]}.`;
  }
  if (cardName === 'Citizen' && game.citizens >= game.getPopulationLimit()) return 'No room for more Citizens: build a House first.';
  if (FOOD_CARDS[cardName] && game.food >= game.getFoodLimit()) return 'No room for more Food: build a House or a Granary first.';
  if (cardName === 'Draw_3' && game.deck.deck.length === 0) return 'There are no cards left in the deck.';
  if (TARGET_CARDS.includes(cardName) && getValidTargets(game.board, cardName).size === 0) {
    return NO_TARGET_MESSAGES[cardName] || 'You have no free Prairie: claim one with Expand.';
  }
  return null;
}

const NO_TARGET_MESSAGES = {
  Axe: 'You have no Woods or Oak: claim one with Expand.',
  Bridge: 'You have no land next to a tile of water with more land on the opposite side.',
  Expand: 'There is nothing left to claim next to your land.'
};

/** When an unusable card is used: a popup says why. With no AP left there is nothing else to do, so the turn ends */
function refuseCard(cardName) {
  if (game.ap === 0) document.getElementById('btn-end-turn').click();
  else showAlert(`⛔ You can't use ${CARD_TEMPLATES[cardName]?.name || cardName} now. ${getCardProblem(cardName)}`);
}

function canUseCard(cardName) {
  return getCardProblem(cardName) === null;
}

/**
 * Position selected at the start of a year: the first card from the left that can be used, or the first one if there are none.
 * It is never the deck, so that pressing Space does not draw by mistake.
 * Nothing on touch screens, where a tap on the selected card would play it.
 */
function getFirstPosition() {
  if (matchMedia('(pointer: coarse)').matches) return -1;
  return Math.max(0, [...game.deck.hand].reverse().findIndex(canUseCard)); // The hand is displayed in reverse
}

/**
 * Click or tap on a card. A finger cannot hover, so the first tap shows what the card does, and the second one plays it.
 * Cards with a target are never played by mistake: the first tap already asks for the tile.
 * If the card cannot be used, a popup says why (or the turn ends, with no AP left).
 */
function clickCard(index) {
  if (wasCardDragged) return;
  const cardName = game.deck.hand[index];
  const position = game.deck.hand.length - 1 - index;
  if (!canUseCard(cardName)) {
    if (isTouching) selectPosition(position); // The info panel shows what the card does
    refuseCard(cardName);
  } else if (!isTouching) {
    useCard(index);
  } else if (TARGET_CARDS.includes(cardName) || keyboardIndex === position) {
    useCard(index);
  } else {
    selectPosition(position);
  }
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
    animateChanges(before, cardCenter, 'play');
  }
}

/**
 * After using a card, the keyboard selection moves to the closest card that can be used, or to the previous one if there are none.
 */
function moveSelectionAfterUse() {
  if (keyboardIndex > 0) keyboardIndex--;
  selectUsableCard();
}

/** If the selected card cannot be used, select the closest one that can (if any) */
function selectUsableCard() {
  const cards = [...game.deck.hand].reverse(); // The hand is displayed in reverse
  if (keyboardIndex < 0) return;
  const usable = cards.map((_, position) => position).filter(position => canUseCard(cards[position]));
  if (usable.length === 0) return;
  const distance = position => Math.abs(position - keyboardIndex);
  keyboardIndex = usable.reduce((best, position) => (distance(position) < distance(best) ? position : best));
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

  const position = getSelectedPosition();
  updateTargeting();
  updateHint();
  showCardInfo(position < 0 ? null : game.deck.hand[game.deck.hand.length - 1 - position]);
}

/**
 * Render the player's hand.
 */
function renderHand() {
  const handEl = document.getElementById('hand');
  if (!handEl) return;
  const oldCards = getHandFlights(handEl);
  handEl.innerHTML = '';

  const reversedHand = [...game.deck.hand].reverse(); // New cards appear on the left

  reversedHand.forEach((cardName, i) => {
    const originalIndex = game.deck.hand.length - 1 - i;
    const cardEl = createHandStyleCard(cardName);
    cardEl.style.zIndex = originalIndex + 1;
    cardEl.dataset.card = cardName;

    cardEl.onclick = () => clickCard(originalIndex);
    if (canUseCard(cardName)) {
      cardEl.onpointerdown = (e) => pressCard(e, cardName, originalIndex); // Dragging: see drag.js
    } else {
      cardEl.classList.add('unusable');
    }
    cardEl.onpointerenter = (e) => { if (e.pointerType === 'mouse') hoverCard(cardName); };
    cardEl.onpointerleave = (e) => { if (e.pointerType === 'mouse') hoverCard(null); };

    handEl.appendChild(cardEl);
  });
  // Used by the small screens, to overlap the cards when they do not fit
  handEl.style.setProperty('--cards', reversedHand.length);
  handEl.style.setProperty('--gaps', Math.max(1, reversedHand.length - 1));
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
  renderBoard();
  renderHand();
  checkAutoEnd();
}

// What each tile does. A structure takes the place of its terrain
const TILE_DESCRIPTIONS = {
  House: `+${STRUCTURE_INCOME} Gold per turn. Room for ${CITIZENS_PER_HOUSE.House} Citizens and ${FOOD_PER_HOUSE} Food.`,
  House_2: `+${STRUCTURE_INCOME} Gold per turn. Room for ${CITIZENS_PER_HOUSE.House_2} Citizens and ${FOOD_PER_HOUSE} Food.`,
  House_3: `+${STRUCTURE_INCOME} Gold per turn. Room for ${CITIZENS_PER_HOUSE.House_3} Citizens and ${FOOD_PER_HOUSE} Food.`,
  Field: `+${STRUCTURE_INCOME} Food per turn. All the Fields together give at most 1 Food per Citizen.`,
  Granary: `+${GRANARY_INCOME} Food per turn for each Field next to it. Room for ${FOOD_PER_GRANARY} Food.`,
  Bridge: 'It joins two pieces of land: Expand can go on from here.',
  Prairie: 'You can build a House, a Field or a Granary here.',
  Woods: 'Use an Axe to get 3 Wood and turn it into a Prairie.',
  Oak: 'Use an Axe to get 3 Wood and turn it into a Prairie.',
  Mountain: 'Nothing can be built here yet.',
  Beach: 'Nothing can be built here.',
  Sea: 'Nothing can be built here.',
  'Deep Sea': 'Nothing can be built here.'
};

// ====================== INFO PANEL ======================
// Top right: what the selected card does, or what a tile does.

function updateTileInfoDisplay(q, r) {
  infoTile = { q, r };
  showCardInfo(null);
}

/** Show a card instead of the last tile. null: show the tile again */
function showCardInfo(cardName) {
  infoCard = cardName || null;
  hoveredCard = null;
  renderInfoPanel();
}

function hoverCard(cardName) {
  hoveredCard = cardName;
  renderInfoPanel();
}

function renderInfoPanel() {
  const cardName = hoveredCard || infoCard;
  const infoEl = document.getElementById('tile-info');
  if (cardName) infoEl.innerHTML = getCardInfo(cardName);
  else if (infoTile) infoEl.innerHTML = getTileInfo(infoTile);
  else infoEl.textContent = 'Choose a card or a tile';
}

function getCardInfo(cardName) {
  const card = CARD_TEMPLATES[cardName];
  const costs = Object.entries({ ap: card.ap, ...card.cost }).map(([name, amount]) => `${RESOURCE_ICONS[name]}${amount}`);
  const isStructure = card.type === 'structure';
  const effect = cardName === 'Bridge' ? BRIDGE_DESCRIPTION : isStructure ? `Build it on a Prairie. ${TILE_DESCRIPTIONS[cardName]}` : `${card.effect}.`;

  let status = '';
  if (selectedCard && selectedCard.name === cardName) status = `<span class="card-hint">👉 ${selectedCard.bridgeKey ? 'Now choose where it goes.' : 'Choose a bright tile.'}</span>`;
  else if (isTouching && !cardDrag && canUseCard(cardName)) status = '<span class="card-hint">👉 Tap again to play it.</span>';

  return `<strong>${card.name}</strong> <small>${costs.join(' ')}</small><br>${effect}${status}`;
}

const BRIDGE_DESCRIPTION = 'Build it on water, between your land and more land on the opposite side. It also reaches other islands.';

function getTileInfo({ q, r }) {
  const { board } = game;
  const tile = board.getTile(q, r);
  const island = board.islands.get(`${q},${r}`);
  const isFar = island !== undefined && !board.getReachableIslands().has(island);
  const name = game.board.structures.get(`${q},${r}`) || (tile ? tile.type : 'Sea');
  return `
    <strong>${CARD_TEMPLATES[name]?.name || name}</strong> <small>(${q}, ${r})</small><br>
    <small>${tile && tile.owned ? '✅ Your land' : isFar ? '🔒 Another island: build a Bridge first' : !board.isLand(`${q},${r}`) && !board.isCoast(q, r) ? '🔒 Open sea: it cannot be claimed' : '🔒 Not yours: claim it with Expand first'}</small><br>
    ${TILE_DESCRIPTIONS[name] || ''}${name === 'Granary' || name === 'Field' ? ` Now: +${game.getIncome(`${q},${r}`).amount}.` : ''}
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
  currentMarketCards = getMarketCards(5);
  marketActionTaken = false;

  const overlay = document.getElementById('market-overlay');
  const yearEl = document.getElementById('market-year');

  if (yearEl) yearEl.textContent = game.year;
  renderMarketEra();
  const isNewEra = game.era > game.lastMarketEra;
  game.lastMarketEra = game.era;
  document.getElementById('market-subtitle').textContent = (isNewEra ? '✨ A new era begins, with new cards! ' : '')
    + 'Buy 1 card or sell 1 card from your deck — one action only.';

  hideSellPanel();
  renderMarket();
  overlay.style.display = 'flex';
  selectMarketItem(0, 0);
  updateHint();
}

const ROMAN = ['', 'I', 'II', 'III', 'IV'];

/**
 * Cards for sale: n different ones, picked at random among the copies that the player does not own and never sold,
 * from this era and all the previous ones.
 */
function getMarketCards(n) {
  const { era } = game;
  const copies = Object.entries(CARD_TEMPLATES).filter(([, card]) => card.era <= era).flatMap(([id, card]) => {
    const taken = [...game.player_cards, ...game.sold_cards].filter(cardId => cardId === id).length;
    return Array(Math.max(0, card.copies - taken)).fill(id);
  });
  return [...new Set(shuffleArray(copies))].slice(0, n);
}

/** Show all the eras in the market, with the current one highlighted */
function renderMarketEra() {
  const { era } = game;
  document.getElementById('market-era').innerHTML = ERA_POPULATIONS.map((population, i) => {
    const number = i + 1;
    const when = number > era ? ` <small>${population} 👥</small>` : '';
    return `<span class="era-step era-${number}${number === era ? ' is-current' : ''}">ERA ${ROMAN[number]}${when}</span>`;
  }).join('');
}

function createEraBadge(cardId) {
  const { era } = CARD_TEMPLATES[cardId];
  const el = document.createElement('div');
  el.className = `era-badge era-${era}`;
  el.textContent = ROMAN[era];
  return el;
}

/** Effect of a card, below it: on small screens there is no room for it on the card */
function createMarketEffect(cardId) {
  const el = document.createElement('div');
  el.className = 'market-effect';
  el.textContent = CARD_TEMPLATES[cardId]?.effect || '';
  return el;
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
    wrap.append(createHandStyleCard(cardId), createEraBadge(cardId));
    slot.append(wrap, createMarketEffect(cardId));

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
    wrap.append(createHandStyleCard(cardId), createEraBadge(cardId));

    if (!canAfford && !disabled) {
      const overlay = document.createElement('div');
      overlay.className = 'market-unaffordable-overlay';
      wrap.appendChild(overlay);
    }

    slot.append(wrap, createMarketEffect(cardId));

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
  playSound('gold');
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
  game.sold_cards.push(cardId);
  playSound('gold');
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
  completeHint('buy');

  // game.year was already advanced at the end of the turn, so the year that just ended is the previous one
  if (Math.random() < getEventRisk(game.year - 1).chance) {
    showEventPhase();
  } else {
    endEventPhase(); // No event: go straight to the next year
  }
}

// ====================== EVENT PHASE ======================
let currentEventCard = null;
let eventStartEra = 1;

const getEventEffect = (cardId, isPositive) => (isPositive ? POSITIVE_EFFECTS : ADVERSE_EFFECTS)[cardId];

async function showEventPhase() {
  currentEventCard = drawEventCard(game.player_cards);
  if (!currentEventCard) {
    await showAlert('No cards in your deck — the spirits stay quiet.');
    endEventPhase();
    return;
  }

  // 1. Reveal the card. The player can pay to avoid a disaster
  const isPositive = Math.random() < getPositiveChance();
  game.events++;
  eventStartEra = game.era;
  startUpkeep(); // Blocks the game until the player continues
  revealEventCard(currentEventCard, isPositive);
  const isPaid = await chooseEventAction(isPositive);
  startUpkeep(); // Clicks made before the choice must not skip what comes now
  document.getElementById('event-reveal').hidden = true;
  if (isPaid) {
    await upkeepPause(EVENT_PAY_DURATION);
    endEventPhase();
    return;
  }

  // 2. The board and the resources change
  const before = takeEventSnapshot();
  const message = getEventEffect(currentEventCard, isPositive).apply();
  await animateEvent(before, (isPositive ? BLESSING_ICONS : EVENT_ICONS)[currentEventCard] || '💥', isPositive);

  // 3. Say what happened
  document.getElementById('event-message').textContent = message;
  document.getElementById('event-result').hidden = false;
}

const EVENT_CHOICE_GUARD = 400; // ms when the buttons do not work yet: the player was still using the market (default = 400)

/** Wait for one of the two buttons of the event: pay, or accept it. Nobody pays to avoid a positive event. Returns whether the player paid */
function chooseEventAction(isPositive) {
  const pay = document.getElementById('event-pay');
  const accept = document.getElementById('event-accept');
  const cost = getEventSkipCost();
  pay.textContent = `Pay ${cost} 💰`;
  pay.disabled = isPositive || game.gold < cost;
  pay.hidden = document.getElementById('event-pay-info').hidden = isPositive;
  document.getElementById('event-pay-info').textContent = pay.disabled
    ? `You need ${cost} Gold to avoid it, and you have ${game.gold}.`
    : `Pay to avoid it: you have ${game.gold} Gold.`;
  selectEventButton(accept); // So that Space never spends gold by mistake

  const start = performance.now();
  return new Promise(resolve => {
    const choose = (isPaid) => {
      if (performance.now() - start < EVENT_CHOICE_GUARD) return;
      pay.onclick = accept.onclick = null; // Only once
      if (isPaid) {
        const before = takeSnapshot();
        game.gold -= cost;
        game.skips++;
        playSound('gold');
        animateChanges(before, getCenter(pay));
      }
      resolve(isPaid);
    };
    pay.onclick = () => choose(true);
    accept.onclick = () => choose(false);
  });
}

function selectEventButton(button) {
  if (button.disabled) return;
  for (const el of document.querySelectorAll('#event-choice button')) el.classList.toggle('is-selected', el === button);
}

function revealEventCard(cardId, isPositive) {
  const effect = getEventEffect(cardId, isPositive);
  document.getElementById('event-card-wrap').replaceChildren(createHandStyleCard(cardId));
  document.getElementById('event-kind').textContent = isPositive ? 'Good news' : 'Disaster';
  document.getElementById('event-title').textContent = effect.title;
  document.getElementById('event-description').textContent = effect.describe();
  document.getElementById('event-continue').onclick = endEventPhase;

  const reveal = document.getElementById('event-reveal');
  reveal.hidden = false;
  playSound(isPositive ? 'blessing' : 'disaster');
  document.getElementById('event-result').hidden = true;
  document.getElementById('event-overlay').style.display = 'flex';
  document.getElementById('event-overlay').classList.toggle('is-positive', isPositive);
  animateElement(reveal, { transform: ['scale(0.3)', 'scale(1.08)', 'scale(1)'], opacity: [0, 1, 1] }, { duration: 350, easing: 'ease-out' });
}

function endEventPhase() {
  const overlay = document.getElementById('event-overlay');
  if (overlay) overlay.style.display = 'none';
  endUpkeep();

  const isNewEra = currentEventCard !== null && game.era > eventStartEra; // New Citizens can start it
  currentEventCard = null;
  game._prepareTurn();
  saveGame();
  keyboardIndex = getFirstPosition();
  renderAll();
  animateDrawnCards(game.deck.hand.length);
  if (isNewEra) showEraBanner();
}
