// ====================== KEYBOARD CONTROLS ======================
// Left / Right: select a card or End Turn      1-9: select a card      Space / Enter: use it      Escape: cancel
// When no card can be used, Space draws a card, or ends the turn if that is not possible
// Space also presses the main button of the dialogs, the market and the events

const isOverlayOpen = id => getComputedStyle(document.getElementById(id)).display !== 'none';

/** Positions: 0 is the leftmost card, and End Turn comes right after the last card */
function selectPosition(position) {
  deselectCard();
  keyboardIndex = position;
  updateHandSelection();
}

/** Position of the selected card, even if it was selected with the mouse (-1 = none) */
function getSelectedPosition() {
  if (keyboardIndex >= 0 || !selectedCard) return keyboardIndex;
  return game.deck.hand.length - 1 - selectedCard.index; // The hand is displayed in reverse
}

function moveSelection(step) {
  const endTurn = game.deck.hand.length;
  const current = getSelectedPosition();
  if (current < 0) selectPosition(step > 0 ? 0 : Math.max(0, endTurn - 1));
  else if (current + step >= 0 && current + step <= endTurn) selectPosition(current + step);
}

function useSelection(key) {
  const { hand, deck } = game.deck;
  const position = getSelectedPosition();
  const endTurnBtn = document.getElementById('btn-end-turn');

  if (position === hand.length) {
    endTurnBtn.click();
  } else if (key === ' ' && !hand.some(canUseCard)) {
    const canDraw = game.ap >= 1 && deck.length > 0;
    (canDraw ? document.getElementById('deck-pile') : endTurnBtn).click();
  } else if (position >= 0) {
    const index = hand.length - 1 - position;
    if (canUseCard(hand[index])) useCard(index, keyboardIndex >= 0);
    else wiggleCard(document.getElementById('hand').children[position]);
  }
}

function wiggleCard(cardEl) {
  cardEl.animate({ rotate: ['0deg', '-5deg', '5deg', '-4deg', '4deg', '0deg'] }, 350);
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

  const isActionKey = e.key === ' ' || e.key === 'Enter';
  if (isActionKey) {
    e.preventDefault();
    document.activeElement.blur(); // Otherwise the last button clicked would be pressed too
    if (e.repeat) return; // Holding the key down must not skip through the turns
  }

  const overlayButtons = { 'market-overlay': 'market-skip', 'event-overlay': 'event-continue' };
  for (const [overlayId, buttonId] of Object.entries(overlayButtons)) {
    if (!isOverlayOpen(overlayId)) continue;
    if (e.key === ' ') document.getElementById(buttonId).click();
    return;
  }

  if (e.key === 'ArrowRight') moveSelection(1);
  else if (e.key === 'ArrowLeft') moveSelection(-1);
  else if (/^[1-9]$/.test(e.key) && Number(e.key) <= game.deck.hand.length) selectPosition(Number(e.key) - 1);
  else if (e.key === 'Escape') deselectCard();
  else if (isActionKey) useSelection(e.key);
});
