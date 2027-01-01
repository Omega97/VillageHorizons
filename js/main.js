
// ====================== GLOBAL GAME DATA ======================
let CARD_TEMPLATES = {};
let STARTING_DECK = [];
let HAND_SIZE = 4;
let ERA_POPULATIONS = [0]; // Citizens needed to reach each era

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
        era: card.era,
        copies: card.copies, // How many of these exist: the market never sells more
        ap: card.ap,
        gold: card.gold,
        type: card.type,
        cost: card.cost || {}
      };
    });

    STARTING_DECK = data.startingDeck || [];
    HAND_SIZE = data.handSize || 4;
    ERA_POPULATIONS = data.eraPopulations;

    console.log(`✅ Cards loaded: ${Object.keys(CARD_TEMPLATES).length} cards`);
    return true;
  } catch (e) {
    console.error('Failed to load cards.json:', e);
    await showAlert('❌ Failed to load card database! Check console.');
    return false;
  }
}

// ====================== TEXTURES ======================
const BOARD_TEXTURES = ['forest', 'oak', 'mountain', 'house', 'house_2', 'house_3', 'wheat_field', 'granary', 'bridge_vertical'];
const loadedTextures = []; // Keeps the images in memory, so they never have to be downloaded again

async function loadTexture(url, attempts = 3) {
  for (let i = 1; i <= attempts; i++) {
    const img = new Image();
    img.src = url;
    try {
      await img.decode();
      loadedTextures.push(img);
      return;
    } catch (e) {
      if (i === attempts) console.error(`Failed to load texture: ${url}`);
      else await new Promise(resolve => setTimeout(resolve, 200 * i));
    }
  }
}

/** Load every texture up front, so that cards never show up blank during the game. */
function preloadTextures() {
  const { hand } = game.deck;
  const ids = [...new Set([...hand, ...game.player_cards, ...Object.keys(CARD_TEMPLATES)])]; // First what is on screen
  const cards = ids.map(id => `${CARD_ASSETS_PATH}card_${getTextureName(id)}.webp`);
  const tiles = BOARD_TEXTURES.map(name => `assets/board/${name}.webp`);
  return Promise.all([...cards, ...tiles, 'assets/textures/fabric.webp'].map(url => loadTexture(url)));
}

// ====================== GAME INITIALIZATION ======================
/** Called right away: the game does not wait for the 3D board, nor for the textures */
async function startGame() {
  const startTime = performance.now();

  document.getElementById('board-viewport').classList.toggle('is-preparing', getSetting('board') === '3D'); // See board3d/main.js

  const loaded = await loadCards();
  if (!loaded) return;

  game = loadGame();
  if (!game) {
    game = new Game();
    game._prepareTurn();
    saveGame();
  }
  startHints();
  keyboardIndex = getFirstPosition();
  renderAll();
  animateDrawnCards(game.deck.hand.length);

  initBoardPanning(document.getElementById('board-viewport'));
  window.addEventListener('resize', () => { // Also when a phone is turned: keep the map centered
    renderBoard();
    setBoardPan(boardPan.x, boardPan.y);
  });

  // Deck click handler
  const deckPile = document.getElementById('deck-pile');
  if (deckPile) {
    deckPile.onclick = async () => {
      if (!game || game.deck.deck.length === 0) {
        await showAlert("No cards left in the deck to draw!");
        return;
      }
      const before = takeSnapshot();
      if (game.spendAP(1)) {
        game.deck.draw(1);
        if (keyboardIndex >= 0) keyboardIndex++; // The new card is on the left: keep the same one selected
        selectUsableCard();
        renderAll();
        animateChanges(before, getCenter(deckPile));
      } else {
        await showAlert("Not enough AP to draw!");
      }
    };
  }

  // End Turn handler
  const endTurnBtn = document.getElementById('btn-end-turn');
  if (endTurnBtn) {
    endTurnBtn.onclick = async () => {
      if (!await confirmEndTurn()) return;
      completeHint('end');
      deselectCard();
      if (await game.endTurn()) {
        renderAll();
      }
    };
  }

  preloadTextures(); // Runs in the background

  const loadTime = (performance.now() - startTime).toFixed(1);
  console.log(`🎮 Village Horizons initialized in ${loadTime}ms`);
};

startGame();
