// ====================== FIRST STEPS ======================
// Short hints in the first game, one at a time, next to what they talk about. Doing what a hint says shows the next one.

// where: 'turn' = while the player uses the cards, 'market' = in the market
const HINTS = [
  { id: 'play', where: 'turn', target: '#hand', touchText: 'Play a card: tap it to read what it does, and tap it again to use it. Every card costs AP ⚡, and you get 1 AP for each citizen.', text: 'Play a card: click on it. Every card costs AP ⚡, and you get 1 AP for each citizen.' },
  { id: 'build', where: 'turn', target: '#deck-pile', text: 'Draw more cards here, for 1 AP. A House or a Field needs 1 Wood: choose the card, then a bright tile.' },
  { id: 'end', where: 'turn', target: '#btn-end-turn', text: 'Nothing else to do? End the turn. Every citizen eats 1 Food: if it turns red, someone will starve.' },
  { id: 'buy', where: 'market', target: '#market-grid', text: 'Buy a card: it goes into your deck, for all the next years. You can also sell one, or skip.' },
  { id: 'forecast', where: 'turn', target: '#top-bar', text: 'The numbers in brackets are the changes at the end of the turn. Below: disasters, and the next era.' }
];

let hintIndex = HINTS.length; // The current hint. HINTS.length: there are no more

/** Called when the page opens. The hints are only for the first game */
function startHints() {
  const saved = readStorage('hints');
  hintIndex = Number.isInteger(saved) ? Math.min(Math.max(saved, 0), HINTS.length) : game.year > 1 ? HINTS.length : 0;
  writeStorage('hints', hintIndex);
}

function setHint(index) {
  hintIndex = index;
  writeStorage('hints', index);
  updateHint();
}

function stopHints() {
  if (hintIndex < HINTS.length) setHint(HINTS.length);
}

/** The player did what a hint says: go on, also if it was not its turn yet */
function completeHint(id) {
  const index = HINTS.findIndex(hint => hint.id === id);
  if (hintIndex <= index) setHint(index + 1);
}

/** Show the current hint if this is its moment, next to its element. Never while choosing a tile: it could cover it */
function updateHint() {
  const box = document.getElementById('hint');
  const hint = HINTS[hintIndex];
  const isMarket = isOverlayOpen('market-overlay');
  const isBlocked = eraBanner || selectedCard || cardDrag?.ghost || ['upkeep-overlay', 'event-overlay', 'game-over-overlay'].some(isOverlayOpen);
  box.hidden = !hint || isBlocked || isMarket !== (hint.where === 'market');
  if (box.hidden) return;

  const isTouch = matchMedia('(pointer: coarse)').matches;
  document.getElementById('hint-text').textContent = (isTouch && hint.touchText) || hint.text;
  document.getElementById('hint-skip').textContent = isTouch ? 'Skip hints' : 'Skip hints (H)';
  const target = document.querySelector(hint.target).getBoundingClientRect();
  const { offsetWidth: width, offsetHeight: height } = box;
  const isAbove = target.top > height + 20;
  const center = target.left + target.width / 2;
  const x = Math.min(Math.max(center - width / 2, 8), innerWidth - width - 8);
  const bottom = hint.target === '#top-bar' ? document.getElementById('year-info').getBoundingClientRect().bottom : target.bottom;
  const y = isAbove ? target.top - height - 14 : Math.min(bottom + 14, innerHeight - height - 8);
  box.style.left = `${x}px`;
  box.style.top = `${y}px`;
  box.classList.toggle('is-above', isAbove);
  box.style.setProperty('--arrow', `${Math.min(Math.max(center - x, 18), width - 18)}px`);
}

document.getElementById('hint-next').onclick = () => setHint(hintIndex + 1);
document.getElementById('hint-skip').onclick = stopHints;
window.addEventListener('resize', () => { if (game) updateHint(); });
window.addEventListener('keydown', (e) => {
  if (e.key.toLowerCase() === 'h' && !e.ctrlKey && !e.altKey && !e.metaKey && !document.getElementById('hint').hidden) stopHints();
});
