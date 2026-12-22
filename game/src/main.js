/* ==========================================================================
   main.js — Input Wiring, HUD, Modal Panels, Hints, Timer, Loop & Test Modes
   Supports:
     - Normal play (no query)
     - Deterministic screenshot states: ?shot=cover | safe | door | win
     - Headless full-solution verification: ?autotest=1
   ========================================================================== */

import { SoundEngine } from './audio.js';
import { ITEM_CATALOG, InventoryBar } from './inventory.js';
import {
  CLOCK_HOUR,
  CLOCK_MINUTE,
  SAFE_OFFSET_MINUTES,
  BOOK_SPINES,
  LEDGER_COLOUR_ORDER,
  STAGES,
  STAGE_OBJECTIVES,
  buildShotState,
  createInitialState,
  hitTestHotspot,
  interactWithHotspot,
  requestHint,
  submitDoorCode,
  submitSafeCode,
} from './puzzles.js';
import { SCENE_HEIGHT, SCENE_WIDTH, WorkshopScene } from './scene.js';

const AUTO_HINT_IDLE_SECONDS = 60;

/* ==========================================================================
   DOM Element Lookups
   ========================================================================== */
const canvas = document.getElementById('room-canvas');
const ctx = canvas.getContext('2d');
const tooltipEl = document.getElementById('hotspot-tooltip');

const objectiveTextEl = document.getElementById('objective-text');
const timerDisplayEl = document.getElementById('timer-display');
const btnHint = document.getElementById('btn-hint');
const btnRestart = document.getElementById('btn-restart');
const btnSound = document.getElementById('btn-sound');

const messageBarEl = document.getElementById('message-bar');
const messageTextEl = document.getElementById('message-text');
const inventorySlotsEl = document.getElementById('inventory-slots');
const inventoryHintEl = document.getElementById('inventory-selected-hint');

const panelBackdropEl = document.getElementById('panel-backdrop');
const panelEls = {
  note: document.getElementById('panel-note'),
  ledger: document.getElementById('panel-ledger'),
  safe: document.getElementById('panel-safe'),
  keypad: document.getElementById('panel-keypad'),
  win: document.getElementById('panel-win'),
};

const safeChassisEl = document.getElementById('safe-dial-chassis');
const safeFeedbackEl = document.getElementById('safe-feedback');
const btnSafeReset = document.getElementById('btn-safe-reset');
const btnSafeOpen = document.getElementById('btn-safe-open');
const wheelDrumEls = Array.from(document.querySelectorAll('[data-wheel-drum]'));
const wheelStepEls = Array.from(document.querySelectorAll('[data-wheel-step]'));

const keypadBezelEl = document.getElementById('door-keypad-bezel');
const keypadDisplayEl = document.getElementById('keypad-display');
const keypadLedEl = document.getElementById('keypad-led');
const keypadFeedbackEl = document.getElementById('keypad-feedback');
const keypadDigitBtns = Array.from(document.querySelectorAll('[data-kp-digit]'));
const btnKpClear = document.getElementById('btn-kp-clear');
const btnKpEnter = document.getElementById('btn-kp-enter');

const winTimeEl = document.getElementById('win-time');
const winMovesEl = document.getElementById('win-moves');
const btnPlayAgain = document.getElementById('btn-play-again');
const autotestResultEl = document.getElementById('autotest-result');

/* ==========================================================================
   Runtime State & Engines
   ========================================================================== */
const params = new URLSearchParams(window.location.search);
const shotMode = params.get('shot'); // null | 'cover' | 'safe' | 'door' | 'win'
const isAutotest = params.get('autotest') === '1';

const sound = new SoundEngine();
const scene = new WorkshopScene();
const inventoryBar = new InventoryBar(inventorySlotsEl, inventoryHintEl, handleInventoryClick);

let state = shotMode ? buildShotState(shotMode) : createInitialState();
let hoveredHotspot = null;
let lastFrameTs = performance.now();
let animTimeSec = shotMode ? 2.4 : 0; // Deterministic pleasant pose for ?shot= captures
let timerAccSec = 0;

/* ==========================================================================
   Formatting & Sound Dispatch
   ========================================================================== */
function formatTime(totalSeconds) {
  const s = Math.max(0, Math.floor(totalSeconds));
  const mins = Math.floor(s / 60);
  const secs = s % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

function playSoundKey(key) {
  switch (key) {
    case 'rug': sound.playRugLift(); break;
    case 'pickup': sound.playPickup(); break;
    case 'drawer': sound.playDrawerSlide(); break;
    case 'dial': sound.playDialTick(); break;
    case 'uv': sound.playUvHum(); break;
    case 'error': sound.playError(); break;
    case 'success': sound.playSuccess(); break;
    case 'door_unlock': sound.playDoorUnlock(); break;
    default: sound.playClick(); break;
  }
}

function triggerShake(el) {
  if (!el) return;
  el.classList.remove('shake');
  // Force reflow so rapid repeated errors still re-trigger the animation
  void el.offsetWidth;
  el.classList.add('shake');
}

/* ==========================================================================
   UI Synchronization (HUD, Inventory, Panels)
   ========================================================================== */
function syncUI() {
  // Top HUD objective & timer
  objectiveTextEl.textContent = STAGE_OBJECTIVES[state.stage] || STAGE_OBJECTIVES[STAGES.FIND_KEY];
  timerDisplayEl.textContent = formatTime(state.elapsedSeconds);

  // Narration message line
  messageTextEl.textContent = state.message;
  messageBarEl.classList.toggle('hint-flash', Boolean(state.messageIsHint));

  // Bottom inventory bar
  inventoryBar.render(state.inventory, state.selectedItem);

  // Sync Safe Dial UI
  wheelDrumEls.forEach((btn, idx) => {
    btn.textContent = String(state.safeDigits[idx]);
    btn.classList.toggle('active', idx === state.safeFocusIndex);
  });

  // Sync Door Keypad UI
  const padded = state.keypadDigits.padEnd(4, '_').split('').join(' ');
  keypadDisplayEl.textContent = padded;
  keypadLedEl.classList.toggle('unlocked', state.doorUnlocked);

  // Sync Win Stats
  winTimeEl.textContent = formatTime(state.elapsedSeconds);
  winMovesEl.textContent = String(state.moves);

  // Show or hide modal panels
  const active = state.activePanel;
  panelBackdropEl.classList.toggle('hidden', !active);
  for (const [id, el] of Object.entries(panelEls)) {
    el.classList.toggle('hidden', id !== active);
  }

  // Hide room hover tooltip while a panel is open
  if (active) {
    tooltipEl.classList.add('hidden');
    canvas.classList.remove('interactive');
  }
}

function closeActivePanel() {
  if (!state.activePanel) return;
  if (state.activePanel === 'win') {
    // Allow closing win panel to admire the open door, or reopen by clicking door
    state.activePanel = null;
  } else {
    state.activePanel = null;
  }
  playSoundKey('click');
  syncUI();
}

/* ==========================================================================
   Core Gameplay Action Handlers (Used by Both Real Clicks & ?autotest=1)
   ========================================================================== */
function handleHotspotClick(hotspotId, rippleX = null, rippleY = null) {
  if (rippleX !== null && rippleY !== null) {
    scene.spawnRipple(rippleX, rippleY);
  }
  const res = interactWithHotspot(state, hotspotId, state.elapsedSeconds);
  playSoundKey(res.sound);

  if (res.openPanel === 'safe') {
    safeFeedbackEl.textContent = 'Click wheels, arrows, or type digits 0–9.';
    safeFeedbackEl.className = 'instrument-feedback';
  } else if (res.openPanel === 'keypad') {
    keypadFeedbackEl.textContent = 'Enter the 4-digit archive code (or use keyboard 0–9).';
    keypadFeedbackEl.className = 'instrument-feedback';
  }

  syncUI();
  return res;
}

function handleInventoryClick(itemId) {
  const meta = ITEM_CATALOG[itemId];
  if (!meta) return;

  if (meta.kind === 'document' && meta.panelId) {
    state.selectedItem = null;
    state.uvActive = false;
    state.activePanel = meta.panelId;
    if (itemId === 'archivist_note') state.noteRead = true;
    if (itemId === 'ledger_page') state.ledgerRead = true;
    state.messageIsHint = false;
    state.message = `Inspecting ${meta.name}.`;
    playSoundKey('click');
    syncUI();
    return;
  }

  // UV Torch can toggle the live in-scene beam onto the slate board directly
  if (itemId === 'uv_torch') {
    state.activePanel = null;
    handleHotspotClick('uv_wall', 820, 240);
    return;
  }

  // Tool item: toggle active selection
  if (state.selectedItem === itemId) {
    state.selectedItem = null;
    state.message = `Put away ${meta.name}.`;
  } else {
    state.selectedItem = itemId;
    state.message = `Selected ${meta.name} — ${meta.description}`;
  }
  state.messageIsHint = false;
  playSoundKey('click');
  syncUI();
}

function handleSafeWheelStep(index, delta) {
  const i = Math.max(0, Math.min(3, index));
  state.safeDigits[i] = (state.safeDigits[i] + delta + 10) % 10;
  state.safeFocusIndex = i;
  playSoundKey('dial');
  safeFeedbackEl.textContent = `Dial set to ${state.safeDigits[0]}${state.safeDigits[1]}:${state.safeDigits[2]}${state.safeDigits[3]}`;
  safeFeedbackEl.className = 'instrument-feedback';
  syncUI();
}

function handleSafeDigitInput(digit) {
  const d = Number(digit);
  if (!Number.isInteger(d) || d < 0 || d > 9) return;
  state.safeDigits[state.safeFocusIndex] = d;
  state.safeFocusIndex = (state.safeFocusIndex + 1) % 4;
  playSoundKey('dial');
  safeFeedbackEl.textContent = `Dial set to ${state.safeDigits[0]}${state.safeDigits[1]}:${state.safeDigits[2]}${state.safeDigits[3]}`;
  safeFeedbackEl.className = 'instrument-feedback';
  syncUI();
}

function handleSafeReset() {
  state.safeDigits = [0, 0, 0, 0];
  state.safeFocusIndex = 0;
  playSoundKey('dial');
  safeFeedbackEl.textContent = 'Wheels reset to 00:00.';
  safeFeedbackEl.className = 'instrument-feedback';
  syncUI();
}

function handleSafeSubmit() {
  const res = submitSafeCode(state, state.elapsedSeconds);
  playSoundKey(res.sound);
  if (!res.ok) {
    safeFeedbackEl.textContent = res.message;
    safeFeedbackEl.className = 'instrument-feedback error';
    triggerShake(safeChassisEl);
  } else {
    safeFeedbackEl.textContent = 'Safe unlocked!';
    safeFeedbackEl.className = 'instrument-feedback success';
  }
  syncUI();
  return res;
}

function handleKeypadDigit(digit) {
  if (state.doorUnlocked) return;
  if (state.keypadDigits.length >= 4) return;
  state.keypadDigits += String(digit);
  sound.playKeypadBeep(digit);
  keypadFeedbackEl.textContent = 'Enter 4 digits, then press ENTER.';
  keypadFeedbackEl.className = 'instrument-feedback';
  syncUI();
}

function handleKeypadClear() {
  state.keypadDigits = '';
  playSoundKey('click');
  keypadFeedbackEl.textContent = 'Code cleared.';
  keypadFeedbackEl.className = 'instrument-feedback';
  syncUI();
}

function handleKeypadBackspace() {
  if (state.keypadDigits.length === 0) return;
  state.keypadDigits = state.keypadDigits.slice(0, -1);
  playSoundKey('click');
  syncUI();
}

function handleKeypadSubmit() {
  const res = submitDoorCode(state, state.elapsedSeconds);
  playSoundKey(res.sound);
  if (!res.ok) {
    keypadFeedbackEl.textContent = res.message;
    keypadFeedbackEl.className = 'instrument-feedback error';
    triggerShake(keypadBezelEl);
  } else {
    keypadFeedbackEl.textContent = 'Code accepted — exit unsealed!';
    keypadFeedbackEl.className = 'instrument-feedback success';
  }
  syncUI();
  return res;
}

function handleHintRequest(isAutomatic = false) {
  requestHint(state, isAutomatic);
  if (!isAutomatic) {
    playSoundKey('click');
  }
  syncUI();
}

function handleRestart() {
  state = createInitialState();
  hoveredHotspot = null;
  timerAccSec = 0;
  playSoundKey('click');
  syncUI();
}

/* ==========================================================================
   Canvas Pointer Mapping & Mouse Events
   ========================================================================== */
function getCanvasLogicalPoint(event) {
  const rect = canvas.getBoundingClientRect();
  if (rect.width === 0 || rect.height === 0) return null;

  // Account for object-fit: contain letterboxing inside the canvas element
  const elemRatio = rect.width / rect.height;
  const sceneRatio = SCENE_WIDTH / SCENE_HEIGHT;

  let drawW = rect.width;
  let drawH = rect.height;
  let offsetX = 0;
  let offsetY = 0;

  if (elemRatio > sceneRatio) {
    drawW = rect.height * sceneRatio;
    offsetX = (rect.width - drawW) / 2;
  } else {
    drawH = rect.width / sceneRatio;
    offsetY = (rect.height - drawH) / 2;
  }

  const localX = event.clientX - rect.left - offsetX;
  const localY = event.clientY - rect.top - offsetY;
  if (localX < 0 || localY < 0 || localX > drawW || localY > drawH) {
    return null;
  }

  return {
    x: (localX / drawW) * SCENE_WIDTH,
    y: (localY / drawH) * SCENE_HEIGHT,
    cssX: event.clientX - rect.left,
    cssY: event.clientY - rect.top,
  };
}

canvas.addEventListener('mousemove', (ev) => {
  if (state.activePanel) {
    hoveredHotspot = null;
    tooltipEl.classList.add('hidden');
    canvas.classList.remove('interactive');
    return;
  }

  const pt = getCanvasLogicalPoint(ev);
  if (!pt) {
    hoveredHotspot = null;
    tooltipEl.classList.add('hidden');
    canvas.classList.remove('interactive');
    return;
  }

  const spot = hitTestHotspot(state, pt.x, pt.y);
  hoveredHotspot = spot;

  if (spot) {
    canvas.classList.add('interactive');
    tooltipEl.textContent = spot.label;
    tooltipEl.classList.remove('hidden');

    // Clamp tooltip horizontally inside canvas frame
    const frameRect = canvas.parentElement.getBoundingClientRect();
    const clampedX = Math.max(84, Math.min(frameRect.width - 84, pt.cssX));
    const clampedY = Math.max(36, pt.cssY);
    tooltipEl.style.left = `${clampedX}px`;
    tooltipEl.style.top = `${clampedY}px`;
  } else {
    canvas.classList.remove('interactive');
    tooltipEl.classList.add('hidden');
  }
});

canvas.addEventListener('mouseleave', () => {
  hoveredHotspot = null;
  tooltipEl.classList.add('hidden');
  canvas.classList.remove('interactive');
});

canvas.addEventListener('click', (ev) => {
  sound.ensureContext();
  if (state.activePanel) return;

  const pt = getCanvasLogicalPoint(ev);
  if (!pt) return;

  const spot = hitTestHotspot(state, pt.x, pt.y);
  if (spot) {
    handleHotspotClick(spot.id, pt.x, pt.y);
  } else {
    scene.spawnRipple(pt.x, pt.y, 'rgba(228, 186, 103, 0.5)');
    playSoundKey('click');
  }
});

/* ==========================================================================
   DOM Control & Panel Event Listeners
   ========================================================================== */
btnHint.addEventListener('click', () => {
  sound.ensureContext();
  handleHintRequest(false);
});

btnRestart.addEventListener('click', () => {
  sound.ensureContext();
  handleRestart();
});

btnSound.addEventListener('click', () => {
  const on = sound.toggle();
  btnSound.textContent = on ? 'Sound: On' : 'Sound: Off';
  btnSound.setAttribute('aria-pressed', String(on));
  if (on) sound.playClick();
});

btnPlayAgain.addEventListener('click', () => {
  sound.ensureContext();
  handleRestart();
});

document.querySelectorAll('[data-close-panel]').forEach((btn) => {
  btn.addEventListener('click', () => closeActivePanel());
});

panelBackdropEl.addEventListener('click', (ev) => {
  if (ev.target === panelBackdropEl) {
    closeActivePanel();
  }
});

// Safe dial wheel click (increment + focus) and arrow buttons
wheelDrumEls.forEach((btn) => {
  btn.addEventListener('click', () => {
    sound.ensureContext();
    const idx = Number(btn.dataset.wheelDrum);
    handleSafeWheelStep(idx, 1);
  });
});

wheelStepEls.forEach((btn) => {
  btn.addEventListener('click', () => {
    sound.ensureContext();
    const idx = Number(btn.dataset.wheelStep);
    const delta = Number(btn.dataset.delta);
    handleSafeWheelStep(idx, delta);
  });
});

btnSafeReset.addEventListener('click', () => {
  sound.ensureContext();
  handleSafeReset();
});

btnSafeOpen.addEventListener('click', () => {
  sound.ensureContext();
  handleSafeSubmit();
});

// Door keypad buttons
keypadDigitBtns.forEach((btn) => {
  btn.addEventListener('click', () => {
    sound.ensureContext();
    handleKeypadDigit(btn.dataset.kpDigit);
  });
});

btnKpClear.addEventListener('click', () => {
  sound.ensureContext();
  handleKeypadClear();
});

btnKpEnter.addEventListener('click', () => {
  sound.ensureContext();
  handleKeypadSubmit();
});

/* ==========================================================================
   Keyboard Controls (H, R, Esc, Digits, Arrows, Backspace, Enter)
   ========================================================================== */
window.addEventListener('keydown', (ev) => {
  if (ev.metaKey || ev.ctrlKey || ev.altKey) return;

  const key = ev.key;

  if (key === 'Escape') {
    if (state.activePanel) {
      ev.preventDefault();
      closeActivePanel();
    }
    return;
  }

  if (key === 'h' || key === 'H') {
    ev.preventDefault();
    sound.ensureContext();
    handleHintRequest(false);
    return;
  }

  if (key === 'r' || key === 'R') {
    ev.preventDefault();
    sound.ensureContext();
    handleRestart();
    return;
  }

  // Safe dial keyboard support
  if (state.activePanel === 'safe') {
    if (/^[0-9]$/.test(key)) {
      ev.preventDefault();
      handleSafeDigitInput(Number(key));
    } else if (key === 'ArrowUp') {
      ev.preventDefault();
      handleSafeWheelStep(state.safeFocusIndex, 1);
    } else if (key === 'ArrowDown') {
      ev.preventDefault();
      handleSafeWheelStep(state.safeFocusIndex, -1);
    } else if (key === 'ArrowRight') {
      ev.preventDefault();
      state.safeFocusIndex = (state.safeFocusIndex + 1) % 4;
      syncUI();
    } else if (key === 'ArrowLeft' || key === 'Backspace') {
      ev.preventDefault();
      state.safeFocusIndex = (state.safeFocusIndex + 3) % 4;
      syncUI();
    } else if (key === 'Enter') {
      ev.preventDefault();
      handleSafeSubmit();
    }
    return;
  }

  // Door keypad keyboard support
  if (state.activePanel === 'keypad') {
    if (/^[0-9]$/.test(key)) {
      ev.preventDefault();
      handleKeypadDigit(key);
    } else if (key === 'Backspace') {
      ev.preventDefault();
      handleKeypadBackspace();
    } else if (key === 'Enter') {
      ev.preventDefault();
      handleKeypadSubmit();
    }
  }
});

/* ==========================================================================
   Headless Autotest Runner (?autotest=1)
   Plays the entire puzzle chain through the exact same handlers real clicks
   invoke, deriving both codes directly from the room's clock and bookshelf.
   ========================================================================== */
function runAutotest() {
  state = createInitialState();
  syncUI();

  // 1. Lift the burgundy rug corner
  handleHotspotClick('rug', 860, 580);
  // 2. Pick up the revealed brass key
  handleHotspotClick('brass_key_floor', 874, 566);
  // 3. Unlock the desk drawer with the brass key
  handleHotspotClick('desk_drawer', 790, 424);
  // 4. Read the Archivist's Note via inventory
  handleInventoryClick('archivist_note');
  closeActivePanel();

  // 5. Shine the UV Torch on the dark slate wall board (live dimmed room + UV cone)
  handleHotspotClick('uv_wall', 820, 240);
  if (!state.uvActive || !state.uvRevealed) {
    autotestResultEl.hidden = false;
    autotestResultEl.textContent = `FAILED uv reveal | stage=${state.stage}`;
    return;
  }

  // 6. Inspect the wall clock and apply the UV board +10 min offset (09:15 + 10m = 09:25)
  handleHotspotClick('wall_clock', 621, 118);
  const totalMin = CLOCK_HOUR * 60 + CLOCK_MINUTE + SAFE_OFFSET_MINUTES;
  const safeCode = `${String(Math.floor(totalMin / 60) % 24).padStart(2, '0')}${String(totalMin % 60).padStart(2, '0')}`;

  // 7. Open the floor safe panel, dial the derived digits, and submit OPEN
  handleHotspotClick('floor_safe', 350, 520);
  state.safeFocusIndex = 0;
  for (const ch of safeCode) {
    handleSafeDigitInput(Number(ch));
  }
  const safeRes = handleSafeSubmit();
  if (!safeRes.ok) {
    autotestResultEl.hidden = false;
    autotestResultEl.textContent = `FAILED safe unlock | stage=${state.stage}`;
    return;
  }

  // 8. Inspect the Ledger Page & count letters of each titled folio on the bookshelf
  handleInventoryClick('ledger_page');
  closeActivePanel();
  for (const sp of BOOK_SPINES) {
    handleHotspotClick(sp.id, sp.x + 18, sp.y + 40);
  }
  const derivedDoorCode = LEDGER_COLOUR_ORDER.map((colour) => {
    const spine = BOOK_SPINES.find((b) => b.colourName === colour);
    return spine ? String(spine.title.length) : '';
  }).join('');

  // 9. Open the exit door keypad, enter derived digits, and submit ENTER
  handleHotspotClick('door_keypad', 996, 344);
  for (const ch of derivedDoorCode) {
    handleKeypadDigit(ch);
  }
  const doorRes = handleKeypadSubmit();

  autotestResultEl.hidden = false;
  if (doorRes.ok && state.stage === STAGES.ESCAPED) {
    const baseText = `ESCAPED | stage=${state.stage} | uv=${state.uvRevealed} | safe=${safeCode} | door=${derivedDoorCode} | moves=${state.moves}`;
    autotestResultEl.textContent = baseText;
    if (sound.loadPromise) {
      sound.loadPromise.then(() => {
        const st = sound.getLoadedStatus();
        autotestResultEl.dataset.audioLoaded = `${st.totalLoaded}/${st.totalExpected}`;
        autotestResultEl.textContent = `${baseText} | audio=${st.totalLoaded}/${st.totalExpected}`;
      });
    }
  } else {
    autotestResultEl.textContent = `FAILED door unlock | stage=${state.stage}`;
  }
}

/* ==========================================================================
   Main Animation Loop & Timer
   ========================================================================== */
function frame(ts) {
  const dt = Math.min(0.05, Math.max(0, (ts - lastFrameTs) / 1000));
  lastFrameTs = ts;

  if (!shotMode) {
    animTimeSec += dt;
    scene.update(dt, state);

    // Advance elapsed timer & gentle auto-hint check during live play
    if (state.stage !== STAGES.ESCAPED && !isAutotest) {
      timerAccSec += dt;
      if (timerAccSec >= 1) {
        const whole = Math.floor(timerAccSec);
        timerAccSec -= whole;
        state.elapsedSeconds += whole;
        timerDisplayEl.textContent = formatTime(state.elapsedSeconds);

        const idleSec = state.elapsedSeconds - state.lastProgressAt;
        if (idleSec >= AUTO_HINT_IDLE_SECONDS && state.autoHintSentForStage !== state.stage) {
          state.autoHintSentForStage = state.stage;
          handleHintRequest(true);
        }
      }
    }
  } else {
    // Still render slight smooth animation while preserving deterministic layout
    animTimeSec += dt * 0.35;
    scene.update(dt * 0.35, state);
  }

  scene.render(ctx, state, hoveredHotspot, animTimeSec);
  requestAnimationFrame(frame);
}

/* ==========================================================================
   Bootstrap
   ========================================================================== */
syncUI();
scene.render(ctx, state, hoveredHotspot, animTimeSec);

if (isAutotest) {
  runAutotest();
  scene.render(ctx, state, hoveredHotspot, animTimeSec);
}

requestAnimationFrame(frame);
