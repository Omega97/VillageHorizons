
// ====================== GLOBAL GAME DATA ======================
let CARD_TEMPLATES = {};
let STARTING_DECK = [];
let HAND_SIZE = 5;

// Load cards and configuration from JSON
async function loadCards() {
  try {
    const response = await fetch('assets/data/cards.json', {
      cache: 'no-store'   // Remove or change to 'default' for production
    });

    if (!response.ok) throw new Error(`HTTP ${response.status}`);

    const data = await response.json();

    // Load card templates
    CARD_TEMPLATES = {};
    data.cards.forEach(card => {
      CARD_TEMPLATES[card.id] = {
        name: card.name,
        effect: card.effect,
        ap: card.ap,
        gold: card.gold,
        type: card.type,
        cost: card.cost || {}
      };
    });

    STARTING_DECK = data.startingDeck || [];
    HAND_SIZE = data.handSize || 5;

    console.log(`✅ Cards loaded: ${Object.keys(CARD_TEMPLATES).length} cards`);
    return true;
  } catch (e) {
    console.error('Failed to load cards.json:', e);
    await showAlert('❌ Failed to load card database! Check console.');
    return false;
  }
}

// ====================== GAME INITIALIZATION ======================
window.onload = async () => {
  const startTime = performance.now();

  const loaded = await loadCards();
  if (!loaded) return;

  game = new Game();
  renderAll();

  const boardEl = document.getElementById('board');
  if (boardEl) initBoardPanning(boardEl);

  // Deck click handler
  const deckPile = document.getElementById('deck-pile');
  if (deckPile) {
    deckPile.onclick = async () => {
      if (!game || game.deck.deck.length === 0) {
        await showAlert("No cards left in the deck to draw!");
        return;
      }
      if (game.spendAP(1)) {
        game.deck.draw(1);
        renderAll();
      } else {
        await showAlert("Not enough AP to draw!");
      }
    };
  }

  // End Turn handler
  const endTurnBtn = document.getElementById('btn-end-turn');
  if (endTurnBtn) {
    endTurnBtn.onclick = async () => {
      selectedCard = null;
      if (await game.endTurn()) {
        renderAll();
      }
    };
  }

  const loadTime = (performance.now() - startTime).toFixed(1);
  console.log(`🎮 Village Horizons initialized in ${loadTime}ms`);
};
