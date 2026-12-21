# The Night Archivist

[![make.fun · best-escape-room-game-20261221-1600](https://make.fun/badge/best-escape-room-game-20261221-1600.svg)](https://make.fun/bounty/best-escape-room-game-20261221-1600?utm_source=github&utm_medium=readme&utm_campaign=best-escape-room-game-20261221-1600)
[![rank](https://make.fun/badge/best-escape-room-game-20261221-1600/NodaSann/the-night-archivist-escape/rank.svg)](https://make.fun/bounty/best-escape-room-game-20261221-1600/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-escape-room-game-20261221-1600)
[![reward](https://make.fun/badge/best-escape-room-game-20261221-1600/NodaSann/the-night-archivist-escape/reward.svg)](https://make.fun/bounty/best-escape-room-game-20261221-1600?utm_source=github&utm_medium=readme&utm_campaign=best-escape-room-game-20261221-1600)

On a rain-lashed midnight, you find yourself sealed inside the workshop of horologist and archivist H. Vance. Every clue needed to escape lies in plain sight inside this single brass-and-ink-teal room: a jammed regulator clock, a tucked corner of a burgundy rug, a locked writing desk, a riveted floor safe, and rows of colour-coded folios. Piece together the archivist's clues, open all three locks, and step out into the lamplit courtyard.

## How to Play

- **Mouse:** Hover over objects in the workshop to highlight interactive hotspots and read labels. Click to inspect, lift, collect, open panels, or use items.
- **Inventory Bar:** Click an item at the bottom to select it for use on a target in the room (or click readable documents like the Note and Ledger to re-open them). Key and UV Torch also auto-apply when you click their matching targets.
- **Keyboard Shortcuts:**
  - `H` — Request a progressive hint for your current objective
  - `R` — Restart the workshop cleanly from the beginning
  - `Esc` — Close any open panel (safe dial, keypad, note, ledger, or UV reveal)
  - `0`–`9`, `Backspace`, `Enter` — Enter digits directly in the safe dial and door keypad panels

## Puzzle Chain (Spoilers)

<details>
<summary>Click to reveal full walkthrough and codes</summary>

1. **Rug & Brass Key:** Click the burgundy floor rug to fold back its corner, revealing a **Brass Key**. Click the key to add it to your inventory.
2. **Desk Drawer:** Use the **Brass Key** on the locked center desk drawer. Inside you recover a **UV Torch** and the **Archivist's Note**, which hints that the floor safe remembers the exact hour and minute the shop closed, and suggests shining violet light above the desk.
3. **Wall Clock & Floor Safe (`0915`):** Inspect the wall regulator clock—its hands are jammed at **09:15**. Click the floor safe to open the four-wheel brass combination dial, set it to **`0915`**, and press **OPEN**. Inside you find the **Ledger Page**.
4. **Bookshelf Folios & UV Confirmation (`2794`):** The **Ledger Page** specifies a four-colour order: **Emerald → Crimson → Cobalt → Amber**. Shining the **UV Torch** on the shadowed wall panel above the desk reveals hidden luminescent ink confirming the exact same colour order. Read the gilt numerals printed on those four coloured book spines on the bookshelf:
   - Emerald = `2`
   - Crimson = `7`
   - Cobalt = `9`
   - Amber = `4`
5. **Exit Door Keypad (`2794`):** Click the exit door keypad, enter **`2794`**, and press **ENTER**. The door swings open into warm courtyard light.

</details>

## Running Locally

Serve the `game/` directory with any static HTTP server (ES modules require HTTP rather than `file://`):

```bash
python3 -m http.server 8000 --directory game
```

Then open `http://127.0.0.1:8000/` in a desktop Chrome browser.

## Repository Structure

```text
.
├── LICENSE
├── README.md
├── main.ts                  # Copies game/ and screenshots/ to output dir and builds dossier.json
├── .makefun/owner.json      # Competition owner wallet metadata
├── vendor/makefun-game.ts   # Competition dossier library (unmodified)
├── screenshots/             # Four 1280x800 JPEG captures of the game
└── game/
    ├── index.html           # Entry page, HUD, inventory bar, and modal panels
    └── src/
        ├── style.css        # Brass, parchment, and ink-teal UI styling
        ├── audio.js         # Synthesized WebAudio sound effects & rain ambience
        ├── inventory.js     # Item catalog, icon renderer, and inventory bar controller
        ├── puzzles.js       # Game state, stages, hotspot definitions, hints, and logic
        ├── scene.js         # Hand-drawn Canvas 2D workshop renderer and idle animations
        └── main.js          # Input wiring, panels, timer, render loop, shot & autotest modes
```

## Technical Note

Everything in **The Night Archivist** is hand-drawn with HTML5 Canvas 2D and paired with procedurally synthesized WebAudio sound effects (rain ambience, clicks, chimes, drawer slide, safe dial ticks, and door locks). It uses system fonts only and loads zero external assets, libraries, or network requests.
