class Game {
  constructor() {

    // Initial values for resources
    this.year = 1;
    this.citizens = 5;
    this.ap = this.citizens;
    this.food = 0;
    this.gold = 0;
    this.wood = 0;
    this.stone = 0;

    // Initial hand size
    const HAND_SIZE = 5;

    this.board = new Board();
    this.deck = new Deck();

    // Starting deck
    this.player_cards = [
      'Food','Food','Gold','Wood','Stone','Expand','Field','House','Draw_3','Citizen'
    ];
  }

  spendAP(cost) {
    if (this.ap >= cost) {
      this.ap -= cost;
      return true;
    }
    return false;
  }

  // Play a card
  playCard(cardName, q = null, r = null) {
    const card = CARD_TEMPLATES[cardName] || {ap:1};
    if (!this.spendAP(card.ap)) return false;

    // Simple resource cards
    if (cardName === 'Food') this.food += 5;
    if (cardName === 'Gold') this.gold += 2;
    if (cardName === 'Wood') this.wood += 1;
    if (cardName === 'Stone') this.stone += 1;
    if (cardName === 'Citizen') this.citizens++;

    // Only draw if deck has cards
    if (cardName === 'Draw_2') {
      this.deck.draw(2);
    }

    // Only draw if deck has cards
    if (cardName === 'Draw_3') {
      this.deck.draw(3);
    }

    // Structure placement
    if (['House', 'Field'].includes(cardName) && q !== null) {
      this.board.placeStructure(q, r, cardName);
    }

    // Move played card to discard
    const idx = this.deck.hand.indexOf(cardName);
    if (idx !== -1) {
      this.deck.discard.push(this.deck.hand.splice(idx, 1)[0]);
    }
    return true;
  }

  // END OF TURN: Upkeep & Starvation only
  _runUpkeep() {
    // 1. Each citizen consumes 1 Food
    this.food -= this.citizens;

    // 2. Handle starvation if food goes negative
    if (this.food < 0) {
      const starved = Math.abs(this.food);
      this.citizens = Math.max(0, this.citizens - starved);
      this.food = 0;
      if (starved > 0) alert(`⚠️ ${starved} villager(s) starved!`);
      if (this.citizens <= 0) {
        alert("🏚️ Game Over! Your village has perished.");
        location.reload();
        return false;
      }
    }

    // 3. Passive income from structures
    let extraFood = 0, extraGold = 0;
    this.board.structures.forEach(type => {
      if (type === 'Field') extraFood += 2;
      if (type === 'House') extraGold += 2;
    });
    this.food += extraFood;
    this.gold += extraGold;

    return true;
  }

  // BEGINNING OF TURN: Prepare deck from player_cards
  _startTurn() {
    // 1. Return all hand cards to discard pile
    this.deck.discard.push(...this.deck.hand);
    this.deck.hand = [];

    // 2. Build fresh deck from player_cards + discard (all owned cards)
    this.deck.deck = [...this.player_cards, ...this.deck.discard];
    this.deck.discard = [];
    this.deck.shuffle();

    // 3. Draw starting hand
    this.deck.draw(HAND_SIZE);

    // 4. Reset AP to citizen count
    this.ap = this.citizens;
  }

  // MAIN: End current turn → upkeep → advance year → start next turn
  endTurn() {

    // Save the initial consumption amount for the visual summary report
    const foodConsumed = this.citizens;

    // 1. Upkeep: Food consumption & starvation
    this.food -= this.citizens;
    if (this.food < 0) {
      const starvedCount = Math.abs(this.food);
      this.citizens = Math.max(0, this.citizens - starvedCount);
      this.food = 0;

      if (this.citizens > 0) {
        alert(`⚠️ Food shortage! ${starvedCount} villager(s) starved to death.`);
      } else {
        alert("🏚️ Game Over! All your villagers have starved and your village has perished.");
        location.reload();
        return false;
      }
    }

    // 2. Passive income from structures
    let extraFood = 0, extraGold = 0;
    this.board.structures.forEach(type => {
      if (type === 'Field') extraFood += 2;
      if (type === 'House') extraGold += 2;
    });
    this.food += extraFood;
    this.gold += extraGold;

    // NEW FEATURE: Explicitly show the player the upkeep breakdown before redrawing
    alert(
      `📋 YEAR ${this.year} UPKEEP REPORT:\n` +
      `• Villagers consumed: -${foodConsumed} Food\n` +
      `• Fields harvested: +${extraFood} Food\n` +
      `• Houses taxed: +${extraGold} Gold`
    );

    // 3. Recycle unplayed hand cards to discard
    this.deck.discard.push(...this.deck.hand);
    this.deck.hand = [];

    // 4. Advance turn
    this.year++;
    this.ap = this.citizens;

    // 5. Draw fresh hand (Deck.draw() auto-reshuffles if deck empty)
    this.deck.draw(HAND_SIZE);
    return true;
  }

}
