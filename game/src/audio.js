/* ==========================================================================
   audio.js — Sample-Based WebAudio Player (Real Recordings Only)
   Plays real Salamander Grand Piano MP3 samples and a crossfade-looped real
   rain recording via AudioBufferSourceNode. Zero oscillators or synthetic
   noise buffers; gracefully silent if muted or if any asset fails to load.
   ========================================================================== */

const PIANO_NOTES = ['A2', 'C3', 'Ds3', 'Fs3', 'A3', 'C4', 'Ds4', 'Fs4', 'A4', 'C5', 'A5'];
const KEYPAD_SCALE = ['C3', 'Ds3', 'Fs3', 'A3', 'C4', 'Ds4', 'Fs4', 'A4', 'C5', 'A5'];
const DS5_RATE_FROM_C5 = Math.pow(2, 3 / 12); // +3 semitones from C5 -> Ds5

const RAIN_PATH = './assets/rain.mp3';
const RAIN_GAIN = 0.16;
const RAIN_CROSSFADE_SEC = 2.5;
const MASTER_GAIN = 0.72;
const FIRST_CLICK_WINDOW_MS = 450;

export class SoundEngine {
  constructor() {
    this.enabled = true;
    this.ctx = null;
    this.masterGain = null;
    this.rainBus = null;

    this.pianoBuffers = new Map();
    this.rainBuffer = null;

    this.loadingStarted = false;
    this.loadPromise = null;

    this.rainLoopActive = false;
    this.rainTimerId = null;
    this.rainSources = new Set();
  }

  /** Lazily create/resume the AudioContext and begin decoding local MP3 samples. */
  ensureContext() {
    if (!this.enabled) return null;
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return null;

    if (!this.ctx) {
      try {
        this.ctx = new AudioCtx();
        this.masterGain = this.ctx.createGain();
        this.masterGain.gain.value = this.enabled ? MASTER_GAIN : 0.0001;
        this.masterGain.connect(this.ctx.destination);

        this.rainBus = this.ctx.createGain();
        this.rainBus.gain.value = 1;
        this.rainBus.connect(this.masterGain);
      } catch {
        return null;
      }
    }

    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }

    if (!this.loadingStarted) {
      this.loadPromise = this.loadAllSamples();
    } else if (this.rainBuffer && !this.rainLoopActive) {
      this.startRainLoop();
    }

    return this.ctx;
  }

  /** Fetch and decode all same-origin MP3 recordings once. */
  async loadAllSamples() {
    if (!this.ctx) return;
    this.loadingStarted = true;

    const pianoTasks = PIANO_NOTES.map((note) =>
      this.fetchAndDecode(`./assets/piano/${note}.mp3`).then((buf) => {
        if (buf) this.pianoBuffers.set(note, buf);
      })
    );

    const rainTask = this.fetchAndDecode(RAIN_PATH).then((buf) => {
      if (buf) {
        this.rainBuffer = buf;
        if (this.enabled && !this.rainLoopActive) {
          this.startRainLoop();
        }
      }
    });

    await Promise.allSettled([...pianoTasks, rainTask]);
  }

  /** Fetch a relative asset URL and decode it into an AudioBuffer. */
  async fetchAndDecode(relativeUrl) {
    if (!this.ctx) return null;
    try {
      const response = await fetch(relativeUrl);
      if (!response.ok) return null;
      const arrayBuf = await response.arrayBuffer();
      return await this.ctx.decodeAudioData(arrayBuf);
    } catch {
      return null;
    }
  }

  /** Report how many real audio buffers have decoded (useful for verification). */
  getLoadedStatus() {
    return {
      pianoLoaded: this.pianoBuffers.size,
      pianoTotal: PIANO_NOTES.length,
      rainLoaded: Boolean(this.rainBuffer),
      totalLoaded: this.pianoBuffers.size + (this.rainBuffer ? 1 : 0),
      totalExpected: PIANO_NOTES.length + 1,
    };
  }

  /** Toggle master audio and rain ambience on or off cleanly. */
  setEnabled(on) {
    this.enabled = Boolean(on);
    if (!this.ctx || !this.masterGain) {
      if (this.enabled) {
        this.ensureContext();
      }
      return this.enabled;
    }

    const now = this.ctx.currentTime;
    this.masterGain.gain.cancelScheduledValues(now);
    this.masterGain.gain.setTargetAtTime(this.enabled ? MASTER_GAIN : 0.0001, now, 0.06);

    if (this.enabled) {
      if (this.ctx.state === 'suspended') {
        this.ctx.resume().catch(() => {});
      }
      if (!this.loadingStarted) {
        this.loadPromise = this.loadAllSamples();
      } else if (this.rainBuffer && !this.rainLoopActive) {
        this.startRainLoop();
      }
    } else {
      this.stopRainLoop();
    }

    return this.enabled;
  }

  toggle() {
    return this.setEnabled(!this.enabled);
  }

  /**
   * Start seamless crossfaded playback of the real rain recording using
   * overlapping AudioBufferSourceNode segments with smooth gain ramps.
   */
  startRainLoop() {
    if (!this.ctx || !this.rainBus || !this.rainBuffer || this.rainLoopActive) return;
    const duration = this.rainBuffer.duration;
    if (!Number.isFinite(duration) || duration <= 0.5) return;

    this.rainLoopActive = true;
    const fade = Math.min(RAIN_CROSSFADE_SEC, duration * 0.2);
    const step = Math.max(0.5, duration - fade);

    const scheduleSegment = (startTime) => {
      if (!this.rainLoopActive || !this.ctx || !this.rainBuffer) return;

      try {
        const src = this.ctx.createBufferSource();
        src.buffer = this.rainBuffer;

        const env = this.ctx.createGain();
        env.gain.setValueAtTime(0.0001, startTime);
        env.gain.linearRampToValueAtTime(RAIN_GAIN, startTime + fade);
        env.gain.setValueAtTime(RAIN_GAIN, startTime + duration - fade);
        env.gain.linearRampToValueAtTime(0.0001, startTime + duration);

        src.connect(env);
        env.connect(this.rainBus);

        this.rainSources.add(src);
        src.onended = () => {
          this.rainSources.delete(src);
          try {
            src.disconnect();
            env.disconnect();
          } catch {
            // Ignore cleanup errors
          }
        };

        src.start(startTime);
        src.stop(startTime + duration + 0.05);

        const nextStart = startTime + step;
        const waitMs = Math.max(100, (nextStart - this.ctx.currentTime - 0.6) * 1000);
        this.rainTimerId = window.setTimeout(() => {
          scheduleSegment(Math.max(nextStart, this.ctx ? this.ctx.currentTime + 0.05 : nextStart));
        }, waitMs);
      } catch {
        this.rainLoopActive = false;
      }
    };

    scheduleSegment(this.ctx.currentTime + 0.05);
  }

  /** Stop scheduled crossfade rain segments cleanly on mute. */
  stopRainLoop() {
    this.rainLoopActive = false;
    if (this.rainTimerId !== null) {
      window.clearTimeout(this.rainTimerId);
      this.rainTimerId = null;
    }
    for (const src of this.rainSources) {
      try {
        src.stop();
      } catch {
        // Ignore already-stopped nodes
      }
    }
    this.rainSources.clear();
  }

  /**
   * Play a single real Salamander Grand Piano sample with smooth envelope.
   * If called during initial decode on the very first click, replays once ready
   * within a short freshness window; silently skipped if unavailable.
   */
  playNote(noteName, { gain = 0.2, delay = 0, duration = 0.8, rate = 1 } = {}) {
    const ctx = this.ensureContext();
    if (!ctx || !this.masterGain || !this.enabled) return;

    const buffer = this.pianoBuffers.get(noteName);
    if (!buffer) {
      if (this.loadPromise) {
        const requestedAt = performance.now();
        this.loadPromise.then(() => {
          if (!this.enabled) return;
          if (performance.now() - requestedAt <= FIRST_CLICK_WINDOW_MS) {
            const readyBuf = this.pianoBuffers.get(noteName);
            if (readyBuf) {
              this.triggerBuffer(readyBuf, { gain, delay, duration, rate });
            }
          }
        });
      }
      return;
    }

    this.triggerBuffer(buffer, { gain, delay, duration, rate });
  }

  /** Low-level AudioBufferSourceNode playback helper. */
  triggerBuffer(buffer, { gain = 0.2, delay = 0, duration = 0.8, rate = 1 }) {
    if (!this.ctx || !this.masterGain || !this.enabled) return;
    try {
      const t0 = this.ctx.currentTime + Math.max(0, delay);
      const src = this.ctx.createBufferSource();
      src.buffer = buffer;
      if (rate !== 1) {
        src.playbackRate.setValueAtTime(rate, t0);
      }

      const env = this.ctx.createGain();
      const stopAt = Math.min(duration, buffer.duration / Math.max(0.25, rate));
      const fadeOutStart = Math.max(0.03, stopAt * 0.55);

      env.gain.setValueAtTime(0.0001, t0);
      env.gain.linearRampToValueAtTime(gain, t0 + 0.01);
      env.gain.setValueAtTime(gain, t0 + fadeOutStart);
      env.gain.exponentialRampToValueAtTime(0.0001, t0 + Math.max(0.06, stopAt));

      src.connect(env);
      env.connect(this.masterGain);

      src.start(t0);
      src.stop(t0 + Math.max(0.08, stopAt) + 0.03);
    } catch {
      // Gracefully silent on playback failure
    }
  }

  /* ========================================================================
     Public Game Feedback Methods (Exact API Preserved)
     ======================================================================== */

  /** General click: soft low piano touch (A2). */
  playClick() {
    this.playNote('A2', { gain: 0.14, duration: 0.36 });
  }

  /** Rug corner lifted: soft low piano note (C3, no fake foley). */
  playRugLift() {
    this.playNote('C3', { gain: 0.17, duration: 0.52 });
  }

  /** Key or item pickup: bright warm piano interval (C4 + A4). */
  playPickup() {
    this.playNote('C4', { gain: 0.22, delay: 0, duration: 0.85 });
    this.playNote('A4', { gain: 0.24, delay: 0.075, duration: 1.05 });
  }

  /** Desk drawer unlocked: understated low piano pair (A2 -> C3, no fake foley). */
  playDrawerSlide() {
    this.playNote('A2', { gain: 0.17, delay: 0, duration: 0.65 });
    this.playNote('C3', { gain: 0.18, delay: 0.09, duration: 0.72 });
  }

  /** Safe wheel tick: delicate soft Ds5 piano touch (C5 pitched +3 semitones). */
  playDialTick() {
    this.playNote('C5', { gain: 0.08, duration: 0.17, rate: DS5_RATE_FROM_C5 });
  }

  /** Door keypad digit 0-9: ascending real piano notes across the register. */
  playKeypadBeep(digit = 5) {
    const idx = Math.max(0, Math.min(KEYPAD_SCALE.length - 1, Number(digit) || 0));
    this.playNote(KEYPAD_SCALE[idx], { gain: 0.19, duration: 0.48 });
  }

  /** Wrong code / locked latch: low dissonant tritone pair (A2 + Ds3). */
  playError() {
    this.playNote('A2', { gain: 0.22, delay: 0, duration: 0.72 });
    this.playNote('Ds3', { gain: 0.22, delay: 0.04, duration: 0.72 });
  }

  /** UV torch reveal: soft ethereal shimmer chord (Fs4 + A4). */
  playUvHum() {
    this.playNote('Fs4', { gain: 0.18, delay: 0, duration: 1.35 });
    this.playNote('A4', { gain: 0.19, delay: 0.065, duration: 1.45 });
  }

  /** Floor safe unlocked: moody minor/diminished arpeggio (C4 Ds4 Fs4 A4). */
  playSuccess() {
    this.playNote('C4', { gain: 0.22, delay: 0, duration: 1.0 });
    this.playNote('Ds4', { gain: 0.22, delay: 0.09, duration: 1.05 });
    this.playNote('Fs4', { gain: 0.23, delay: 0.18, duration: 1.15 });
    this.playNote('A4', { gain: 0.25, delay: 0.27, duration: 1.4 });
  }

  /** Exit door unsealed: rich rising resolution arpeggio (C3 A3 C4 A4 C5). */
  playDoorUnlock() {
    this.playNote('C3', { gain: 0.23, delay: 0, duration: 1.5 });
    this.playNote('A3', { gain: 0.22, delay: 0.1, duration: 1.5 });
    this.playNote('C4', { gain: 0.23, delay: 0.2, duration: 1.6 });
    this.playNote('A4', { gain: 0.24, delay: 0.3, duration: 1.75 });
    this.playNote('C5', { gain: 0.27, delay: 0.42, duration: 2.1 });
  }
}
