let game;
let selectedCard = null; // Tracks which structure card is ready to place

function renderBoard() {
  const container = document.getElementById('board');
  container.innerHTML = '';
  // REMOVED: container.style.gridTemplateColumns (causes layout conflict)

  // DELEGATE to board.js which already handles absolute positioning correctly
  if (typeof renderHexGrid === 'function') {
    renderHexGrid(game.board, container);
  }
}

function renderHand() {
  const handEl = document.getElementById('hand');
  handEl.innerHTML = '';
  game.deck.hand.forEach((cardName, i) => {
    const div = document.createElement('div');
    div.className = 'card';
    div.innerHTML = `<strong>${cardName}</strong><br><small>${CARD_TEMPLATES[cardName]?.effect || ''}</small>`;

    div.onclick = () => {
      if (['House', 'Field'].includes(cardName)) {
        // 1. Click on the card to activate it
        selectedCard = { name: cardName, index: i };
        console.log(`Selected ${cardName}. Now click a tile.`);

        // Optional: Add a visual cue to the UI
        const allCards = document.querySelectorAll('.card');
        allCards.forEach(c => c.style.borderColor = '#d4a017'); // Reset others
        div.style.borderColor = '#f4e99b'; // Highlight selected
      } else {
        if (game.playCard(cardName)) {
          renderAll();
        }
      }
    };

    handEl.appendChild(div);
  });
}

function renderAll() {
  // Safe updates
  const setIfFound = (id, val) => { const el = document.getElementById(id); if (el) el.textContent = val; };

  setIfFound('year', game.year);
  setIfFound('citizens', game.citizens);
  setIfFound('ap', game.ap);
  setIfFound('food', game.food);
  setIfFound('gold', game.gold);
  setIfFound('wood', game.wood);
  setIfFound('stone', game.stone);
  setIfFound('deck-count', game.deck.deck.length);
  setIfFound('discard-count', game.deck.discard.length);

  renderBoard();
  renderHand();
}

// Phase handling
function endPlayPhase() {
  game.food -= game.citizens;
  if (game.food < 0) {
    alert("Your villagers have starved! Game Over.");
    return;
  }
  let extraFood = 0, extraGold = 0;
  game.board.structures.forEach(type => {
    if (type === 'Field') extraFood += 2;
    if (type === 'House') extraGold += 2;
  });
  game.food += extraFood;
  game.gold += extraGold;
  game.year++;
  game.ap = game.citizens;
  alert(`Year ${game.year} begins!\nUpkeep complete.`);
  game.deck.draw(5);
  renderAll();
}

// Tile info
function updateTileInfoDisplay(q, r) {
  // Get tile data from the board
  const tile = game.board.getTile(q, r);
  const terrainType = tile ? tile.type : 'Sea';

  const infoEl = document.getElementById('tile-info');
  if (infoEl) {
    infoEl.innerHTML = `
      <strong>Hex: ${q}, ${r}</strong><br>
      Type: ${terrainType}
    `;
  }
}
