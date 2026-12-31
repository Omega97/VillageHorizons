// ===== Event Phase — Disasters from deck draw =====
// An event can also be positive: see blessings.js. Tiles are hit one by one with a chance, resources lose a share.

const EVENT_CHANCE_STEP = 0.05; // How much the event chance grows every year (default = 0.05)
const TILE_HIT_CHANCE = 0.5;    // Chance that each tile at risk is hit by a disaster (default = 0.5)
const RESOURCE_LOSS = 0.5;      // Share of a resource that a disaster takes, rounded up (default = 0.5)
const HIT_TEXT = `has a ${TILE_HIT_CHANCE * 100}% chance to be`;

/** Chance of an event at the end of a year: 0% in year 1, 5% in year 2... 100% from year 21 */
function getEventChance(yearEnded) {
  return Math.min(1, Math.max(0, EVENT_CHANCE_STEP * (yearEnded - 1)));
}

/** The event at the end of a year: how its chance is split between good and bad */
function getEventRisk(year) {
  const chance = getEventChance(year);
  const positive = chance * getPositiveChance();
  return { chance, positive, negative: chance - positive };
}

const EVENT_SKIP_COST = 10; // Gold to avoid the first disaster. Every time it is paid, the next one costs this much more (default = 10)

function getEventSkipCost() {
  return EVENT_SKIP_COST * (game.skips + 1);
}

function drawEventCard(playerCards) {
  if (!playerCards || playerCards.length === 0) return null;
  return playerCards[Math.floor(Math.random() * playerCards.length)];
}

function pickRandom(items) {
  if (!items || items.length === 0) return null;
  return items[Math.floor(Math.random() * items.length)];
}

function shuffleArray(items) {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

function getStructureCount(...types) {
  return game.board.getStructuresOfType(...types).length;
}

/** Like "1 Field" or "3 Fields" */
function formatCount(count, name, plural = `${name}s`) {
  return `${count} ${count === 1 ? name : plural}`;
}

/** Each tile is hit or not on its own, but at least one is (if there are any). Returns the ones that are hit */
function sampleHits(tiles) {
  const hit = tiles.filter(() => Math.random() < TILE_HIT_CHANCE);
  return hit.length > 0 || tiles.length === 0 ? hit : [pickRandom(tiles)];
}

// ----- Resources -----
const RESOURCE_LABELS = { food: 'Food', gold: 'Gold', wood: 'Wood', stone: 'Stone', citizens: 'Citizens' };

/** How much a disaster takes: the last citizen always survives */
function getLoss(name) {
  const loss = Math.ceil(game[name] * RESOURCE_LOSS);
  return name === 'citizens' ? Math.min(loss, game.citizens - 1) : loss;
}

function describeLoss(name) {
  const loss = getLoss(name);
  if (name === 'citizens' && loss === 0) return 'The last Citizen always survives.';
  return loss > 0 ? `You lose ${RESOURCE_LOSS * 100}% of your ${RESOURCE_LABELS[name]}: ${loss}.` : `You have no ${RESOURCE_LABELS[name]} to lose.`;
}

function loseShare(name) {
  const loss = getLoss(name);
  game[name] -= loss;
  if (name === 'citizens') return loss > 0 ? formatCount(loss, 'Citizen lost', 'Citizens lost') : 'The last Citizen survived';
  return loss > 0 ? `-${loss} ${RESOURCE_LABELS[name]}` : `No ${RESOURCE_LABELS[name]} to lose`;
}

const getPanicLoss = () => Math.ceil(game.citizens * RESOURCE_LOSS); // Every citizen gives 1 AP

/** Disaster that takes a share of a resource */
function createLoss(title, icon, name, story) {
  return {
    title,
    describe: () => `${story} ${describeLoss(name)}`,
    apply: () => `${icon} ${title}! ${loseShare(name)}.`
  };
}

// ----- Tiles -----

/** Disaster that destroys structures, or takes a resource if there are none. types: all the structures at risk */
function createDestruction(title, icon, type, plural, resource, story, types = [type]) {
  return {
    title,
    describe: () => (getStructureCount(...types) > 0
      ? `${story} Each ${type} ${HIT_TEXT} destroyed. At least one is.`
      : `There is no ${type} to hit. ${describeLoss(resource)}`),
    apply() {
      const hit = sampleHits(game.board.getStructuresOfType(...types));
      if (hit.length === 0) return `${icon} ${title}! ${loseShare(resource)}.`;
      hit.forEach(({ q, r }) => game.board.removeStructure(q, r));
      return `${icon} ${title}! ${formatCount(hit.length, type, plural)} destroyed.`;
    }
  };
}

const getOwnedForests = () => game.board.getOwnedTiles(tile => tile.type === 'Woods' || tile.type === 'Oak');

/** Owned forests next to a structure, or all of them if there are none */
function getForestsNearStructures() {
  const forests = getOwnedForests();
  const near = forests.filter(({ q, r }) => getHexNeighbors(q, r).some(key => game.board.structures.has(key)));
  return near.length > 0 ? near : forests;
}

/** Disaster that burns forests, or takes Wood if there are none */
function createFire(title, getForests, story) {
  return {
    title,
    describe: () => (getForests().length > 0 ? `${story} ${HIT_TEXT} burned. At least one is.` : `There are no forests to burn. ${describeLoss('wood')}`),
    apply() {
      const hit = sampleHits(getForests());
      if (hit.length === 0) return `🔥 ${title}! ${loseShare('wood')}.`;
      hit.forEach(({ q, r }) => game.board.burnTile(q, r));
      return `🔥 ${title}! ${formatCount(hit.length, 'forest tile')} burned.`;
    }
  };
}

// describe(): what can happen, before it does. apply(): do it, and return what happened
const ADVERSE_EFFECTS = {
  Food: createDestruction('Blight', '🥀', 'Field', 'Fields', 'food', 'A disease hits the crops.'),
  Field: createDestruction('Drought', '☀️', 'Field', 'Fields', 'food', 'It has not rained for months.'),
  House: createDestruction('Urban Fire', '🔥', 'House', 'Houses', 'gold', 'A fire spreads in the village.', HOUSES),
  Granary: createDestruction('Rats', '🐀', 'Granary', 'Granaries', 'food', 'Rats infest the stores.'),
  Bridge: createDestruction('Storm', '⛈️', 'Bridge', 'Bridges', 'wood', 'A storm hits the coast.'),
  Gold: createLoss('Heavy Tax', '💰', 'gold', 'Corrupt officials are in town.'),
  Stone: createLoss('Landslide', '🪨', 'stone', 'A landslide buries your stockpile.'),
  Citizen: createLoss('Plague', '🤒', 'citizens', 'A disease spreads in the village.'),
  Wood: createFire('Wildfire', getOwnedForests, 'Each of your forest tiles, with any structure on it,'),
  Axe: createFire('Uncontrolled Blaze', getForestsNearStructures, 'The fire starts near the buildings. Each forest tile there'),

  Draw_3: {
    title: 'Panic',
    describe: () => `Mass panic: the next turn starts with ${RESOURCE_LOSS * 100}% fewer AP (-${getPanicLoss()}).`,
    apply() {
      const loss = getPanicLoss();
      game.eventDebuffs.apPenalty += loss;
      return `😱 Panic! Next turn: -${loss} AP.`;
    }
  },

  Expand: {
    title: 'Border Raid',
    describe: () => (game.board.getBorderOwnedTilesWithoutStructures().length > 0
      ? `Invaders attack. Each border tile without a structure ${HIT_TEXT} lost. At least one is.`
      : `There are no free border tiles to attack. ${describeLoss('gold')}`),
    apply() {
      const hit = sampleHits(game.board.getBorderOwnedTilesWithoutStructures());
      if (hit.length === 0) return `⚔️ Border Raid! ${loseShare('gold')}.`;
      hit.forEach(({ q, r }) => game.board.unclaimTile(q, r));
      return `⚔️ Border Raid! ${formatCount(hit.length, 'tile')} lost.`;
    }
  }
};

// The better versions of a card have the same disaster
ADVERSE_EFFECTS.Food_2 = ADVERSE_EFFECTS.Food_3 = ADVERSE_EFFECTS.Food;
ADVERSE_EFFECTS.House_2 = ADVERSE_EFFECTS.House_3 = ADVERSE_EFFECTS.House;
