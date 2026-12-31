// ====================== KEYBOARD CONTROLS ======================
// Left / Right: select the deck, a card or End Turn      1-9: select a card      Space / Enter: use it      Escape: cancel
// Up: move on the map. A card that needs a target does it automatically. See map-cursor.js
// When no card can be used, Space draws a card, or ends the turn if that is not possible
// W A S D work like the arrows, everywhere
// Space also presses the main button of the dialogs and the events, and skips the animations between turns
// F: draw a card      Tab: show the deck, also in the market      M: menu. See deck-view.js and menu.js
// Disaster: Left / Right choose between Pay and Continue, Space / Enter presses the button
// Market: the arrows select an item, Space / Enter presses it, Escape goes back or skips

const WASD = { w: 'ArrowUp', a: 'ArrowLeft', s: 'ArrowDown', d: 'ArrowRight' };

const isOverlayOpen = id => getComputedStyle(document.getElementById(id)).display !== 'none';

/** Positions: -1 is the deck, 0 is the leftmost card, and End Turn comes right after the last card */
function selectPosition(position) {
  deselectCard();
  keyboardIndex = position;
  updateHandSelection();
}

/** Position of the selected card, even if it was selected with the mouse (-1 = the deck) */
function getSelectedPosition() {
  if (keyboardIndex >= 0 || !selectedCard) return keyboardIndex;
  return game.deck.hand.length - 1 - selectedCard.index; // The hand is displayed in reverse
}

function moveSelection(step) {
  const position = getSelectedPosition() + step;
  if (position >= -1 && position <= game.deck.hand.length) selectPosition(position);
}

function canDrawCard() {
  return game.ap >= 1 && game.deck.deck.length > 0;
}

/** Draw a card, or shake the deck if that is not possible */
function drawWithKeyboard() {
  const deckPile = document.getElementById('deck-pile');
  if (canDrawCard()) deckPile.click();
  else wiggleCard(deckPile);
}

function useSelection(key) {
  const { hand } = game.deck;
  const position = getSelectedPosition();
  const deckPile = document.getElementById('deck-pile');
  const endTurnBtn = document.getElementById('btn-end-turn');

  if (position === hand.length) {
    endTurnBtn.click();
  } else if (key === ' ' && !hand.some(canUseCard)) {
    (canDrawCard() ? deckPile : endTurnBtn).click();
  } else if (position < 0) {
    drawWithKeyboard();
  } else {
    const index = hand.length - 1 - position;
    if (canUseCard(hand[index])) {
      useCard(index, keyboardIndex >= 0);
      if (selectedCard) openMapCursor(); // Choose the target
    } else refuseCard(hand[index]);
  }
}

function wiggleCard(cardEl) {
  animateElement(cardEl, { rotate: ['0deg', '-5deg', '5deg', '-4deg', '4deg', '0deg'] }, 350);
}

// ===== Market =====
let marketRow = 0;
let marketColumn = 0;

/** Items on screen, by row. The last row has the buttons at the bottom: Skip (or Back when selling) and Your deck */
function getMarketRows() {
  const isSelling = !document.getElementById('market-sell-panel').hidden;
  const grid = document.getElementById(isSelling ? 'market-sell-grid' : 'market-grid');
  const rows = [];
  let previousLeft = Infinity;
  for (const item of grid.children) {
    const { left } = item.getBoundingClientRect();
    if (left <= previousLeft) rows.push([]);
    rows[rows.length - 1].push(item);
    previousLeft = left;
  }
  rows.push([document.getElementById(isSelling ? 'market-sell-cancel' : 'market-skip'), document.getElementById('market-deck')]);
  return rows;
}

function selectMarketItem(row, column) {
  const rows = getMarketRows();
  marketRow = Math.min(Math.max(row, 0), rows.length - 1);
  marketColumn = Math.min(Math.max(column, 0), rows[marketRow].length - 1);
  document.querySelectorAll('.market-selected').forEach(el => el.classList.remove('market-selected'));
  const item = rows[marketRow][marketColumn];
  item.classList.add('market-selected');
  item.scrollIntoView({ block: 'nearest' });
}

function useMarketItem() {
  const item = getMarketRows()[marketRow][marketColumn];
  if (item.classList.contains('is-unaffordable')) wiggleCard(item);
  else if (!item.classList.contains('is-disabled')) item.click();
}

window.addEventListener('keydown', (e) => {
  // defaultPrevented: the dialog already used this key
  if (!game || e.defaultPrevented || e.ctrlKey || e.altKey || e.metaKey || cardDrag) return;

  if (isOverlayOpen('dialog-overlay')) {
    if (e.key === ' ') {
      e.preventDefault();
      if (e.repeat) return;
      // Press the focused button (Yes or No), or OK if there is none
      const focused = document.activeElement;
      const button = focused.closest('#dialog-box button') || document.getElementById('dialog-btn-ok');
      focused.blur(); // Otherwise the browser would press it a second time
      button.click();
    }
    return;
  }

  const key = WASD[e.key.toLowerCase()] || e.key;
  const isActionKey = e.key === ' ' || e.key === 'Enter';
  if (isActionKey) {
    e.preventDefault();
    document.activeElement.blur(); // Otherwise the last button clicked would be pressed too
    if (e.repeat) return; // Holding the key down must not skip through the turns
  }

  if (isOverlayOpen('event-overlay') && !document.getElementById('event-reveal').hidden) {
    if (isActionKey) document.querySelector('#event-choice .is-selected').click();
    else if (key === 'ArrowLeft') selectEventButton(document.getElementById('event-pay'));
    else if (key === 'ArrowRight') selectEventButton(document.getElementById('event-accept'));
    return;
  }
  if (isOverlayOpen('event-overlay') && !document.getElementById('event-result').hidden) {
    if (isActionKey) document.getElementById('event-continue').click();
    return;
  }
  if (isOverlayOpen('upkeep-overlay')) {
    if (isActionKey) skipUpkeep();
    return;
  }
  if (isOverlayOpen('market-overlay')) {
    if (e.key === 'Tab') {
      e.preventDefault();
      showDeckWindow();
      return;
    }
    const step = { ArrowUp: [-1, 0], ArrowDown: [1, 0], ArrowLeft: [0, -1], ArrowRight: [0, 1] }[key];
    if (step) {
      e.preventDefault(); // Do not scroll
      selectMarketItem(marketRow + step[0], marketColumn + step[1]);
    } else if (isActionKey) {
      useMarketItem();
    } else if (e.key === 'Escape') {
      getMarketRows().at(-1)[0].click(); // Skip, or Back when selling
    }
    return;
  }

  if (e.key === 'Tab') {
    e.preventDefault();
    showDeckWindow();
    return;
  }
  if (key.toLowerCase() === 'm') {
    showMenu();
    return;
  }
  if (key.toLowerCase() === 'f') {
    if (!e.repeat) drawWithKeyboard(); // Holding the key down must not draw the whole deck
    return;
  }
  if (handleMapKey(key)) return;
  if (key === 'ArrowRight') moveSelection(1);
  else if (key === 'ArrowLeft') moveSelection(-1);
  else if (/^[1-9]$/.test(e.key) && Number(e.key) <= game.deck.hand.length) selectPosition(Number(e.key) - 1);
  else if (e.key === 'Escape') deselectCard();
  else if (isActionKey) useSelection(e.key);
});
