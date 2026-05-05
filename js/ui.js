let game;

function renderBoard() {
  const container = document.getElementById('board');
  container.innerHTML = '';
  // Very simple flat list for MVP
  for (let q = -3; q <= 3; q++) {
    for (let r = -3; r <= 3; r++) {
      const tile = game.board.getTile(q, r);
      if (!tile) continue;
      const div = document.createElement('div');
      div.className = 'hex';
      div.textContent = tile.type[0];
      if (game.board.structures.has(`${q},${r}`)) {
        div.textContent += '🏠';
        div.classList.add('placed');
      }
      div.onclick = () => {
        // Example: place last selected card here
        const lastCard = game.deck.hand[game.deck.hand.length-1];
        if (['House','Field'].includes(lastCard)) {
          game.playCard(lastCard, q, r);
          renderAll();
        }
      };
      container.appendChild(div);
    }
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
      if (['House','Field'].includes(cardName)) {
        alert("Click on the map to place this structure");
      } else {
        game.playCard(cardName);
        renderAll();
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
