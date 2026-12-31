// ====================== FORECAST ======================
// What the top bar says about the future: the end of this turn, the disasters, and the next era.
// The numbers come from the same functions that the game uses when these things really happen.

/** Change of a resource at the end of the turn, like (+2) */
function formatForecast(change) {
  return `(${change > 0 ? '+' : ''}${change})`;
}

/** Called every time the resources are shown. While the turn ends, the forecast is hidden: it is already happening */
function renderForecast() {
  const isTurnEnding = !document.getElementById('upkeep-overlay').hidden;
  const end = game.getUpkeep();
  document.getElementById('food-forecast').textContent = isTurnEnding ? '' : formatForecast(end.food - game.food);
  document.getElementById('gold-forecast').textContent = isTurnEnding ? '' : formatForecast(end.gold - game.gold);

  const foodEl = document.getElementById('food').parentElement;
  const isStarving = !isTurnEnding && end.starved > 0;
  const isSpoiling = !isTurnEnding && end.spoiled > 0;
  foodEl.classList.toggle('starving', isStarving);
  const citizensEl = document.getElementById('citizens-forecast');
  citizensEl.textContent = isStarving ? formatForecast(-end.starved) : '';
  citizensEl.parentElement.classList.toggle('starving', isStarving);
  foodEl.classList.toggle('spoiling', isSpoiling);
  foodEl.title = isStarving ? `${end.starved} citizen(s) will starve at the end of the turn`
    : isSpoiling ? `${end.spoiled} Food will spoil at the end of the turn: there is no room for it`
    : 'Food / room for it (change at the end of the turn)';

  const { positive, negative } = getEventRisk(game.year);
  document.getElementById('event-risk').textContent = `${Math.round(negative * 100)}%`;
  document.getElementById('blessing-chance').textContent = `${Math.round(positive * 100)}%`;

  const nextPopulation = ERA_POPULATIONS[game.era]; // Undefined in the last era
  document.getElementById('era-progress').textContent = `Era ${ROMAN[game.era]} · ${nextPopulation ? `${game.citizens}/${nextPopulation} 👥` : 'the last one'}`;
}

/** Before ending the turn: ask only if citizens would starve, and something could still be done */
async function confirmEndTurn() {
  const { starved } = game.getUpkeep();
  if (starved === 0 || game.ap === 0 || !game.deck.hand.some(canUseCard)) return true;
  return showConfirm(`⚠️ ${starved} citizen(s) will starve this year, and you can still use ${game.ap} AP. End the turn anyway?`);
}
