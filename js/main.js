// ====================== GLOBAL GAME DATA ======================
let CARD_TEMPLATES = {};
let STARTING_DECK = [];
let HAND_SIZE = 5;

// Load cards and configuration from JSON
async function loadCards() {
  try {
    const response = await fetch('assets/data/cards.json');
    if (!response.ok) throw new Error('Failed to fetch cards.json');

    const data = await response.json();

    // Load card templates
    CARD_TEMPLATES = {};
    data.cards.forEach(card => {
      CARD_TEMPLATES[card.id] = {
        name: card.name,
        effect: card.effect,
        ap: card.ap,
        gold: card.gold,           // market cost
        type: card.type,
        cost: card.cost || {}      // play cost (resources)
      };
    });

    // Load game configuration
    STARTING_DECK = data.startingDeck || [];
    HAND_SIZE = data.handSize || 5;

    console.log(`✅ Cards loaded: ${Object.keys(CARD_TEMPLATES).length} cards`);
    console.log(`✅ Starting deck: ${STARTING_DECK.length} cards | Hand size: ${HAND_SIZE}`);
    return true;
  } catch (e) {
    console.error('Failed to load cards.json:', e);
    alert('❌ Failed to load card database! Check console for details.');
    return false;
  }
}

// ====================== GAME INITIALIZATION ======================
window.onload = async () => {
  // Load data before creating the game
  const loaded = await loadCards();
  if (!loaded) {
    console.error("Game initialization aborted due to missing card data.");
    return;
  }

  // Initialize game (this will use STARTING_DECK and HAND_SIZE from JSON)
  game = new Game();
  renderAll();

  // Initialize board panning
  const boardEl = document.getElementById('board');
  if (boardEl) initBoardPanning(boardEl);

  // Deck click → Draw 1 card (costs 1 AP)
  const deckPile = document.getElementById('deck-pile');
  if (deckPile) {
    deckPile.onclick = () => {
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
  }

  // End Turn button
  const endTurnBtn = document.getElementById('btn-end-turn');
  if (endTurnBtn) {
    endTurnBtn.onclick = () => {
      selectedCard = null;  // Clear any placement mode
      if (game.endTurn()) {
        renderAll();
      }
    };
  }

  console.log("🎮 Village Horizons initialized successfully!");
};
