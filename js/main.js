
window.onload = () => {
  // Constructor automatically calls _prepareTurn() for Turn 1 setup
  game = new Game();
  renderAll();

  // Initialize panning on the inner board container
  const boardEl = document.getElementById('board');
  if (boardEl) initBoardPanning(boardEl);

  // DECK CLICK → Draw 1 card (-1 AP)
  document.getElementById('deck-pile').onclick = () => {
    // Can only draw if there are ANY cards left in the deck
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

  // END TURN BUTTON
  document.getElementById('btn-end-turn').onclick = () => {
    selectedCard = null;  //  Clear placement mode
    if (game.endTurn()) {
      renderAll();
    }
  };

};
