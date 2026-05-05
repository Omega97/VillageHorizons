window.onload = () => {
  game = new Game();
  renderAll();

  document.getElementById('btn-draw').onclick = () => {
    if (game.spendAP(1)) {
      game.deck.draw();
      renderAll();
    }
  };

  document.getElementById('btn-end-turn').onclick = () => {
    if (game.endTurn()) renderAll();
  };
};