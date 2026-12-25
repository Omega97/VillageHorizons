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

function getCenter(el) {
  const rect = el.getBoundingClientRect();
  return { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 };
}

/** Write the resources in the top bar */
function renderResources() {
  for (const name of Object.keys(RESOURCE_ICONS)) {
    document.getElementById(name).textContent = game[name] - incomingResources[name];
  }
}

/** Remember the state before a card is used. See animateChanges */
function takeSnapshot() {
  const snapshot = { deck: game.deck.deck.length };
  for (const name of Object.keys(RESOURCE_ICONS)) snapshot[name] = game[name];
  return snapshot;
}

/** Animate everything that changed since the snapshot: resources to and from a point, and drawn cards */
function animateChanges(before, point) {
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
      counter.animate({ transform: ['scale(1)', 'scale(1.25)', 'scale(1)'] }, 200);
    });
  }
}

function flyIcon(icon, from, to, delay, onArrival = () => {}) {
  const el = document.createElement('div');
  el.className = 'flying-icon';
  el.textContent = icon;
  document.body.appendChild(el);
  const at = ({ x, y }, scale) => `translate(${x}px, ${y}px) translate(-50%, -50%) scale(${scale})`;
  const animation = el.animate(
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
  animateFromDeck(cards.map((el, i) => ({ el, time: -i * DRAW_DURATION })));
}

/** flights: [{ el, time }], where time is the current time of the animation (negative = still in the deck) */
function animateFromDeck(flights) {
  const deck = getCenter(document.getElementById('deck-pile'));
  const targets = flights.map(({ el }) => getCenter(el)); // Measure everything before animating
  flights.forEach(({ el, time }, i) => {
    const delay = Math.max(0, -time);
    el.drawAnimation = el.animate(
      [
        { transform: `translate(${deck.x - targets[i].x}px, ${deck.y - targets[i].y}px) scale(0.8)`, visibility: 'hidden' },
        { transform: 'none', visibility: 'visible' }
      ],
      { duration: DRAW_DURATION, delay, easing: 'ease-out', fill: 'backwards' }
    );
    if (time > 0) el.drawAnimation.currentTime = time;
  });
}

/** The cards of the hand that are still flying, by hand index: { name, time }. See resumeFlights */
function getHandFlights(handEl) {
  return [...handEl.children].reverse().map(el => {
    const animation = el.drawAnimation;
    const isFlying = animation && animation.playState === 'running';
    return {
      name: el.dataset.card,
      time: isFlying ? (animation.currentTime || 0) - animation.effect.getTiming().delay : null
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
