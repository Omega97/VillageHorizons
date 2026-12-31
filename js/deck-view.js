// ====================== DECK WINDOW ======================
// The button at the top right shows all the cards that the player owns: in the draw pile, in the hand and discarded.
// Any key closes the window. The mouse does not, but a tap does: phones have no keys.

function showDeckWindow() {
  const order = Object.keys(CARD_TEMPLATES);
  const cards = [...game.player_cards].sort((a, b) => order.indexOf(a) - order.indexOf(b));

  document.getElementById('deck-window-count').textContent = cards.length;
  document.getElementById('deck-window-hint').textContent = isTouching ? 'Tap to close' : 'Press any key to close';
  document.getElementById('deck-window-grid').replaceChildren(...cards.map(cardId => {
    const slot = document.createElement('div');
    slot.className = 'market-deck-card';
    const wrap = document.createElement('div');
    wrap.className = 'market-card-wrap';
    wrap.append(createHandStyleCard(cardId), createEraBadge(cardId));
    slot.append(wrap, createMarketEffect(cardId));
    return slot;
  }));
  document.getElementById('deck-overlay').hidden = false;
}

function hideDeckWindow() {
  document.getElementById('deck-overlay').hidden = true;
}

document.getElementById('btn-show-deck').onclick = () => { if (game) showDeckWindow(); };
document.getElementById('deck-overlay').onclick = () => { if (isTouching) hideDeckWindow(); };

// Capture: this comes before the other controls, so the key that closes the window does nothing else
window.addEventListener('keydown', (e) => {
  if (document.getElementById('deck-overlay').hidden) return;
  hideDeckWindow();
  e.stopImmediatePropagation();
  if (!e.ctrlKey && !e.altKey && !e.metaKey && !/^F\d+$/.test(e.key)) e.preventDefault(); // Keep F5, Ctrl+R...
}, { capture: true });
