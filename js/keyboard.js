// ====================== KEYBOARD CONTROLS ======================
// Left / Right, 1-9: select a card      Space / Enter: use it      Escape: cancel
// Space also presses the main button on screen, or End Turn when no card can be used

const isOverlayOpen = id => getComputedStyle(document.getElementById(id)).display !== 'none';

function selectCardByPosition(position) {
  if (position < 0 || position >= game.deck.hand.length) return;
  if (selectedCard) deselectCard();
  keyboardIndex = position;
  updateHandSelection();
}

function moveCardSelection(step) {
  const count = game.deck.hand.length;
  if (count === 0) return;
  if (keyboardIndex < 0) selectCardByPosition(step > 0 ? 0 : count - 1);
  else selectCardByPosition((keyboardIndex + step + count) % count);
}

function useSelectedCard() {
  if (keyboardIndex < 0) return;
  const index = game.deck.hand.length - 1 - keyboardIndex; // The hand is displayed in reverse
  if (canUseCard(game.deck.hand[index])) useCard(index);
  else wiggleCard(document.getElementById('hand').children[keyboardIndex]);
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

  if (e.key === 'ArrowRight') moveCardSelection(1);
  else if (e.key === 'ArrowLeft') moveCardSelection(-1);
  else if (/^[1-9]$/.test(e.key)) selectCardByPosition(Number(e.key) - 1);
  else if (e.key === 'Escape') deselectCard();
  else if (e.key === ' ' && !game.deck.hand.some(canUseCard)) document.getElementById('btn-end-turn').click();
  else if (isActionKey) useSelectedCard();
});
