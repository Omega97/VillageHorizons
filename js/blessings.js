// ===== Event Phase — Positive effects =====
// The good side of each card. Tiles are helped one by one with a chance, resources grow by a share. See events.js

const POSITIVE_CHANCE = 0.25;  // Chance that an event is positive (default = 0.25). The first event of a game always is
const TILE_GIFT_CHANCE = 0.5;  // Chance that each tile is helped by a positive event (default = 0.5)
const RESOURCE_GAIN = 0.5;     // Share of a resource, or of the room for it, that a positive event gives, rounded up (default = 0.5)
const GIFT_TEXT = `has a ${TILE_GIFT_CHANCE * 100}% chance to`;

function getPositiveChance() {
  return game.events === 0 ? 1 : POSITIVE_CHANCE;
}

const sampleGifts = tiles => tiles.filter(() => Math.random() < TILE_GIFT_CHANCE);

/** Owned Prairies where something can be built */
function getFreePrairies() {
  return game.board.getOwnedTiles((tile, key) => tile.type === 'Prairie' && !game.board.structures.has(key));
}

// ----- Resources -----

/** Food and Citizens fill a share of the free room: after the meal there is often no Food left. The others grow, at least by 1 */
function getGain(name) {
  if (name === 'food') return Math.ceil(Math.max(0, game.getFoodLimit() - game.food) * RESOURCE_GAIN);
  if (name === 'citizens') return Math.ceil(Math.max(0, game.getPopulationLimit() - game.citizens) * RESOURCE_GAIN);
  return Math.max(1, Math.ceil(game[name] * RESOURCE_GAIN));
}

function describeGain(name) {
  const gain = getGain(name);
  const label = RESOURCE_LABELS[name];
  if (gain === 0) return `There is no room for more ${label}.`;
  return name === 'food' || name === 'citizens'
    ? `New ${label} for ${RESOURCE_GAIN * 100}% of the free room: +${gain}.`
    : `You gain ${RESOURCE_GAIN * 100}% more ${label}: +${gain}.`;
}

function gainShare(name) {
  const gain = getGain(name);
  game[name] += gain;
  if (name === 'citizens') game.updateEra();
  return gain > 0 ? `+${gain} ${RESOURCE_LABELS[name]}` : `No room for more ${RESOURCE_LABELS[name]}`;
}

function createGain(title, icon, name, story) {
  return {
    title,
    describe: () => `${story} ${describeGain(name)}`,
    apply: () => `${icon} ${title}! ${gainShare(name)}.`
  };
}

const getInspirationGain = () => Math.ceil(game.citizens * RESOURCE_GAIN); // Every citizen gives 1 AP

// ----- Tiles -----

/** Something new on the free Prairies, or a resource if there are none. improve(tile): change one of them */
function createPrairieGift(title, icon, resource, { story, what, none, improve, result }) {
  return {
    title,
    describe: () => (getFreePrairies().length > 0
      ? `${story} Each of your free Prairies ${GIFT_TEXT} ${what}.`
      : `There are no free Prairies. ${describeGain(resource)}`),
    apply() {
      const free = getFreePrairies();
      if (free.length === 0) return `${icon} ${title}! ${gainShare(resource)}.`;
      const gifts = sampleGifts(free);
      gifts.forEach(improve);
      return `${icon} ${title}! ${gifts.length > 0 ? result(gifts.length) : none}.`;
    }
  };
}

const createBuildingGift = (title, icon, type, resource, story) => createPrairieGift(title, icon, resource, {
  story,
  what: `get a free ${type}`,
  none: `But no ${type} this year`,
  improve: ({ q, r }) => game.board.placeStructure(q, r, type),
  result: count => formatCount(count, `new ${type}`)
});

// describe(): what can happen, before it does. apply(): do it, and return what happened
const POSITIVE_EFFECTS = {
  Food: createGain('Bountiful Harvest', '🍞', 'food', 'The harvest is great this year.'),
  Granary: createGain('Full Stores', '🍞', 'food', 'The stores fill up.'),
  Gold: createGain('Trade Fair', '💰', 'gold', 'Merchants come from far away.'),
  Stone: createGain('Rich Vein', '🪨', 'stone', 'The miners find a rich vein.'),
  House: createBuildingGift('Generous Builders', '🏠', 'House', 'gold', 'Travelling builders offer their work.'),
  Field: createBuildingGift('Gentle Rain', '🌾', 'Field', 'food', 'The rain makes the land fertile.'),
  Wood: createPrairieGift('Regrowth', '🌳', 'wood', {
    story: 'Trees grow again.',
    what: 'become Woods',
    none: 'But no tree has grown this year',
    improve: ({ tile }) => { tile.type = 'Woods'; },
    result: count => `New trees on ${formatCount(count, 'tile')}`
  }),

  Citizen: {
    title: 'Newcomers',
    describe: () => (getGain('citizens') > 0
      ? `New families want to join the village. ${describeGain('citizens')}`
      : `There is no room for new Citizens, so the visitors leave a gift. ${describeGain('food')}`),
    apply: () => `👥 Newcomers! ${gainShare(getGain('citizens') > 0 ? 'citizens' : 'food')}.`
  },

  Draw_3: {
    title: 'Inspiration',
    describe: () => `The village is full of ideas: the next turn starts with ${RESOURCE_GAIN * 100}% more AP (+${getInspirationGain()}).`,
    apply() {
      const gain = getInspirationGain();
      game.eventDebuffs.apPenalty -= gain;
      return `✨ Inspiration! Next turn: +${gain} AP.`;
    }
  },

  Expand: {
    title: 'Explorers',
    describe: () => `Your explorers have a ${TILE_GIFT_CHANCE * 100}% chance to claim a random tile next to your territory.`,
    apply() {
      const key = pickRandom([...getValidTargets(game.board, 'Expand')]);
      if (!key || Math.random() >= TILE_GIFT_CHANCE) return '🧭 Explorers! But they found nothing this year.';
      game.board.claimTile(...key.split(',').map(Number));
      return '🧭 Explorers! A new tile is yours.';
    }
  },

  Bridge: {
    title: 'Calm Sea',
    describe: () => (game.board.getBridgeSites().size > 0
      ? `The sea is calm. There is a ${TILE_GIFT_CHANCE * 100}% chance that a free Bridge is built in a random place.`
      : `There is no place for a new Bridge, but the sea brings some wood. ${describeGain('wood')}`),
    apply() {
      const site = pickRandom([...game.board.getBridgeSites()]);
      if (!site) return `🌊 Calm Sea! ${gainShare('wood')}.`;
      if (Math.random() >= TILE_GIFT_CHANCE) return '🌊 Calm Sea! But no Bridge was built this year.';
      const [key, directions] = site;
      game.board.placeBridge(...key.split(',').map(Number), pickRandom(directions));
      return '🌉 Calm Sea! A new Bridge is built.';
    }
  }
};

// These cards have the same effect
POSITIVE_EFFECTS.Food_2 = POSITIVE_EFFECTS.Food_3 = POSITIVE_EFFECTS.Food;
POSITIVE_EFFECTS.Axe = POSITIVE_EFFECTS.Wood;
POSITIVE_EFFECTS.House_2 = POSITIVE_EFFECTS.House_3 = POSITIVE_EFFECTS.House;
