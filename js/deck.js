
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
