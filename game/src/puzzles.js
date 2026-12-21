/* ==========================================================================
   puzzles.js — Game State, Stages, Codes, Hotspots & Progressive Hints
   All puzzle clues are 100% deducible from the room:
     1. Rug corner -> Brass Key
     2. Brass Key + Desk Drawer -> UV Torch + Archivist's Note
     3. Wall Clock (09:15) -> Floor Safe Dial (0915) -> Ledger Page
     4. Ledger Page (Emerald, Crimson, Cobalt, Amber) + optional UV Wall confirmation
        + Bookshelf Spine Numerals (Emerald=2, Crimson=7, Cobalt=9, Amber=4) -> 2794
     5. Exit Door Keypad (2794) -> Escaped!
   ========================================================================== */

export const SAFE_CODE = '0915';
export const CLOCK_HOUR = 9;
export const CLOCK_MINUTE = 15;

export const BOOK_SPINES = [
  { id: 'book_crimson', colourName: 'Crimson', digit: '7', hex: '#b62b3c', accent: '#f0b86e', shelf: 0, x: 324, y: 120, w: 34, h: 72 },
  { id: 'book_amber',   colourName: 'Amber',   digit: '4', hex: '#cf821d', accent: '#ffe19c', shelf: 1, x: 430, y: 204, w: 34, h: 74 },
  { id: 'book_emerald', colourName: 'Emerald', digit: '2', hex: '#1d8a60', accent: '#c9f5de', shelf: 2, x: 298, y: 292, w: 34, h: 74 },
  { id: 'book_cobalt',  colourName: 'Cobalt',  digit: '9', hex: '#235bb8', accent: '#c2deff', shelf: 2, x: 416, y: 292, w: 34, h: 74 },
];

export const LEDGER_COLOUR_ORDER = ['Emerald', 'Crimson', 'Cobalt', 'Amber'];

/** Derive the exit door code directly from the ledger order and bookshelf spines. */
export function deriveDoorCode() {
  return LEDGER_COLOUR_ORDER.map((colour) => {
    const spine = BOOK_SPINES.find((b) => b.colourName === colour);
    return spine ? spine.digit : '0';
  }).join('');
}

export const DOOR_CODE = deriveDoorCode(); // '2794'

/** Stage identifiers in progression order. */
export const STAGES = {
  FIND_KEY: 'find_key',
  UNLOCK_DRAWER: 'unlock_drawer',
  OPEN_SAFE: 'open_safe',
  UNLOCK_DOOR: 'unlock_door',
  ESCAPED: 'escaped',
};

/** One-sentence HUD objectives per stage (concise so they never truncate). */
export const STAGE_OBJECTIVES = {
  [STAGES.FIND_KEY]: 'Search the workshop for a hidden key to unlock the desk drawer.',
  [STAGES.UNLOCK_DRAWER]: 'Use the brass key to open the locked writing desk drawer.',
  [STAGES.OPEN_SAFE]: 'Find the 4-digit safe code in the room and open the floor safe.',
  [STAGES.UNLOCK_DOOR]: 'Decode the 4-digit folio order to unlock the exit door keypad.',
  [STAGES.ESCAPED]: 'The exit door is open—you have escaped the archive!',
};

/** Escalating 3-tier hints per stage (vague -> clear -> explicit). */
export const STAGE_HINTS = {
  [STAGES.FIND_KEY]: [
    'Look low across the floorboards—something beneath your feet looks slightly curled.',
    'The front-right corner of the burgundy rug is loose. Click the rug to lift it.',
    'Click the burgundy rug to fold back its corner, then click the Brass Key revealed underneath.',
  ],
  [STAGES.UNLOCK_DRAWER]: [
    'That brass key fits one of the workshop’s three locks—check the writing desk.',
    'Look at the center-right drawer beneath the desk blotter, marked with a brass DRAWER plaque.',
    'Select the Brass Key (or click the Desk Drawer directly) to unlock it and recover the items inside.',
  ],
  [STAGES.OPEN_SAFE]: [
    'Read the Archivist’s Note in your inventory—it mentions the exact time the workshop closed.',
    'Check the brass regulator clock on the back wall. Its hands are jammed at a four-digit time (HH:MM).',
    'The wall clock is stopped at 09:15. Click the Floor Safe, set the four brass wheels to 0-9-1-5, and press OPEN.',
  ],
  [STAGES.UNLOCK_DOOR]: [
    'Open the Ledger Page from your inventory to see the colour order—or shine the UV Torch on the dark wall above the desk.',
    'The order is Emerald → Crimson → Cobalt → Amber. Find those four coloured book spines on the bookshelf and note their gilt numbers.',
    'Emerald=2, Crimson=7, Cobalt=9, Amber=4. Click the Exit Door keypad, enter 2794, and press ENTER.',
  ],
  [STAGES.ESCAPED]: [
    'You have already unsealed every lock and escaped the archive! Press Play Again or R to replay.',
  ],
};

/** Create a clean initial game state. */
export function createInitialState() {
  return {
    stage: STAGES.FIND_KEY,
    rugLifted: false,
    keyTaken: false,
    drawerUnlocked: false,
    noteRead: false,
    uvRevealed: false,
    safeUnlocked: false,
    ledgerRead: false,
    doorUnlocked: false,
    inventory: [],
    selectedItem: null,
    activePanel: null, // null | 'note' | 'ledger' | 'uv' | 'safe' | 'keypad' | 'win'
    safeDigits: [0, 0, 0, 0],
    safeFocusIndex: 0,
    keypadDigits: '',
    moves: 0,
    elapsedSeconds: 0,
    lastProgressAt: 0,
    autoHintSentForStage: null,
    hintIndexByStage: {},
    lampPulse: 0,
    message: 'Rain hammers the windowpanes. The workshop door is bolted—inspect the room to find your way out.',
    messageIsHint: false,
  };
}

/** Compute the current stage from boolean flags. */
export function computeStage(state) {
  if (state.doorUnlocked) return STAGES.ESCAPED;
  if (state.safeUnlocked) return STAGES.UNLOCK_DOOR;
  if (state.drawerUnlocked) return STAGES.OPEN_SAFE;
  if (state.keyTaken) return STAGES.UNLOCK_DRAWER;
  return STAGES.FIND_KEY;
}

/** Apply deterministic states for competition screenshot modes (?shot=...). */
export function buildShotState(shotMode) {
  const s = createInitialState();

  if (shotMode === 'cover') {
    s.rugLifted = true;
    s.keyTaken = true;
    s.drawerUnlocked = true;
    s.noteRead = true;
    s.inventory = ['brass_key', 'uv_torch', 'archivist_note'];
    s.stage = STAGES.OPEN_SAFE;
    s.elapsedSeconds = 102; // 01:42
    s.moves = 7;
    s.activePanel = null;
    s.message = "The archivist's note mentions the hour the shop closed—inspect the wall clock and floor safe.";
    return s;
  }

  if (shotMode === 'safe') {
    s.rugLifted = true;
    s.keyTaken = true;
    s.drawerUnlocked = true;
    s.noteRead = true;
    s.inventory = ['brass_key', 'uv_torch', 'archivist_note'];
    s.stage = STAGES.OPEN_SAFE;
    s.safeDigits = [0, 9, 0, 0];
    s.safeFocusIndex = 2;
    s.elapsedSeconds = 136; // 02:16
    s.moves = 10;
    s.activePanel = 'safe';
    s.message = 'Turning the cast-iron safe tumblers—two brass wheels are aligned.';
    return s;
  }

  if (shotMode === 'door') {
    s.rugLifted = true;
    s.keyTaken = true;
    s.drawerUnlocked = true;
    s.noteRead = true;
    s.uvRevealed = true;
    s.safeUnlocked = true;
    s.ledgerRead = true;
    s.inventory = ['brass_key', 'uv_torch', 'archivist_note', 'ledger_page'];
    s.stage = STAGES.UNLOCK_DOOR;
    s.keypadDigits = '27';
    s.elapsedSeconds = 184; // 03:04
    s.moves = 16;
    s.activePanel = 'keypad';
    s.message = 'Entering the four-digit folio cipher into the brass exit keypad.';
    return s;
  }

  if (shotMode === 'win') {
    s.rugLifted = true;
    s.keyTaken = true;
    s.drawerUnlocked = true;
    s.noteRead = true;
    s.uvRevealed = true;
    s.safeUnlocked = true;
    s.ledgerRead = true;
    s.doorUnlocked = true;
    s.inventory = ['brass_key', 'uv_torch', 'archivist_note', 'ledger_page'];
    s.stage = STAGES.ESCAPED;
    s.keypadDigits = DOOR_CODE;
    s.elapsedSeconds = 204; // 03:24
    s.moves = 19;
    s.activePanel = 'win';
    s.message = 'The brass bolts slide free—warm courtyard lantern light floods the workshop!';
    return s;
  }

  return s;
}

/**
 * Interactive hotspots in logical canvas coordinates (1280 x 632).
 * Ordered from highest hit-priority (small/foreground items) to background objects.
 */
export function getHotspots(state) {
  const spots = [];

  // Revealed brass key under the lifted rug corner (highest priority when visible)
  if (state.rugLifted && !state.keyTaken) {
    spots.push({
      id: 'brass_key_floor',
      label: 'Brass Key (Take)',
      x: 842, y: 544, w: 62, h: 42,
      highlightKind: 'item',
    });
  }

  // Four numbered focal book spines (so clicking each gives a clear reading)
  for (const book of BOOK_SPINES) {
    spots.push({
      id: book.id,
      label: `${book.colourName} Folio (No. ${book.digit})`,
      x: book.x - 2, y: book.y - 2, w: book.w + 4, h: book.h + 4,
      highlightKind: 'clue',
      book,
    });
  }

  // Desk lamp (on desk left-center)
  spots.push({
    id: 'desk_lamp',
    label: 'Brass Desk Lamp',
    x: 560, y: 274, w: 94, h: 98,
    highlightKind: 'decor',
  });

  // Desk drawer (center-right of desk)
  spots.push({
    id: 'desk_drawer',
    label: state.drawerUnlocked ? 'Desk Drawer (Open)' : 'Locked Desk Drawer',
    x: 726, y: 398, w: 162, h: 72,
    highlightKind: state.drawerUnlocked ? 'solved' : 'lock',
  });

  // Desk clutter (inkwell, gears, magnifier)
  spots.push({
    id: 'desk_clutter',
    label: 'Horology Tools & Inkwell',
    x: 660, y: 342, w: 224, h: 52,
    highlightKind: 'decor',
  });

  // Floor safe
  spots.push({
    id: 'floor_safe',
    label: state.safeUnlocked ? 'Floor Safe (Open)' : 'Floor Safe (Combination Lock)',
    x: 272, y: 440, w: 168, h: 158,
    highlightKind: state.safeUnlocked ? 'solved' : 'lock',
  });

  // Exit door keypad (specific priority over whole door)
  spots.push({
    id: 'door_keypad',
    label: state.doorUnlocked ? 'Exit Keypad (Unlocked)' : 'Exit Door Keypad',
    x: 974, y: 300, w: 58, h: 92,
    highlightKind: state.doorUnlocked ? 'solved' : 'lock',
  });

  // Exit door
  spots.push({
    id: 'exit_door',
    label: state.doorUnlocked ? 'Open Exit Door' : 'Locked Exit Door',
    x: 1018, y: 84, w: 206, h: 484,
    highlightKind: state.doorUnlocked ? 'solved' : 'lock',
  });

  // Burgundy floor rug
  spots.push({
    id: 'rug',
    label: state.rugLifted ? 'Burgundy Rug (Corner Lifted)' : 'Burgundy Rug',
    x: 530, y: 526, w: 396, h: 86,
    highlightKind: state.rugLifted ? 'decor' : 'clue',
  });

  // Wall regulator clock
  spots.push({
    id: 'wall_clock',
    label: 'Regulator Wall Clock (09:15)',
    x: 546, y: 42, w: 150, h: 160,
    highlightKind: 'clue',
  });

  // Dark wall panel above desk (UV torch target!)
  spots.push({
    id: 'uv_wall',
    label: state.uvRevealed
      ? 'UV Phosphor Inscription (Inspect)'
      : state.selectedItem === 'uv_torch'
        ? 'Shine UV Torch on Shadowed Wall'
        : 'Shadowed Wainscot Panel',
    x: 710, y: 176, w: 212, h: 148,
    highlightKind: state.uvRevealed || state.selectedItem === 'uv_torch' ? 'clue' : 'decor',
  });

  // Framed horology diagram beside clock
  spots.push({
    id: 'wall_blueprint',
    label: 'Horology Lock Blueprint',
    x: 742, y: 54, w: 154, h: 106,
    highlightKind: 'decor',
  });

  // Potted fern on windowsill
  spots.push({
    id: 'window_plant',
    label: 'Potted Fern',
    x: 160, y: 256, w: 66, h: 78,
    highlightKind: 'decor',
  });

  // Rainy workshop window
  spots.push({
    id: 'window',
    label: 'Rain-Streaked Window',
    x: 42, y: 48, w: 186, h: 288,
    highlightKind: 'decor',
  });

  // Bookshelf (fallback around individual spines)
  spots.push({
    id: 'bookshelf',
    label: 'Archive Bookshelf',
    x: 258, y: 48, w: 254, h: 374,
    highlightKind: 'decor',
  });

  return spots;
}

/** Find topmost hotspot under logical canvas coordinates (x, y). */
export function hitTestHotspot(state, x, y) {
  const spots = getHotspots(state);
  for (const spot of spots) {
    if (x >= spot.x && x <= spot.x + spot.w && y >= spot.y && y <= spot.y + spot.h) {
      return spot;
    }
  }
  return null;
}

/** Helper to add an item to inventory without duplicates. */
function addItem(state, itemId) {
  if (!state.inventory.includes(itemId)) {
    state.inventory.push(itemId);
  }
}

/** Mark stage progression and reset idle auto-hint clock. */
function advanceProgress(state, nowSec) {
  const prevStage = state.stage;
  state.stage = computeStage(state);
  if (state.stage !== prevStage) {
    state.lastProgressAt = nowSec;
    state.autoHintSentForStage = null;
  }
}

/**
 * Process a click on a room hotspot.
 * Returns { sound, message, openPanel, progressed }.
 */
export function interactWithHotspot(state, hotspotId, nowSec = 0) {
  state.moves += 1;
  state.messageIsHint = false;

  const prevStage = state.stage;
  let sound = 'click';
  let openPanel = null;
  let message = '';

  // Check if clicking one of the four numbered coloured book spines
  const book = BOOK_SPINES.find((b) => b.id === hotspotId);
  if (book) {
    message = `An archive folio bound in ${book.colourName} leather—a crisp gilt "${book.digit}" is stamped on its spine.`;
    state.message = message;
    return { sound: 'click', message, openPanel: null, progressed: false };
  }

  switch (hotspotId) {
    case 'rug': {
      if (!state.rugLifted) {
        state.rugLifted = true;
        sound = 'rug';
        message = 'You fold back the curled corner of the burgundy rug—a gleaming Brass Key lies on the floorboards!';
      } else if (!state.keyTaken) {
        message = 'The rug corner is folded back. Click the Brass Key glinting underneath to pick it up.';
      } else {
        message = 'A woven burgundy Persian rug. Nothing else is hidden beneath its fringed hem.';
      }
      break;
    }

    case 'brass_key_floor': {
      if (state.rugLifted && !state.keyTaken) {
        state.keyTaken = true;
        addItem(state, 'brass_key');
        state.selectedItem = 'brass_key';
        sound = 'pickup';
        message = 'Picked up the Brass Key! Its small toothed bit should fit the locked writing desk drawer.';
      }
      break;
    }

    case 'desk_drawer': {
      if (!state.drawerUnlocked) {
        const hasKey = state.inventory.includes('brass_key');
        if (hasKey) {
          state.drawerUnlocked = true;
          state.selectedItem = null;
          addItem(state, 'uv_torch');
          addItem(state, 'archivist_note');
          state.noteRead = true;
          sound = 'drawer';
          openPanel = 'note';
          message = "You unlock the desk drawer with the Brass Key! Inside you find a UV Torch and the Archivist's Note.";
        } else {
          sound = 'error';
          message = 'The desk drawer is firmly locked. Its brass keyhole looks like it takes a small desk key.';
        }
      } else {
        sound = 'click';
        openPanel = 'note';
        message = "The desk drawer stands open. You review H. Vance's handwritten note.";
      }
      break;
    }

    case 'uv_wall': {
      const hasUv = state.inventory.includes('uv_torch');
      if (hasUv) {
        state.uvRevealed = true;
        state.selectedItem = null;
        sound = 'uv';
        openPanel = 'uv';
        message = 'You sweep the UV Torch across the shadowed panelling—hidden phosphor writing flares to life!';
      } else {
        sound = 'click';
        message = 'Dark teal wood panelling sits in deep shadow above the desk lamp. Faint chalky residue catches your eye.';
      }
      break;
    }

    case 'floor_safe': {
      if (!state.safeUnlocked) {
        sound = 'click';
        openPanel = 'safe';
        message = 'A heavy cast-iron floor safe with four brass combination wheels.';
      } else {
        sound = 'click';
        openPanel = 'ledger';
        message = 'The floor safe stands open. You inspect the Exit Cipher Ledger recovered from inside.';
      }
      break;
    }

    case 'door_keypad':
    case 'exit_door': {
      if (!state.doorUnlocked) {
        sound = 'click';
        openPanel = 'keypad';
        message = 'A brass numeric keypad guards the heavy oak exit door.';
      } else {
        sound = 'click';
        openPanel = 'win';
        message = 'The workshop exit stands wide open into the lantern-lit courtyard.';
      }
      break;
    }

    case 'wall_clock': {
      sound = 'click';
      message = 'The brass regulator clock is jammed squarely at 09:15. Its second hand trembles endlessly against the stop pin.';
      break;
    }

    case 'desk_lamp': {
      state.lampPulse = 1.0;
      sound = 'click';
      message = 'The brass banker’s lamp casts a warm amber pool across the desk, leaving the upper wainscot wall in shadow.';
      break;
    }

    case 'desk_clutter': {
      sound = 'click';
      message = 'Brass watch gears, a jeweler’s magnifier, and dried iron-gall ink clutter the blotter. Vance left in a hurry.';
      break;
    }

    case 'wall_blueprint': {
      sound = 'click';
      message = 'A framed horology patent showing a four-tumbler safe mechanism—clockmaker craftsmanship throughout.';
      break;
    }

    case 'window': {
      sound = 'click';
      message = 'Cold rain streaks down the dark mullions. Far across the wet cobbles, a distant clocktower glows in the mist.';
      break;
    }

    case 'window_plant': {
      sound = 'click';
      message = 'A potted Boston fern sits on the damp timber sill, its fronds trembling slightly in the draft.';
      break;
    }

    case 'bookshelf': {
      sound = 'click';
      message = 'Rows of horological volumes and archive ledgers—four brightly coloured spines carry prominent gilt numerals.';
      break;
    }

    default: {
      sound = 'click';
      message = 'Quiet wooden floorboards and brass trimmings—keep searching the key fixtures in the room.';
      break;
    }
  }

  advanceProgress(state, nowSec);
  state.message = message;
  if (openPanel) {
    state.activePanel = openPanel;
  }

  return {
    sound,
    message,
    openPanel,
    progressed: state.stage !== prevStage,
  };
}

/** Attempt to unlock the floor safe with the current 4 wheel digits. */
export function submitSafeCode(state, nowSec = 0) {
  state.moves += 1;
  state.messageIsHint = false;

  const entered = state.safeDigits.join('');
  if (entered === SAFE_CODE) {
    state.safeUnlocked = true;
    state.ledgerRead = true;
    addItem(state, 'ledger_page');
    advanceProgress(state, nowSec);
    state.activePanel = 'ledger';
    state.message = 'Click—clack! The floor safe swings open, revealing the Exit Cipher Ledger inside!';
    return { ok: true, sound: 'success', message: state.message };
  }

  state.message = `Combination ${entered.slice(0, 2)}:${entered.slice(2)} will not catch—the tumblers resist.`;
  return { ok: false, sound: 'error', message: state.message };
}

/** Attempt to unlock the exit door with the current keypad digits. */
export function submitDoorCode(state, nowSec = 0) {
  state.moves += 1;
  state.messageIsHint = false;

  if (state.keypadDigits === DOOR_CODE) {
    state.doorUnlocked = true;
    advanceProgress(state, nowSec);
    state.activePanel = 'win';
    state.message = 'The brass door bolts slide free! Warm courtyard light spills into the workshop—you escaped!';
    return { ok: true, sound: 'door_unlock', message: state.message };
  }

  const entered = state.keypadDigits || '(empty)';
  state.keypadDigits = '';
  state.message = `Code ${entered} rejected—the red indicator blinks beside the oak door.`;
  return { ok: false, sound: 'error', message: state.message };
}

/** Get the next escalating hint for the current stage. */
export function requestHint(state, isAutomatic = false) {
  const list = STAGE_HINTS[state.stage] || STAGE_HINTS[STAGES.FIND_KEY];
  let idx = state.hintIndexByStage[state.stage] || 0;

  if (isAutomatic) {
    idx = 0;
  } else {
    state.hintIndexByStage[state.stage] = Math.min(idx + 1, list.length - 1);
  }

  const prefix = isAutomatic ? 'Gentle Hint: ' : `Hint (${idx + 1}/${list.length}): `;
  const text = prefix + list[Math.min(idx, list.length - 1)];
  state.message = text;
  state.messageIsHint = true;
  return text;
}
