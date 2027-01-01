const STRUCTURES = ['House', 'House_2', 'House_3', 'Field', 'Granary']; // Cards that build something on a Prairie
const STRUCTURE_INCOME = 2; // Food from each Field and Gold from each House, every turn
const CITIZENS_PER_HOUSE = { House: 5, House_2: 10, House_3: 15 }; // Each House raises the population limit (default = 5, 10 and 15)
const HOUSES = Object.keys(CITIZENS_PER_HOUSE); // Everything that counts as a House
const FOOD_PER_HOUSE = 6;     // Each House raises the food limit (default = 6)
const FOOD_PER_GRANARY = 10;  // Each Granary raises the food limit (default = 10)
const GRANARY_INCOME = 1;     // Food from a Granary for each Field next to it, every turn (default = 1)

const AP_PER_TURN = 5; // Action points at the start of every turn, whatever the number of citizens (default = 5)

const FOOD_CARDS = { Food: 3, Food_2: 6, Food_3: 9 }; // Food from each card

// ===== Game =====
class Game {
  constructor() {
    // Initial values for resources
    this.year = 1;
    this.citizens = 5;
    this.era = 1;           // Highest era reached: 1, 2, 3 or 4
    this.maxCitizens = this.citizens; // Highest population so far, for the final result
    this.lastMarketEra = 1; // Era of the last market, to announce the new ones
    this.ap = AP_PER_TURN;
    this.food = 0;
    this.gold = 0;
    this.wood = 0;
    this.stone = 0;

    this.board = new Board();
    this.deck = new Deck();

    // Use data loaded from JSON
    this.player_cards = [...STARTING_DECK];
    this.sold_cards = []; // Sold copies: they never come back to the market
    this.events = 0; // Events so far: the first one is always positive
    this.skips = 0;  // Disasters avoided by paying: each one makes the next more expensive
    this.eventDebuffs = { apPenalty: 0 }; // For the next turn. Below 0: more AP
    // Turn 1 is prepared by main.js: it needs the global game, to know which cards can be used
  }

  /** Called when the citizens grow. Go to the next era when there are enough. An era is never lost, even if citizens die later */
  updateEra() {
    const reached = ERA_POPULATIONS.filter(population => this.citizens >= population).length;
    this.era = Math.max(this.era, reached);
    this.maxCitizens = Math.max(this.maxCitizens, this.citizens);
  }

  /** Maximum number of citizens. If Houses are lost, the citizens in excess stay, but no new ones can come */
  getPopulationLimit() {
    return this.board.getStructuresOfType(...HOUSES).reduce((sum, { type }) => sum + CITIZENS_PER_HOUSE[type], 0);
  }

  /** Maximum amount of food. At the end of the turn, after the citizens eat, the excess spoils */
  getFoodLimit() {
    return FOOD_PER_HOUSE * this.board.getStructuresOfType(...HOUSES).length
      + FOOD_PER_GRANARY * this.board.getStructuresOfType('Granary').length;
  }

  /** All the Fields together never give more Food than the citizens. The oldest Fields come first, so the last ones may give less, or nothing */
  getFieldIncome(key) {
    const fields = [...this.board.structures.keys()].filter(k => this.board.structures.get(k) === 'Field');
    const foodBefore = STRUCTURE_INCOME * fields.indexOf(key);
    return Math.min(STRUCTURE_INCOME, Math.max(0, this.citizens - foodBefore));
  }

  /** What the structure on a tile ("q,r") produces every turn: { resource, amount } */
  getIncome(key) {
    const type = this.board.structures.get(key);
    if (HOUSES.includes(type)) return { resource: 'gold', amount: STRUCTURE_INCOME };
    if (type === 'Field') return { resource: 'food', amount: this.getFieldIncome(key) };
    if (type === 'Granary') {
      const fields = getHexNeighbors(...key.split(',').map(Number)).filter(k => this.board.structures.get(k) === 'Field');
      return { resource: 'food', amount: GRANARY_INCOME * fields.length };
    }
    return { resource: 'food', amount: 0 };
  }

  spendAP(cost) {
    if (this.ap >= cost) {
      this.ap -= cost;
      return true;
    }
    return false;
  }

  // Play a card - now validates ALL costs (AP + resources)
  async playCard(cardName, q = null, r = null, direction = null) {
    const card = CARD_TEMPLATES[cardName];
    if (!card) {
      console.error(`Card not found: ${cardName}`);
      return false;
    }

    // PRE-VALIDATION: Structure placement rules
    if (STRUCTURES.includes(cardName)) {
      if (q === null || r === null) return false;

      const tile = this.board.getTile(q, r);
      if (!tile || !tile.owned) {
        await showAlert(`⚠️ You do not own this tile! Expand your territory first.`);
        return false;
      }
      if (tile.type !== 'Prairie') {
        await showAlert(`⚠️ ${cardName} can only be built on Prairie tiles!`);
        return false;
      }
      if (this.board.structures.has(`${q},${r}`)) {
        await showAlert(`⚠️ This tile already has a structure!`);
        return false;
      }
    }

    // PRE-VALIDATION: Axe card rules
    if (cardName === 'Axe') {
      if (q === null || r === null) return false;
      const tile = this.board.getTile(q, r);
      if (!tile || !tile.owned) {
        await showAlert(`⚠️ You do not own this tile!`);
        return false;
      }
      if (tile.type !== 'Woods' && tile.type !== 'Oak') {
        await showAlert(`⚠️ Axe can only be used on forest tiles (Woods or Oak)!`);
        return false;
      }
    }

    // PRE-VALIDATION: population limit
    if (cardName === 'Citizen' && this.citizens >= this.getPopulationLimit()) {
      await showAlert(`⚠️ No room for more Citizens! Build a House first.`);
      return false;
    }

    // PRE-VALIDATION: food limit
    if (FOOD_CARDS[cardName] && this.food >= this.getFoodLimit()) {
      await showAlert(`⚠️ No room for more Food! Build a House or a Granary first.`);
      return false;
    }

    // === Check resource costs BEFORE spending anything ===
    const affordError = this.getAffordError(card);
    if (affordError) {
      await showAlert(affordError);
      return false;
    }

    // Spend AP
    if (!this.spendAP(card.ap)) {
      await showAlert(`Not enough AP! Need ${card.ap}`);
      return false;
    }

    // Deduct resource costs
    this.payCardCost(card);

    // ===== Card effects =====
    if (FOOD_CARDS[cardName]) this.food = Math.min(this.food + FOOD_CARDS[cardName], this.getFoodLimit());
    if (cardName === 'Gold') this.gold += 2;
    if (cardName === 'Wood') this.wood += 1;
    if (cardName === 'Stone') this.stone += 1;
    if (cardName === 'Citizen') {
      this.citizens++;
      this.updateEra();
    }

    // Draw cards
    if (cardName === 'Draw_3' && this.deck.deck.length > 0) this.deck.draw(3);

    // Structure placement
    if (STRUCTURES.includes(cardName)) {
      this.board.placeStructure(q, r, cardName);
    }

    if (cardName === 'Bridge') this.board.placeBridge(q, r, direction); // The tile is checked by applyBridge

    // Axe effect
    if (cardName === 'Axe') {
      const tile = this.board.getTile(q, r);
      tile.type = 'Prairie';
      this.wood += 3;
    }

    // Move card to discard
    const idx = this.deck.hand.indexOf(cardName);
    if (idx !== -1) {
      this.deck.discard.push(this.deck.hand.splice(idx, 1)[0]);
    }

    return true;
  }

  /** Return an error message if the player cannot afford the card's resource costs. */
  getAffordError(card) {
    const cost = card.cost || {};
    if ((cost.food || 0) > this.food) return `Not enough Food! Need ${cost.food}`;
    if ((cost.gold || 0) > this.gold) return `Not enough Gold! Need ${cost.gold}`;
    if ((cost.wood || 0) > this.wood) return `Not enough Wood! Need ${cost.wood}`;
    if ((cost.stone || 0) > this.stone) return `Not enough Stone! Need ${cost.stone}`;
    return null;
  }

  /** Deduct resource costs from player */
  payCardCost(card) {
    const cost = card.cost || {};
    if (cost.food) this.food -= cost.food;
    if (cost.gold) this.gold -= cost.gold;
    if (cost.wood) this.wood -= cost.wood;
    if (cost.stone) this.stone -= cost.stone;
  }

  /** So that the year starts with as many usable cards as possible. Both parts stay shuffled */
  _putUsableCardsOnTop() {
    const { deck } = this.deck;
    const isUsable = deck.map(canUseCard);
    this.deck.deck = [...deck.filter((_, i) => !isUsable[i]), ...deck.filter((_, i) => isUsable[i])]; // Cards are drawn from the end
  }

  /**
   * Centralized turn preparation:
   * - Scratches hand
   * - Populates deck with a fresh copy of owned cards
   * - Shuffles
   * - Draws HAND_SIZE cards for free
   * - Resets AP
   */
  _prepareTurn() {
    // 1. Scratch current hand & discard
    this.deck.hand = [];
    this.deck.discard = [];

    // 2. Populate deck with a fresh copy of owned cards
    this.deck.deck = [...this.player_cards];

    // 3. Reset AP (apply pending event debuffs)
    const apPenalty = this.eventDebuffs?.apPenalty || 0;
    this.ap = Math.max(0, AP_PER_TURN - apPenalty);
    this.eventDebuffs = { apPenalty: 0 };

    // 4. Shuffle. Which cards are usable depends on the AP
    this.deck.shuffle();
    this._putUsableCardsOnTop();

    // 5. Draw starting hand for free
    this.deck.draw(HAND_SIZE);
  }

  /** What all the structures produce at the end of the turn */
  getHarvest() {
    const harvest = { food: 0, gold: 0 };
    for (const key of this.board.structures.keys()) {
      const { resource, amount } = this.getIncome(key);
      harvest[resource] += amount;
    }
    return harvest;
  }

  /** How much the harvest would grow with a new building on a free tile: also the other buildings can produce more */
  getBuildGain(type, key) {
    const before = this.getHarvest();
    this.board.structures.set(key, type);
    const after = this.getHarvest();
    this.board.structures.delete(key);
    return { food: after.food - before.food, gold: after.gold - before.gold };
  }

  /** What happens at the end of this turn, without changing anything. Used by endTurn() and by the forecast */
  getUpkeep() {
    const harvest = this.getHarvest();
    const available = this.food + harvest.food;
    const eaten = Math.min(available, this.citizens);
    const starved = this.citizens - eaten; // One villager starves for each missing unit of Food
    const spoiled = Math.max(0, available - eaten - this.getFoodLimit());
    return { harvest, eaten, starved, spoiled, food: available - eaten - spoiled, gold: this.gold + harvest.gold };
  }

  // ===== UPKEEP + MARKET PHASE =====
  async endTurn() {
    const { harvest, eaten, starved: starvedCount, spoiled } = this.getUpkeep();

    // 1. Passive income from structures (HARVEST FIRST)
    this.food += harvest.food;
    this.gold += harvest.gold;

    startUpkeep();
    animateHarvest(this.board);
    await upkeepPause(HARVEST_DURATION);

    // 2. Food consumption & starvation
    this.food -= eaten;
    this.citizens -= starvedCount;
    animateMeal(eaten, starvedCount);
    await upkeepPause(MEAL_DURATION);

    // 3. The food that does not fit in the Houses and Granaries spoils
    if (spoiled > 0) {
      this.food -= spoiled;
      animateSpoiledFood(spoiled);
      await upkeepPause(MEAL_DURATION);
    }
    endUpkeep();

    if (this.citizens === 0) {
      showGameOver();
      return false;
    }
    if (starvedCount > 0) {
      await showAlert(`⚠️ Food shortage! ${starvedCount} villager(s) starved to death.`);
    }

    // Advance year
    this.year++;

    // === Market Phase ===
    if (typeof showMarket === 'function') {
      showMarket();
    } else {
      // Fallback if UI not ready
      this._prepareTurn();
      renderAll();
    }

    return true;
  }

}
