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
    this.board = new Board();
    this.deck = new Deck();
  }

  spendAP(cost) {
    if (this.ap >= cost) {
      this.ap -= cost;
      return true;
    }
    return false;
  }

  playCard(cardName, q = null, r = null) {
    const card = CARD_TEMPLATES[cardName] || {ap:1};
    if (!this.spendAP(card.ap)) return false;

    // Simple resource cards
    if (cardName === 'Food') this.food += 5;
    if (cardName === 'Gold') this.gold += 2;
    if (cardName === 'Wood') this.wood += 1;
    if (cardName === 'Stone') this.stone += 1;
    if (cardName === 'Citizen') this.citizens++;

    // Structure placement (very basic)
    if (['House','Field'].includes(cardName) && q !== null) {
      this.board.placeStructure(q, r, cardName);
    }

    // Move to discard
    this.deck.discard.push(this.deck.hand.splice(this.deck.hand.indexOf(cardName), 1)[0]);
    return true;
  }

  endTurn() {
    // Upkeep
    this.food -= this.citizens;
    if (this.food < 0) {
      alert("Your villagers starved! Game Over.");
      return false;
    }

    // Passive income from structures
    let extraFood = 0, extraGold = 0;
    this.board.structures.forEach(type => {
      if (type === 'Field') extraFood += 2;
      if (type === 'House') extraGold += 2;
    });
    this.food += extraFood;
    this.gold += extraGold;

    this.year++;
    this.ap = this.citizens;
    this.deck.draw(5); // new hand
    return true;
  }
}
