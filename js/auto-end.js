// ====================== AUTOMATIC END OF THE TURN ======================
// When nothing useful can be done, the turn ends by itself.

const AUTO_END_DELAY = 600; // ms to see the last card that was played, before the turn ends (default = 600)

let autoEndTimer = null;

/** Whether a card can be used, or drawn with enough AP left to use it: the hand is lost at the end of the turn */
function hasUsefulMove() {
  if (game.deck.hand.some(canUseCard)) return true;
  const cheapest = Math.min(...Object.values(CARD_TEMPLATES).map(card => card.ap));
  return canDrawCard() && game.ap - 1 >= cheapest;
}

/** Called every time something changes */
function checkAutoEnd() {
  clearTimeout(autoEndTimer);
  if (!hasUsefulMove()) autoEndTimer = setTimeout(autoEndTurn, AUTO_END_DELAY * (getMotionSpeed() || 1));
}

function autoEndTurn() {
  if (['upkeep-overlay', 'market-overlay', 'event-overlay', 'game-over-overlay'].some(isOverlayOpen)) return; // The turn is already over
  if (['dialog-overlay', 'menu-overlay', 'deck-overlay', 'era-banner'].some(isOverlayOpen)) checkAutoEnd(); // Wait until the player closes it
  else if (!hasUsefulMove()) document.getElementById('btn-end-turn').click();
}
