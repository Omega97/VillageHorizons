
// Global card database loaded from JSON
let CARD_TEMPLATES = {};

// Load cards from JSON
async function loadCards() {
  try {
    const response = await fetch('assets/data/cards.json');
    const cardsArray = await response.json();

    CARD_TEMPLATES = {};
    cardsArray.forEach(card => {
      CARD_TEMPLATES[card.id] = {
        name: card.name,
        effect: card.effect,
        ap: card.ap,
        gold: card.gold,        // market purchase cost
        type: card.type,
        cost: card.cost || {}   // play cost (resources)
      };
    });

    console.log('✅ Cards loaded:', Object.keys(CARD_TEMPLATES).length);
    return true;
  } catch (e) {
    console.error('Failed to load cards.json', e);
    alert('Failed to load card database!');
    return false;
  }
}


// Asynch loading
window.onload = async () => {
  const loaded = await loadCards();
  if (!loaded) return;

  // Constructor automatically calls _prepareTurn() for Turn 1 setup
  game = new Game();
  renderAll();

  // Initialize panning
  const boardEl = document.getElementById('board');
  if (boardEl) initBoardPanning(boardEl);

  // Deck click handler (unchanged)
  document.getElementById('deck-pile').onclick = () => {
    if (game.deck.deck.length === 0) {
      alert("No cards left in the deck to draw!");
      return;
    }
    if (game.spendAP(1)) {
      game.deck.draw(1);
      renderAll();
    } else {
      alert("Not enough AP to draw!");
    }
  };

  // End Turn button (unchanged)
  document.getElementById('btn-end-turn').onclick = () => {
    selectedCard = null;
    if (game.endTurn()) {
      renderAll();
    }
  };
};
