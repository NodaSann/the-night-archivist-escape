/* ==========================================================================
   audio.js — Sample-Based WebAudio Player (Rain-Led, Dark Low Piano Mix)
   Plays a crossfade-looped real rain recording as the primary atmosphere bed
   and routes low-register Salamander Grand Piano samples (A2–A3) through a
   1450 Hz lowpass filter at subdued levels. Zero oscillators or synthetic
   noise buffers; gracefully silent if muted or if any asset fails to load.
   ========================================================================== */

const PIANO_NOTES = ['A2', 'C3', 'Ds3', 'Fs3', 'A3'];
const KEYPAD_LOW_NOTES = ['A2', 'A2', 'C3', 'C3', 'Ds3', 'Ds3', 'Fs3', 'Fs3', 'A3', 'A3'];

const RAIN_PATH = './assets/rain.mp3';
const MASTER_GAIN = 0.85;
const RAIN_GAIN = 0.55;
const RAIN_CROSSFADE_SEC = 2.5;
const PIANO_BUS_GAIN = 0.55;
const PIANO_LOWPASS_HZ = 1450;
const PIANO_LOWPASS_Q = 0.7;
const FIRST_CLICK_WINDOW_MS = 450;

export class SoundEngine {
  constructor() {
    this.enabled = true;
    this.ctx = null;
    this.masterGain = null;
    this.rainBus = null;
    this.pianoFilter = null;
    this.pianoBus = null;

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

        // Rain ambience bus leads the room mix
        this.rainBus = this.ctx.createGain();
        this.rainBus.gain.value = 1;
        this.rainBus.connect(this.masterGain);

        // Piano feedback bus darkened through a warm lowpass filter (~1450 Hz)
        this.pianoFilter = this.ctx.createBiquadFilter();
        this.pianoFilter.type = 'lowpass';
        this.pianoFilter.frequency.value = PIANO_LOWPASS_HZ;
        this.pianoFilter.Q.value = PIANO_LOWPASS_Q;

        this.pianoBus = this.ctx.createGain();
        this.pianoBus.gain.value = PIANO_BUS_GAIN;
        this.pianoBus.connect(this.pianoFilter);
        this.pianoFilter.connect(this.masterGain);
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

  /** Fetch and decode same-origin low-register piano samples and rain loop once. */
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

  /** Report how many real audio buffers have decoded. */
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
   * Play a single low-register Salamander Grand Piano sample through the
   * lowpass-filtered piano bus with a gentle attack and long dark decay.
   */
  playNote(noteName, { gain = 0.08, delay = 0, duration = 1.6 } = {}) {
    const ctx = this.ensureContext();
    if (!ctx || !this.pianoBus || !this.enabled) return;

    const buffer = this.pianoBuffers.get(noteName);
    if (!buffer) {
      if (this.loadPromise) {
        const requestedAt = performance.now();
        this.loadPromise.then(() => {
          if (!this.enabled) return;
          if (performance.now() - requestedAt <= FIRST_CLICK_WINDOW_MS) {
            const readyBuf = this.pianoBuffers.get(noteName);
            if (readyBuf) {
              this.triggerBuffer(readyBuf, { gain, delay, duration });
            }
          }
        });
      }
      return;
    }

    this.triggerBuffer(buffer, { gain, delay, duration });
  }

  /** Low-level AudioBufferSourceNode playback helper routed to pianoBus. */
  triggerBuffer(buffer, { gain = 0.08, delay = 0, duration = 1.6 }) {
    if (!this.ctx || !this.pianoBus || !this.enabled) return;
    try {
      const t0 = this.ctx.currentTime + Math.max(0, delay);
      const src = this.ctx.createBufferSource();
      src.buffer = buffer;

      const env = this.ctx.createGain();
      const stopAt = Math.min(duration, buffer.duration);
      const fadeOutStart = Math.max(0.06, stopAt * 0.35);

      env.gain.setValueAtTime(0.0001, t0);
      env.gain.linearRampToValueAtTime(gain, t0 + 0.022);
      env.gain.setValueAtTime(gain, t0 + fadeOutStart);
      env.gain.exponentialRampToValueAtTime(0.0001, t0 + Math.max(0.12, stopAt));

      src.connect(env);
      env.connect(this.pianoBus);

      src.start(t0);
      src.stop(t0 + Math.max(0.14, stopAt) + 0.04);
    } catch {
      // Gracefully silent on playback failure
    }
  }

  /* ========================================================================
     Public Game Feedback Methods (Dark, Low-Register, Rain-Led Mix)
     ======================================================================== */

  /** General click: barely-there muffled low A2 touch. */
  playClick() {
    this.playNote('A2', { gain: 0.032, duration: 0.65 });
  }

  /** Rug corner lifted: quiet low A2 resonance. */
  playRugLift() {
    this.playNote('A2', { gain: 0.055, duration: 1.05 });
  }

  /** Key or item pickup: subdued low pair (C3 -> A3). */
  playPickup() {
    this.playNote('C3', { gain: 0.095, delay: 0, duration: 1.8 });
    this.playNote('A3', { gain: 0.09, delay: 0.16, duration: 2.0 });
  }

  /** Desk drawer unlocked: quiet dark interval (A2 -> C3). */
  playDrawerSlide() {
    this.playNote('A2', { gain: 0.08, delay: 0, duration: 1.5 });
    this.playNote('C3', { gain: 0.085, delay: 0.18, duration: 1.75 });
  }

  /** Safe wheel tick: near-silent soft low A2 tap. */
  playDialTick() {
    this.playNote('A2', { gain: 0.024, duration: 0.32 });
  }

  /** Door keypad digits 0-9: very quiet low-register notes (A2..A3). */
  playKeypadBeep(digit = 5) {
    const idx = Math.max(0, Math.min(KEYPAD_LOW_NOTES.length - 1, Number(digit) || 0));
    this.playNote(KEYPAD_LOW_NOTES[idx], { gain: 0.048, duration: 0.78 });
  }

  /** Wrong code / locked latch: subdued low dissonant tritone (A2 + Ds3). */
  playError() {
    this.playNote('A2', { gain: 0.11, delay: 0, duration: 1.35 });
    this.playNote('Ds3', { gain: 0.105, delay: 0.08, duration: 1.35 });
  }

  /** UV torch reveal: quiet dark low pair (Ds3 + Fs3). */
  playUvHum() {
    this.playNote('Ds3', { gain: 0.062, delay: 0, duration: 2.1 });
    this.playNote('Fs3', { gain: 0.06, delay: 0.18, duration: 2.3 });
  }

  /** Floor safe unlocked: slow dark staggered low chord (A2 -> C3 -> Fs3). */
  playSuccess() {
    this.playNote('A2', { gain: 0.105, delay: 0, duration: 2.5 });
    this.playNote('C3', { gain: 0.1, delay: 0.25, duration: 2.6 });
    this.playNote('Fs3', { gain: 0.095, delay: 0.5, duration: 2.8 });
  }

  /** Exit door unsealed: slow moody low chord resolution (A2 -> C3 -> Fs3 -> A3). */
  playDoorUnlock() {
    this.playNote('A2', { gain: 0.115, delay: 0, duration: 3.1 });
    this.playNote('C3', { gain: 0.11, delay: 0.25, duration: 3.1 });
    this.playNote('Fs3', { gain: 0.105, delay: 0.5, duration: 3.2 });
    this.playNote('A3', { gain: 0.1, delay: 0.75, duration: 3.4 });
  }
}
