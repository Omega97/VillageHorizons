
// Initial deck and hand size
const HAND_SIZE = 5;
const STARTING_DECK = ['Food', 'Gold', 'Wood', 'Stone', 'Expand', 'Field', 'House', 'Draw_3', 'Citizen'];


// ===== Game =====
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

    // Starting owned cards (initial cards, the player's permanent collection)
    this.player_cards = STARTING_DECK

    // Manual initialization for Turn 1
    this._prepareTurn();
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
    const card = CARD_TEMPLATES[cardName] || { ap: 1 };

    // PRE-VALIDATION: Structure placement rules (checked BEFORE spending AP)
    if (['House', 'Field'].includes(cardName)) {
      if (q === null || r === null) return false;

      const tile = this.board.getTile(q, r);

      // Check ownership first
      if (!tile || !tile.owned) {
        alert(`⚠️ You do not own this tile! Expand your territory first.`);
        return false;
      }

      // Check terrain type second
      if (tile.type !== 'Prairie') {
        alert(`⚠️ ${cardName} can only be built on Prairie tiles!`);
        return false;
      }

      // Check if tile is already occupied
      if (this.board.structures.has(`${q},${r}`)) {
        alert(`⚠️ This tile already has a structure!`);
        return false;
      }

    }

    // PRE-VALIDATION: Axe card rules
    if (cardName === 'Axe') {
      if (q === null || r === null) return false;
      const tile = this.board.getTile(q, r);
      if (!tile || !tile.owned) {
        alert(`⚠️ You do not own this tile!`);
        return false;
      }
      if (tile.type !== 'Woods' && tile.type !== 'Oak') {
        alert(`⚠️ Axe can only be used on forest tiles (Woods or Oak)!`);
        return false;
      }
    }


    // 💰 Spend AP only after all validation passes
    if (!this.spendAP(card.ap)) return false;

    // ===== Simple resource cards =====
    if (cardName === 'Food') this.food += 3;
    if (cardName === 'Gold') this.gold += 2;
    if (cardName === 'Wood') this.wood += 1;
    if (cardName === 'Stone') this.stone += 1;
    if (cardName === 'Citizen') this.citizens++;

    // Draw cards (only if deck has cards remaining)
    if (cardName === 'Draw_2' && this.deck.deck.length > 0) {
      this.deck.draw(2);
    }
    if (cardName === 'Draw_3' && this.deck.deck.length > 0) {
      this.deck.draw(3);
    }

    // Structure placement (already validated above)
    if (['House', 'Field'].includes(cardName)) {
      this.board.placeStructure(q, r, cardName);
    }

    // Axe effect: Convert Woods to Prairie & grant Wood
    if (cardName === 'Axe') {
      const tile = this.board.getTile(q, r);
      tile.type = 'Prairie';
      this.wood += 3;
    }

    // Move played card from hand to discard
    const idx = this.deck.hand.indexOf(cardName);
    if (idx !== -1) {
      this.deck.discard.push(this.deck.hand.splice(idx, 1)[0]);
    }
    return true;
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

    // 3. Shuffle
    this.deck.shuffle();

    // 4. Draw starting hand for free
    this.deck.draw(HAND_SIZE);

    // 5. Reset AP
    this.ap = this.citizens;
  }

  // ===== UPKEEP PHASE =====
  endTurn() {

    // 1. Passive income from structures (HARVEST FIRST)
    let extraFood = 0, extraGold = 0;
    this.board.structures.forEach(type => {
      if (type === 'Field') extraFood += 2;
      if (type === 'House') extraGold += 2;
    });
    this.food += extraFood;
    this.gold += extraGold;

    // 2. Food consumption & starvation (CONSUME SECOND)
    const foodConsumed = this.citizens;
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

    // Upkeep report (updated to match chronological order)
    alert(
      `📋 YEAR ${this.year} UPKEEP REPORT:\n` +
      `• Fields harvested: +${extraFood} Food\n` +
      `• Houses taxed: +${extraGold} Gold\n` +
      `• Villagers consumed: -${foodConsumed} Food`
    );

    // 3. Advance year
    this.year++;

    // 4. Prepare next turn (scratches hand, rebuilds deck, shuffles, draws free hand)
    this._prepareTurn();

    return true;

  }

}
