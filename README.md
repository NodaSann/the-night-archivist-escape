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
2. **Desk Drawer:** Use the **Brass Key** on the locked center desk drawer. Inside you recover a **UV Torch** and the **Archivist's Note**, directing you to shine the violet torch onto the dark slate board above the desk.
3. **UV Slate Board & Floor Safe (`0925`):** Click the dark slate board above the desk (or click the **UV Torch** in inventory) to dim the workshop and project a live UV beam onto the slate. Glowing phosphor handwriting and sketches reveal two rules: **`SAFE = CLOCK + 10m`** and **`EXIT: Count letters of each titled folio`**. The wall regulator clock is jammed at **09:15**; adding 10 minutes gives **`0925`**. Dial **`0925`** on the floor safe and press **OPEN** to unseal the vault and recover the **Exit Cipher Ledger**.
4. **Titled Bookshelf Folios (`3764`):** The **Exit Cipher Ledger** gives the colour order **Emerald → Crimson → Cobalt → Amber**. Inspect the four highlighted English-titled leather volumes on the bookshelf and count the letters in each spine title:
   - Emerald — `ARC` (`3` letters)
   - Crimson — `ECLIPSE` (`7` letters)
   - Cobalt — `ZENITH` (`6` letters)
   - Amber — `HOUR` (`4` letters)
5. **Exit Door Keypad (`3764`):** Click the exit door keypad, enter **`3764`**, and press **ENTER**. The door swings open into warm courtyard light.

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
    ├── assets/              # Bundled local MP3 recordings (Salamander piano + rain)
    └── src/
        ├── style.css        # Brass, parchment, and ink-teal UI styling
        ├── audio.js         # Sample-based WebAudio player (piano notes + crossfaded rain)
        ├── inventory.js     # Item catalog, icon renderer, and inventory bar controller
        ├── puzzles.js       # Game state, stages, hotspot definitions, hints, and logic
        ├── scene.js         # Hand-drawn Canvas 2D workshop renderer and idle animations
        └── main.js          # Input wiring, panels, timer, render loop, shot & autotest modes
```

## Audio Credits

- **Piano samples:** Salamander Grand Piano (Yamaha C5) recorded by Alexander Holm, licensed under [CC-BY 3.0](https://creativecommons.org/licenses/by/3.0/).
- **Rain ambience:** ["1 Minute Rain (Medium)"](https://freesound.org/people/yzhamua/sounds/188655) by yzhamua, licensed under CC0.

## Technical Note

All visuals in **The Night Archivist** are hand-drawn with HTML5 Canvas 2D using system fonts only. Audio is played back via WebAudio `AudioBufferSourceNode` from locally bundled MP3 recordings (real piano samples and crossfade-looped rain ambience, with zero synthesized oscillators or noise generators). Zero external network requests are made at runtime.
