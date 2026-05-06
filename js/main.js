window.onload = () => {
  game = new Game();
  renderAll();

  // DECK CLICK → Draw 1 card (-1 AP)
  document.getElementById('deck-pile').onclick = () => {
    if (game.deck.deck.length === 0 && game.deck.discard.length === 0) {
      alert("No cards left to draw!");
      return;
    }
    if (game.spendAP(1)) {
      game.deck.draw(1);
      renderAll();
    } else {
      alert("Not enough AP to draw!");
    }
  };

  // End Turn button
  document.getElementById('btn-end-turn').onclick = () => {
    if (game.endTurn()) renderAll();
  };
};
