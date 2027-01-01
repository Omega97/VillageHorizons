
# Village Horizons

> A deck-building roguelike indie game with city-building mechanics. The player has to manage resources to create a beautiful, prosperous medieval rural kingdom on an island.

---

## The game

Actions cost Action Points (AP). **You get 5 AP every turn**, whatever the number of citizens.
The game is divided in turns (years), and every turn is divided in phases:
- City-building phase: draw cards from your deck (1 AP), play cards (each one costs AP), and get resources (Food, Gold, Wood, Stone), until you burn all your AP.  
- Upkeep phase: At the end of the turn, each villager consumes 1 unit of Food. If they can't, they die. The Food left that does not fit in the Houses and Granaries spoils. If the village has 0 villagers, you lose.
- Market phase: Buy 1 card for your deck, or sell 1 card from it for 1 Gold. The market sells the cards of the current era and of the previous ones: era I from the start, era II when you reach 20 Citizens, era III when you reach 40, era IV when you reach 60. An era is never lost, even if Citizens die later. There are only 1 or 2 copies of each card, and the market only offers the ones you don't own. A copy that you sell leaves the game for good: the market never offers it again.
- Event phase: A random card from your deck may cause an event instead of its normal effect. The chance is 0% in the first year and grows by 5% every year, up to 100%. The first event of a game is always positive. After that, 1 event out of 4 is positive, and the others are disasters. Every card has both a positive effect and a disaster. Tiles are hit or helped one by one, with a 50% chance each (a disaster always hits at least one, if there are any). Resources, Citizens and AP go down or up by 50%, while new Food and new Citizens fill 50% of the free room. Before a disaster happens, you can pay to avoid it: 10 Gold the first time, and 10 more every time you do it.

---

## The UI

The board is a *procedurally generated* hexagonal grid, and the user can see it from above at an angle (like *Civilization*). The tiles are: 
- Prairie 
- Beach 
- Sea 
- Deep Sea
- Woods
- Oak
- Mountain

At the bottom of the screen you have: Deck, cards in hand, and a discard pile. Click on the deck to draw (-1AP), and click on the cards (or drag them onto the board) to use them. The panel at the top right shows what the selected card does. If a card can't be used, click on it to read why. The turn ends by itself when there is nothing useful left to do: no card can be used, and you can't draw, or you would have no AP left to use the new card. The Deck button at the top right (or Tab) shows all the cards you own, also in the market, with the ones already drawn this year shaded: press any key to close the window (or tap, on a phone). Drag the map to move it, and use the mouse wheel to zoom.

The board is drawn in 3D with [three.js](https://threejs.org): waves that mirror the land and the sky, shadows, moving clouds, sunbeams in the mist, trees in the wind, smoke from the chimneys. The quality adapts to the device. If it is still too slow, or if the browser cannot do 3D, the game shows the flat board, which can also be chosen in the menu.

The top bar also shows what comes next: in brackets, the change of Food and Gold at the end of the turn (red if someone will starve, orange if Food will spoil), then the chance of a disaster and of a good event this year, and the Citizens needed for the next era. End Turn asks for a confirmation only if someone will starve and you can still do something.

The game is saved in your browser at the start of every year, so you can close the page and continue later. The menu (⚙️ or M) starts a new game, lists the controls, and changes the volume of the sounds, chooses the 3D or the 2D board, turns on the tilt-shift (a blur above and below the middle, which makes the island look like a small model), and makes the animations faster or turns them off: they are already off if your system asks for less motion. Your best result is remembered.

In the first game, a few hints explain the first steps (H skips them). While a card needs a tile, an arrow goes from the card to the tile, and the building is shown there with what it would give every turn.

Phones and tablets: tap a card to read what it does, and tap it again to play it (or drag it onto the board). Drag the map with one finger, and zoom with two. To try it on your phone, start `run-game-phone.bat` on a computer in the same Wi-Fi, and open the address it shows.

Keyboard (W A S D work like the arrows): Left / Right or 1-9 to select a card, Space or Enter to use it, F to draw a card, Escape to cancel. The deck comes before the first card, and End Turn after the last one. When no card can be used, Space draws a card, or ends the turn if you can't draw. Space also presses OK and Continue. When a disaster comes, Left and Right choose between Pay and Continue. In the market, use the arrows to select an item, Space or Enter to press it, and Escape to skip.

The map works with the keyboard too: use a card that needs a tile, move to a suitable tile, and press Space or Enter to place it. The arrows and Q / E move along the three directions of the hexagons. Press Up from your hand to look around the map, and Escape to go back.

---

## The cards


#### Resource

| Name | Era | Copies | Effect | Resources | AP Cost | Gold Cost |
|---|---|---|---|---|---|---|
| Gold | I | 2 | - | +2 Gold | 1 | 2 |
| Wood | I | 2 | - | +1 Wood | 1 | 2 |
| Stone | I | 2 | - | +1 Stone | 1 | 2 |
| Food | I | 2 | - | +3 Food | 1 | 2 |
| Food II | II | 2 | - | +6 Food | 1 | 4 |
| House III | III | 2 | place a House III | -3 Wood, -2 Stone | 1 | 7 |
| Food III | III | 2 | - | +9 Food | 1 | 6 |


#### Structure

| Name | Era | Copies | Effect | Resources | AP Cost | Gold Cost |
|---|---|---|---|---|---|---|
| House | I | 2 | place a house | -1 Wood | 1 | 3 |
| Field | I | 2 | place a field | -1 Wood | 1 | 3 |
| House II | II | 2 | place a House II | -2 Wood, -1 Stone | 1 | 5 |
| Granary | II | 2 | place a granary | -2 Wood, -1 Stone | 3 | 5 |
| Bridge | IV | 1 | cross a tile of water | -3 Wood | 2 | 5 |


#### Other

| Name | Era | Copies | Effect | Resources | AP Cost | Gold Cost |
|---|---|---|---|---|---|---|
| Citizen | I | 2 | +1 Citizen (if there is room) | -2 Food | 1 | 4 |
| Expand | I | 2 | claim 1 adjacent tile | - | 3 | 5 |
| Axe | II | 2 | turn a Woods tile into a Prairie tile | +3 Wood | 2 | 2 |
| Draw 3 | III | 1 | draw 3 cards | - | 1 | 10 |


At the beginning of the turn, the player draws 4 cards. The cards that can be used right away are on top of the deck, so the hand has as many of them as possible. The deck starts with 7 cards:
- Food
- Gold
- Wood
- Stone
- Field
- House
- Citizen

---

## Ending the Game

- The game goes on while we still have Citizens. At the end of each turn, one Citizen starves for each missing unit of Food. If no Citizens are left, the game ends.

---

## Structures 🏠

- House: +2 Gold each turn, and room for 5 Citizens (the population limit) and 6 Food (the food limit)
- House II and House III: like a House, but with room for 10 and 15 Citizens. They count as Houses for the events
- Field: +2 Food per turn, but all the Fields together never give more Food than the number of Citizens
- Bridge: goes on a tile of water, between your land and more land on the opposite side. The tile becomes yours, and Expand can go on from there. If it can go in more than one direction, choose one of its ends too. Other islands can only be claimed after a Bridge reaches them, and water only if it is next to land
- Granary: +1 Food per turn for each Field next to it, and room for 10 Food

The player starts with 7 tiles; one House and 6 surrounding tiles, two with a Field.

---

## The code

There is nothing to install or build: `run-game.bat` starts a local server and opens the game.

- `js/board.js`: the rules of the map, and the flat board made of HTML. With the 3D board on, it is invisible but still receives the clicks.
- `js/board3d/`: the 3D board. `main.js` is the camera and the drawing loop, `scene.js` puts the objects on the tiles, `models.js` makes their shapes, `materials.js` has the colors, the water and the sky, `lighting.js` makes the sunbeams and the mist. It reads the flat board and never changes the game.
- `tools/cards/make_cards.py`: draws the cards and the cloth of the market, all in the same style, from the pictures in `tools/cards/originals`. Use it to add a new card.
- `js/vendor/three/`: three.js r188 (MIT license), minified with esbuild, so that the game also works without Internet.

---

This is the basic version of the game. Later we will enrich the game with more interesting features...


#cozy #strategy #city-builder #deck-building #roguelike
