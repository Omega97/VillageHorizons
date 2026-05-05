
# Village Horizons


> I want to make a deck-building roguelike indie game with city-building mechanics. The player has to manage resources to create a beautiful, prosperous medieval rural kingdom on an island.

---

## The game 👾

Actions cost Action Points (AP). **Each citizen grants you 1 AP** to spend during each turn.
The game is divided in turns (years), and every turn is divided in 3 phases. 

- Play phase: draw cards from your deck (1 AP), play cards (each one costs AP), and get resources (Food, Gold, Wood, Stone), until you burn all your AP. 
    
- Upkeep phase: At the end of the turn, each villager consumes 1 unit of Food. If they can't, they die. If the village has 0 villagers, you lose. 
    
- Market phase: Spend gold to add cards to your deck, or sell the cards from your deck.
    
- Event phase: A roulette samples a random event, among disasters, discoveries, and special events.

---

## The UI 🏝

The board is a *procedurally generated* hexagonal grid, and the user can see it from above at an angle (like Civ). The tiles are: 
- Prairie 
- Beach 
- Sea 
- Woods

At the bottom of the screen you have: Deck, cards in hand, and a discard pile. Click on the deck to draw (-1AP), and click on the cards to use them.

---

## The cards 🃏


#### Resource

| Name    | Effect      | Resources | AP Cost | Gold Cost |
| ------- | ----------- | --------- | ------- | --------- |
| Gold    |             | +2 Gold   | 1       | 2         |
| Wood    |             | +1 Wood   | 1       | 2         |
| Stone   |             | +1 Stone  | 1       | 2         |
| Food    |             | +5 Food   | 1       | 2         |


#### Structure 

| Name    | Effect          | Resources            | AP Cost | Gold Cost |
| ------- | --------------- | -------------------- | ------- | --------- |
| House   | place a house   | -1 Stone<br>- 1 Wood | 1       | 3         |
| Field   | place a field   | -1 Wood              | 1       | 3         |
| Granary | place a Granary | -1 Stone<br>- 2 Wood | 3       | 5         |

#### Other

| Name    | Effect                                    | Resources | AP Cost | Gold Cost |
| ------- | ----------------------------------------- | --------- | ------- | --------- |
| Citizen | +1 Citizens                               |           | 1       | 4         |
| Axe     | turn a Woods tile <br>into a Prairie tile | +2 Wood   | 1       | 2         |
| Expand  | unlock 5 tiles                            |           | 3       | 5         |
| Draw 3  | Draw 3 cards                              |           | 1       | 10        |

At the beginning of the turn, the player drows 5 cards. The deck starts with 10 cards:
- 2x Food
- Gold
- Wood
- Stone
- Expand
- Field
- House
- Draw 3
- Citizen

---

## Ending the Game

- The game goes on while we still have Citizens. At the end of the Play phase, if your Citizens don't have enough food and they starve, the game ends immediately. 

---

## Structures 🏠

- House: +2 Gold each turn
- Field: +2 Food per turn
- Granary: +1 Food per turn for each adjacent Field

The player starts with 7 tiles; one House and 6 surrounding tiles, one with a Field.

---

This is the basic version of the game. Later we will enrich the game with more interesting features...

---

PROMPT: Make a basic working version of this game for the browser. Write a project structure for the repo, and write down the most important files, and how to make it work.
