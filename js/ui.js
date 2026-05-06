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
  game.deck.hand.forEach((cardName, i) => { // FIXED: arrow syntax
    const div = document.createElement('div');
    div.className = 'card';
    // FIXED: proper template literal
    div.innerHTML = `<strong>${cardName}</strong><br><small>${CARD_TEMPLATES[cardName]?.effect || ''}</small>`;

    div.onclick = () => { // FIXED: arrow syntax
      if (['House', 'Field'].includes(cardName)) {
        selectedCard = cardName;
        alert(`Selected ${cardName}. Click a tile on the map to place it.`);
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
  document.getElementById('year').textContent = game.year;
  document.getElementById('citizens').textContent = game.citizens;
  document.getElementById('ap').textContent = game.ap;
  document.getElementById('food').textContent = game.food;
  document.getElementById('gold').textContent = game.gold;
  document.getElementById('wood').textContent = game.wood;
  document.getElementById('stone').textContent = game.stone;
  document.getElementById('deck-count').textContent = game.deck.deck.length;
  document.getElementById('discard-count').textContent = game.deck.discard.length;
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
