class Board {
  constructor() {
    this.tiles = new Map(); // key = "q,r" → tile
    this.structures = new Map();
    this.generateStartingIsland();
  }

  generateStartingIsland() {
    // Center house
    this.placeStructure(0, 0, 'House');
    // 6 surrounding tiles
    for (let i = 0; i < 6; i++) {
      const [dq, dr] = HEX_DIRECTIONS[i];
      this.tiles.set(`${dq},${dr}`, {type: i % 2 === 0 ? 'Prairie' : 'Woods'});
    }
    this.placeStructure(1, 0, 'Field'); // one starting field
  }

  placeStructure(q, r, type) {
    const key = `${q},${r}`;
    this.structures.set(key, type);
    if (!this.tiles.has(key)) this.tiles.set(key, {type: 'Prairie'});
  }

  getTile(q, r) {
    return this.tiles.get(`${q},${r}`);
  }
}