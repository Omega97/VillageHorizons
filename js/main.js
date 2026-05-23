// ====================== GLOBAL GAME DATA ======================
let CARD_TEMPLATES = {};
let STARTING_DECK = [];
let HAND_SIZE = 5;

// Load cards with better performance
async function loadCards() {
  try {
    // Add cache control for development
    const response = await fetch('assets/data/cards.json', {
      cache: 'no-store'  // or 'default' for production
    });

    if (!response.ok) throw new Error(`HTTP ${response.status}`);

    const data = await response.json();

    // Load cards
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

    console.log(`✅ Cards loaded: ${Object.keys(CARD_TEMPLATES).length}`);
    return true;
  } catch (e) {
    console.error('Failed to load cards.json:', e);
    alert('Failed to load card database!');
    return false;
  }
}

// ====================== GAME INITIALIZATION ======================
window.onload = async () => {
  const startTime = performance.now();

  const loaded = await loadCards();
  if (!loaded) return;

  // Game initialization
  game = new Game();
  renderAll();

  // Initialize panning
  const boardEl = document.getElementById('board');
  if (boardEl) initBoardPanning(boardEl);

  // Deck handler
  const deckPile = document.getElementById('deck-pile');
  if (deckPile) {
    deckPile.onclick = () => {
      if (!game || game.deck.deck.length === 0) {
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
  }

  // End Turn
  const endTurnBtn = document.getElementById('btn-end-turn');
  if (endTurnBtn) {
    endTurnBtn.onclick = () => {
      selectedCard = null;
      if (game.endTurn()) renderAll();
    };
  }

  const loadTime = (performance.now() - startTime).toFixed(1);
  console.log(`🎮 Game initialized in ${loadTime}ms`);
};
