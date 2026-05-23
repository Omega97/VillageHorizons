
// ===== Card pool =====

// name, effect, AP cost, gold cost (when purchasing from the market), type
const CARD_TEMPLATES = {
  Food:    { name: "Food",    effect: "+3 Food",      ap: 1, gold: 2, type: "resource" },
  Gold:    { name: "Gold",    effect: "+2 Gold",      ap: 1, gold: 2, type: "resource" },
  Wood:    { name: "Wood",    effect: "+1 Wood",      ap: 1, gold: 2, type: "resource" },
  Stone:   { name: "Stone",   effect: "+1 Stone",     ap: 1, gold: 2, type: "resource" },
  House:   { name: "House",   effect: "Place House",  ap: 1, gold: 3, type: "structure" },
  Field:   { name: "Field",   effect: "Place Field",  ap: 1, gold: 3, type: "structure" },
  Citizen: { name: "Citizen", effect: "+1 Citizen",   ap: 1, gold: 4, type: "other" },
  Draw_2:  { name: "Draw 2",  effect: "Draw 2 cards", ap: 1, gold: 5, type: "action" },
  Draw_3:  { name: "Draw 3",  effect: "Draw 3 cards", ap: 1, gold: 10, type: "action" },
  Expand:  { name: "Expand",  effect: "Unlock 5 tiles", ap: 3, gold: 5, type: "action" },
  Axe:     { name: "Axe",     effect: "Remove forest", ap: 2, gold: 2, type: "action" },
  // todo add more later
};

class Deck {
  constructor() {
    this.deck = [];
    this.hand = [];
    this.discard = [];
    // Initialization is now handled manually by Game._prepareTurn()
  }

  shuffle() {
    for (let i = this.deck.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [this.deck[i], this.deck[j]] = [this.deck[j], this.deck[i]];
    }
  }

  draw(n = 1) {
    for (let i = 0; i < n; i++) {
      // Strictly draw only if cards remain in the deck.
      // No auto-reshuffling from discard; deck lifecycle is fully managed by Game.
      if (this.deck.length > 0) {
        this.hand.push(this.deck.pop());
      }
    }
  }
}
