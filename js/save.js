// ====================== SAVED GAME ======================
// The game is saved at the start of every year. After a reload, that year starts again with the same cards.

const SAVE_VERSION = 1; // Increase it when old saves cannot be read any more
const SAVED_NUMBERS = ['year', 'events', 'skips', 'citizens', 'maxCitizens', 'era', 'lastMarketEra', 'ap', 'food', 'gold', 'wood', 'stone'];
const TERRAINS = ['Prairie', 'Beach', 'Sea', 'Deep Sea', 'Woods', 'Oak', 'Mountain'];

function saveGame() {
  const { board, deck } = game;
  const save = {
    version: SAVE_VERSION,
    player_cards: game.player_cards,
    sold_cards: game.sold_cards,
    deck: { deck: deck.deck, hand: deck.hand, discard: deck.discard },
    tiles: [...board.tiles].map(([key, { type, owned, visible }]) => [key, type, Number(owned), Number(visible)]),
    structures: [...board.structures],
    bridges: [...board.bridges]
  };
  for (const name of SAVED_NUMBERS) save[name] = game[name];
  writeStorage('save', save);
}

function deleteSave() {
  writeStorage('save', null);
}

/** The saved game, or null if there is none or it cannot be read */
function loadGame() {
  const save = readStorage('save');
  if (!save) return null;
  try {
    return readSave(save);
  } catch (e) {
    console.warn('The saved game cannot be read, so a new one starts:', e.message);
    deleteSave();
    return null;
  }
}

function readSave(save) {
  const check = (isValid, what) => { if (!isValid) throw new Error(what); };
  const checkCards = cards => check(Array.isArray(cards) && cards.every(id => Object.hasOwn(CARD_TEMPLATES, id)), 'cards');

  check(save.version === SAVE_VERSION, 'version');
  save.events ??= 0; // Games saved before these existed
  save.skips ??= 0;
  for (const name of SAVED_NUMBERS) check(Number.isInteger(save[name]) && save[name] >= 0, name);
  check(save.year >= 1 && save.citizens >= 1 && save.era >= 1 && save.era <= ERA_POPULATIONS.length, 'numbers');
  [save.player_cards, save.sold_cards, save.deck?.deck, save.deck?.hand, save.deck?.discard].forEach(checkCards);

  const loaded = new Game();
  const { board, deck } = loaded;
  const tiles = new Map(save.tiles.map(([key, type, owned, visible]) => {
    check(TERRAINS.includes(type), 'terrain');
    return [key, { type, owned: Boolean(owned), visible: Boolean(visible) }];
  }));
  check([...board.tiles.keys()].every(key => tiles.has(key)), 'map');
  board.tiles = tiles;
  board.structures = new Map(save.structures);
  board.bridges = new Map(save.bridges);
  for (const [key, type] of board.structures) {
    check(tiles.has(key) && [...STRUCTURES, 'Bridge'].includes(type), 'structures');
    check(type !== 'Bridge' || [0, 1, 2].includes(board.bridges.get(key)), 'bridges');
  }
  board.islands = board.findIslands();

  for (const name of SAVED_NUMBERS) loaded[name] = save[name];
  loaded.player_cards = save.player_cards;
  loaded.sold_cards = save.sold_cards;
  Object.assign(deck, { deck: save.deck.deck, hand: save.deck.hand, discard: save.deck.discard });
  return loaded;
}

/** Forget this game and start another one */
function startNewGame() {
  stopHints();
  deleteSave();
  location.reload();
}
