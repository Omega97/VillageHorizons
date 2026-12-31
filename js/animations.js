// ====================== ANIMATIONS ======================
// The game state always changes immediately, and the animations only catch up with it.
// So the player never has to wait for them.

const DRAW_DURATION = 300;     // ms for each card that is drawn (default = 300)
const RESOURCE_DURATION = 600; // ms for a resource icon to reach its destination (default = 600)
const RESOURCE_STAGGER = 80;   // ms between an icon and the next one (default = 80)
const MAX_RESOURCE_ICONS = 6;  // Larger amounts are split among this many icons (default = 6)

const RESOURCE_ICONS = { citizens: '👥', ap: '⚡', food: '🍞', gold: '💰', wood: '🪵', stone: '🪨' };

// Resources that are still flying to the top bar, not shown in the numbers yet
const incomingResources = { citizens: 0, ap: 0, food: 0, gold: 0, wood: 0, stone: 0 };

// How long everything takes, depending on the setting: 1 = normal, 0 = nothing moves
const SPEEDS = { normal: 1, fast: 0.4, off: 0 };
const STILL_DURATION = 900; // ms for a number or an icon that does not move, so that it can be read (default = 900)

function getMotionSpeed() {
  return SPEEDS[getSetting('animations')];
}

/** Like element.animate(), but at the speed chosen by the player. Everything that moves must use this */
function animateElement(el, frames, timing) {
  const { duration, delay = 0, ...others } = typeof timing === 'number' ? { duration: timing } : timing;
  const speed = getMotionSpeed();
  return el.animate(frames, { duration: duration * speed, delay: delay * speed, ...others });
}

/** For a number or an icon that appears for a moment: without motion, it just stays there long enough to be read */
function showForAMoment(el, frames, duration, stillTransform) {
  const animation = getMotionSpeed() === 0
    ? el.animate({ transform: [stillTransform, stillTransform] }, { duration: STILL_DURATION, fill: 'both' })
    : animateElement(el, frames, { duration, fill: 'both' });
  animation.onfinish = () => el.remove();
}

function getCenter(el) {
  const rect = el.getBoundingClientRect();
  return { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 };
}

/** Write the resources in the top bar */
function renderResources() {
  for (const name of Object.keys(RESOURCE_ICONS)) {
    document.getElementById(name).textContent = game[name] - incomingResources[name];
  }
  document.getElementById('population-limit').textContent = game.getPopulationLimit();
  document.getElementById('food-limit').textContent = game.getFoodLimit();
  renderForecast();
}

/** Remember the state before a card is used. See animateChanges */
function takeSnapshot() {
  const snapshot = { deck: game.deck.deck.length, era: game.era };
  for (const name of Object.keys(RESOURCE_ICONS)) snapshot[name] = game[name];
  return snapshot;
}

/**
 * Animate everything that changed since the snapshot: resources to and from a point, and drawn cards.
 * sound: 'play' or 'build' when a card was used
 */
function animateChanges(before, point, sound = null) {
  if (sound) {
    playSound(sound);
    completeHint('play');
    if (sound === 'build') completeHint('build');
  }
  if (game.gold > before.gold) playSound('gold');
  if (game.era > before.era) showEraBanner();
  for (const name of Object.keys(RESOURCE_ICONS)) {
    const change = game[name] - before[name];
    if (change !== 0) flyResource(name, change, point);
  }
  renderResources();
  animateDrawnCards(before.deck - game.deck.deck.length);
}

function flyResource(name, change, point) {
  const counter = document.getElementById(name).parentElement;
  const bar = getCenter(counter);
  const total = Math.abs(change);
  const icons = Math.min(total, MAX_RESOURCE_ICONS);

  for (let i = 0; i < icons; i++) {
    const delay = i * RESOURCE_STAGGER;
    if (change < 0) { // A cost: the number drops right away, and the icon leaves the top bar
      flyIcon(RESOURCE_ICONS[name], bar, point, delay);
      continue;
    }
    const amount = Math.floor((i + 1) * total / icons) - Math.floor(i * total / icons);
    incomingResources[name] += amount;
    flyIcon(RESOURCE_ICONS[name], point, bar, delay, () => {
      incomingResources[name] -= amount;
      renderResources();
      animateElement(counter, { transform: ['scale(1)', 'scale(1.25)', 'scale(1)'] }, 200);
    });
  }
}

function flyIcon(icon, from, to, delay, onArrival = () => {}) {
  if (getMotionSpeed() === 0) {
    onArrival();
    return;
  }
  const el = document.createElement('div');
  el.className = 'flying-icon';
  el.textContent = icon;
  document.body.appendChild(el);
  const at = ({ x, y }, scale) => `translate(${x}px, ${y}px) translate(-50%, -50%) scale(${scale})`;
  const animation = animateElement(el,
    [
      { transform: at(from, 0.6), opacity: 0 },
      { transform: at(from, 1.3), opacity: 1, offset: 0.2 },
      { transform: at(to, 0.8), opacity: 1 }
    ],
    { duration: RESOURCE_DURATION, delay, easing: 'ease-in-out', fill: 'both' }
  );
  animation.onfinish = () => {
    el.remove();
    onArrival();
  };
}

/** The last drawn cards are the leftmost ones: make them fly from the deck, one after the other */
function animateDrawnCards(count) {
  const cards = [...document.getElementById('hand').children].slice(0, Math.max(0, count)).reverse();
  cards.forEach((_, i) => playSound('draw', i * DRAW_DURATION * getMotionSpeed() / 1000));
  animateFromDeck(cards.map((el, i) => ({ el, time: -i * DRAW_DURATION })));
}

/** flights: [{ el, time }], where time is the current time of the animation (negative = still in the deck) */
function animateFromDeck(flights) {
  const deck = getCenter(document.getElementById('deck-pile'));
  const targets = flights.map(({ el }) => getCenter(el)); // Measure everything before animating
  flights.forEach(({ el, time }, i) => {
    const delay = Math.max(0, -time);
    el.drawAnimation = animateElement(el,
      [
        { transform: `translate(${deck.x - targets[i].x}px, ${deck.y - targets[i].y}px) scale(0.8)`, visibility: 'hidden' },
        { transform: 'none', visibility: 'visible' }
      ],
      { duration: DRAW_DURATION, delay, easing: 'ease-out', fill: 'backwards' }
    );
    if (time > 0) el.drawAnimation.currentTime = time * getMotionSpeed();
  });
}

/** The cards of the hand that are still flying, by hand index: { name, time }. See resumeFlights */
function getHandFlights(handEl) {
  return [...handEl.children].reverse().map(el => {
    const animation = el.drawAnimation;
    const isFlying = animation && animation.playState === 'running';
    return {
      name: el.dataset.card,
      time: isFlying ? ((animation.currentTime || 0) - animation.effect.getTiming().delay) / getMotionSpeed() : null
    };
  });
}

/** The hand was rendered again: the cards that were flying continue from where they were */
function resumeFlights(handEl, oldCards) {
  if (oldCards.every(card => card.time === null)) return;
  const flights = [];
  let i = 0;
  for (const el of [...handEl.children].reverse()) {
    // Cards are removed one at a time and added at the end, so the others keep their order
    while (i < oldCards.length && oldCards[i].name !== el.dataset.card) i++;
    if (i === oldCards.length) break;
    if (oldCards[i].time !== null) flights.push({ el, time: oldCards[i].time });
    i++;
  }
  animateFromDeck(flights);
}

// ===== End of the turn =====
const HARVEST_DURATION = 1000; // ms for the structures to send their resources (default = 1000)
const MEAL_DURATION = 1200;    // ms for the citizens to eat, before the market opens (default = 1200)

let skipUpkeep = () => {};
let isUpkeepSkipped = false;

/** While the end of the turn is shown, an invisible layer blocks the game. Clicking it skips the wait */
function startUpkeep() {
  isUpkeepSkipped = false;
  const overlay = document.getElementById('upkeep-overlay');
  overlay.hidden = false;
  overlay.onclick = () => skipUpkeep();
}

function endUpkeep() {
  document.getElementById('upkeep-overlay').hidden = true;
}

/** Without motion the pauses stay: they are the time to read the numbers. isReading: a text, never faster */
function upkeepPause(duration, isReading = false) {
  if (isUpkeepSkipped) return Promise.resolve();
  const speed = isReading ? 1 : getMotionSpeed() || 1;
  return new Promise(resolve => {
    const timer = setTimeout(resolve, duration * speed);
    skipUpkeep = () => {
      isUpkeepSkipped = true;
      clearTimeout(timer);
      resolve();
    };
  });
}

/** Every structure sends what it produced to the top bar */
function animateHarvest(board) {
  const total = game.getHarvest();
  for (const key of board.structures.keys()) {
    const { resource, amount } = game.getIncome(key);
    if (amount === 0) continue;
    flyResource(resource, amount, getCenter(boardView.tiles.get(key).hex));
  }
  renderResources();
  if (total.gold > 0) playSound('gold');
  for (const name of Object.keys(total)) if (total[name] > 0) floatNumber(name, total[name]);
}

/** The food leaves the top bar, and the villagers without food too */
function animateMeal(eaten, starved) {
  loseResource('food', eaten);
  loseResource('citizens', starved);
  renderResources();
}

function animateSpoiledFood(spoiled) {
  loseResource('food', spoiled, ' spoiled');
  renderResources();
}

/** Icons fall from the top bar, with a red number. Returns whether something was lost */
function loseResource(name, lost, label = '') {
  if (lost <= 0) return false;
  const { x, y } = getCenter(document.getElementById(name).parentElement);
  flyResource(name, -lost, { x, y: y + 150 });
  floatNumber(name, -lost, label);
  return true;
}

/** Show a change (like +4 or -5) under a resource of the top bar */
function floatNumber(name, change, label = '') {
  if (change === 0) return;
  const { x, y } = getCenter(document.getElementById(name).parentElement);
  const el = document.createElement('div');
  el.className = `floating-number ${change > 0 ? 'gain' : 'loss'}`;
  el.textContent = `${change > 0 ? '+' : ''}${change}${label}`;
  document.body.appendChild(el);
  const at = dy => `translate(${x}px, ${y + dy}px) translate(-50%, -50%)`;
  showForAMoment(el,
    [
      { transform: `${at(20)} scale(0.5)`, opacity: 0 },
      { transform: `${at(42)} scale(1.2)`, opacity: 1, offset: 0.2 },
      { transform: `${at(42)} scale(1)`, opacity: 1, offset: 0.8 },
      { transform: `${at(42)} scale(1)`, opacity: 0 }
    ],
    1200, at(42)
  );
}

// ===== Events =====
const EVENT_PAY_DURATION = 900;     // ms for the gold to be paid (default = 900)
const EVENT_HIT_DURATION = 1000;    // ms for the tiles that are hit (default = 1000)
const EVENT_LOSS_DURATION = 1000;   // ms for the resources that are lost (default = 1000)
const EVENT_ICONS = { Wood: '🔥', Axe: '🔥', House: '🔥', House_2: '🔥', House_3: '🔥', Food: '🥀', Food_2: '🥀', Food_3: '🥀', Granary: '🐀', Bridge: '⛈️', Field: '☀️', Expand: '⚔️' };

const BLESSING_ICONS = { Wood: '🌳', Axe: '🌳', House: '🏠', House_2: '🏠', House_3: '🏠', Field: '🌾', Bridge: '🌉', Expand: '🧭' };

function takeEventSnapshot() {
  const tiles = new Map();
  for (const [key, tile] of game.board.tiles) {
    if (tile.owned) tiles.set(key, `${tile.type} ${game.board.structures.get(key)}`);
  }
  return { tiles, resources: takeSnapshot(), apPenalty: game.eventDebuffs.apPenalty };
}

/** Show everything that an event changed: first the tiles, then the resources. Returns whether tiles were hit */
async function animateEvent(before, icon, isPositive = false) {
  if (isPositive) return animateBlessing(before, icon);
  const { board } = game;
  const hits = [...before.tiles.keys()].filter(key => {
    const tile = board.tiles.get(key);
    return !tile.owned || before.tiles.get(key) !== `${tile.type} ${board.structures.get(key)}`;
  });

  if (hits.length > 0) {
    hits.forEach(keepTileInView);
    for (const key of hits) {
      const { hex } = boardView.tiles.get(key);
      hex.classList.add('event-hit');
      shakeTile(key, EVENT_HIT_DURATION);
      popIcon(icon, getCenter(hex));
    }
    await upkeepPause(EVENT_HIT_DURATION);
    hits.forEach(key => boardView.tiles.get(key).hex.classList.remove('event-hit'));
    renderBoard(); // Only now the tiles change
  }

  const losses = Object.keys(RESOURCE_ICONS).map(name => [name, before.resources[name] - game[name]]);
  losses.push(['ap', game.eventDebuffs.apPenalty - before.apPenalty]); // AP lost at the start of the next turn
  const isAnyLost = losses.map(([name, lost]) => loseResource(name, lost)).some(Boolean);
  renderResources();
  if (isAnyLost) await upkeepPause(EVENT_LOSS_DURATION);
  return hits.length > 0;
}

/** Like animateEvent, but the tiles change right away and glow, and the resources arrive */
async function animateBlessing(before, icon) {
  const { board } = game;
  const gifts = board.getOwnedTiles((tile, key) => before.tiles.get(key) !== `${tile.type} ${board.structures.get(key)}`).map(({ q, r }) => `${q},${r}`);
  if (gifts.length > 0) {
    gifts.forEach(keepTileInView);
    renderBoard();
    playSound('build');
    const hexes = gifts.map(key => boardView.tiles.get(key).hex);
    gifts.forEach(jiggleTile);
    hexes.forEach(hex => {
      hex.classList.add('event-gift');
      popIcon(icon, getCenter(hex));
    });
    await upkeepPause(EVENT_HIT_DURATION);
    hexes.forEach(hex => hex.classList.remove('event-gift'));
  }

  const center = getCenter(document.getElementById('board-viewport'));
  const gains = Object.keys(RESOURCE_ICONS).map(name => [name, game[name] - before.resources[name]]).filter(([, gained]) => gained > 0);
  for (const [name, gained] of gains) {
    flyResource(name, gained, center);
    floatNumber(name, gained);
  }
  const extraAP = before.apPenalty - game.eventDebuffs.apPenalty; // At the start of the next turn
  floatNumber('ap', extraAP);
  if (game.gold > before.resources.gold) playSound('gold');
  renderResources();
  if (gains.length > 0 || extraAP > 0) await upkeepPause(EVENT_LOSS_DURATION);
  return gifts.length > 0;
}

function shakeTile(key, duration) {
  if (boardPan.is3D) return board3D.shake(key, duration);
  const { hex, icons } = boardView.tiles.get(key);
  const steps = Math.round(duration / 60);
  const translate = Array.from({ length: steps }, (_, i) => `${i % 2 ? 4 : -4}px 0px`);
  for (const el of [hex, ...icons]) animateElement(el, { translate: ['0px 0px', ...translate, '0px 0px'] }, duration);
}

/** The tile wobbles like jello, together with what is on it */
function jiggleTile(key) {
  if (boardPan.is3D) return board3D.jiggle(key);
  const { hex, icons } = boardView.tiles.get(key);
  const wobble = [[1, 1], [1.22, 0.78], [0.86, 1.16], [1.1, 0.9], [0.95, 1.05], [1, 1]];
  const timing = { duration: 550, easing: 'ease-out' };
  animateElement(hex, { scale: wobble.map(([x, y]) => `${x} ${y}`) }, timing);
  for (const icon of icons) {
    animateElement(icon, { transform: wobble.map(([x, y]) => `translate(-50%, -50%) scale(${x}, ${y}) ${icon.dataset.shape}`) }, timing);
  }
}

/** Show a large icon on a point for a moment */
function popIcon(icon, { x, y }) {
  const el = document.createElement('div');
  el.className = 'flying-icon';
  el.textContent = icon;
  document.body.appendChild(el);
  const at = (dy, scale) => `translate(${x}px, ${y + dy}px) translate(-50%, -50%) scale(${scale})`;
  showForAMoment(el,
    [
      { transform: at(0, 0.3), opacity: 0 },
      { transform: at(-8, 1.7), opacity: 1, offset: 0.25 },
      { transform: at(-8, 1.5), opacity: 1, offset: 0.8 },
      { transform: at(-30, 1.2), opacity: 0 }
    ],
    EVENT_HIT_DURATION, at(-8, 1.5)
  );
}
