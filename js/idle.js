// ====================== IDLE REMINDER ======================
// When the player does nothing for a while, show what can be done: usable cards, the deck, or End Turn.

const IDLE_DELAY = 8000;  // ms without input before the first reminder (default = 8000)
const IDLE_REPEAT = 3000; // ms between a reminder and the next one (default = 3000)

let idleTimer = null;
let idleAnimations = [];

function restartIdleTimer() {
  clearTimeout(idleTimer);
  idleAnimations.forEach(animation => animation.cancel());
  idleAnimations = [];
  idleTimer = setTimeout(remindPlayer, IDLE_DELAY);
}

function remindPlayer() {
  idleTimer = setTimeout(remindPlayer, IDLE_REPEAT);
  const isBusy = ['dialog-overlay', 'upkeep-overlay', 'market-overlay', 'event-overlay', 'deck-overlay', 'menu-overlay', 'game-over-overlay', 'era-banner'].some(isOverlayOpen);
  if (!game || getMotionSpeed() === 0 || isBusy || selectedCard || mapCursor || cardDrag) return;

  const cards = [...document.querySelectorAll('#hand .card:not(.unusable)')];
  if (cards.length > 0) {
    idleAnimations = cards.map((el, i) => animateElement(el,
      { translate: ['0px 0px', '0px -16px', '0px 0px', '0px -6px', '0px 0px'] },
      { duration: 600, delay: i * 150, easing: 'ease-in-out' }
    ));
  } else {
    const el = document.getElementById(canDrawCard() ? 'deck-pile' : 'btn-end-turn');
    idleAnimations = [animateElement(el, { scale: ['1', '1.15', '1', '1.15', '1'] }, { duration: 1000, easing: 'ease-in-out' })];
  }
}

for (const type of ['pointermove', 'pointerdown', 'wheel', 'keydown']) {
  window.addEventListener(type, restartIdleTimer, { passive: true });
}
restartIdleTimer();
