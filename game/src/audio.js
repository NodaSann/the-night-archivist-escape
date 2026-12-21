/* ==========================================================================
   audio.js — Procedural WebAudio Sound Effects & Rain Ambience
   Zero external audio files; gracefully silent when muted or unsupported.
   ========================================================================== */

export class SoundEngine {
  constructor() {
    this.enabled = true;
    this.ctx = null;
    this.masterGain = null;
    this.rainNode = null;
    this.rainGain = null;
    this.rainRunning = false;
  }

  /** Lazily create and unlock the AudioContext on first user gesture. */
  ensureContext() {
    if (!this.enabled) return null;
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return null;

    if (!this.ctx) {
      try {
        this.ctx = new AudioCtx();
        this.masterGain = this.ctx.createGain();
        this.masterGain.gain.value = 0.55;
        this.masterGain.connect(this.ctx.destination);
      } catch {
        return null;
      }
    }

    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }

    if (!this.rainRunning) {
      this.startRain();
    }
    return this.ctx;
  }

  /** Toggle sound + rain ambience on or off. */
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
    this.masterGain.gain.setTargetAtTime(this.enabled ? 0.55 : 0.0001, now, 0.05);

    if (this.enabled && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    if (this.enabled && !this.rainRunning) {
      this.startRain();
    }
    return this.enabled;
  }

  toggle() {
    return this.setEnabled(!this.enabled);
  }

  /** Create a soft, continuous looping rain soundscape behind glass. */
  startRain() {
    if (!this.ctx || !this.masterGain || this.rainRunning) return;
    try {
      const sampleRate = this.ctx.sampleRate;
      const length = sampleRate * 3;
      const buffer = this.ctx.createBuffer(1, length, sampleRate);
      const data = buffer.getChannelData(0);

      // Gentle pink-tinted noise so rain sounds warm through thick workshop glass
      let b0 = 0;
      let b1 = 0;
      let b2 = 0;
      for (let i = 0; i < length; i++) {
        const white = Math.random() * 2 - 1;
        b0 = 0.997 * b0 + white * 0.029;
        b1 = 0.985 * b1 + white * 0.032;
        b2 = 0.950 * b2 + white * 0.048;
        data[i] = (b0 + b1 + b2 + white * 0.015) * 0.55;
      }

      const source = this.ctx.createBufferSource();
      source.buffer = buffer;
      source.loop = true;

      const lowpass = this.ctx.createBiquadFilter();
      lowpass.type = 'lowpass';
      lowpass.frequency.value = 1150;

      const highpass = this.ctx.createBiquadFilter();
      highpass.type = 'highpass';
      highpass.frequency.value = 240;

      const gain = this.ctx.createGain();
      gain.gain.value = 0.14;

      source.connect(highpass);
      highpass.connect(lowpass);
      lowpass.connect(gain);
      gain.connect(this.masterGain);
      source.start();

      this.rainNode = source;
      this.rainGain = gain;
      this.rainRunning = true;
    } catch {
      // Ignore audio startup failures in restricted environments
    }
  }

  /** Helper: play a single shaped tone burst. */
  tone({ type = 'sine', freq = 440, endFreq = null, duration = 0.12, gain = 0.18, delay = 0 }) {
    const ctx = this.ensureContext();
    if (!ctx || !this.masterGain) return;
    try {
      const t0 = ctx.currentTime + delay;
      const osc = ctx.createOscillator();
      const env = ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, t0);
      if (endFreq !== null) {
        osc.frequency.exponentialRampToValueAtTime(Math.max(20, endFreq), t0 + duration);
      }

      env.gain.setValueAtTime(0.0001, t0);
      env.gain.linearRampToValueAtTime(gain, t0 + 0.012);
      env.gain.exponentialRampToValueAtTime(0.0001, t0 + duration);

      osc.connect(env);
      env.connect(this.masterGain);
      osc.start(t0);
      osc.stop(t0 + duration + 0.02);
    } catch {
      // Silent fallback
    }
  }

  /** Helper: play filtered short noise burst (wood slide, rug rustle, bolt clack). */
  noiseBurst({ duration = 0.16, filterFreq = 800, q = 1.2, gain = 0.18, delay = 0 }) {
    const ctx = this.ensureContext();
    if (!ctx || !this.masterGain) return;
    try {
      const sampleRate = ctx.sampleRate;
      const length = Math.max(1, Math.floor(sampleRate * duration));
      const buffer = ctx.createBuffer(1, length, sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < length; i++) {
        data[i] = Math.random() * 2 - 1;
      }

      const t0 = ctx.currentTime + delay;
      const src = ctx.createBufferSource();
      src.buffer = buffer;

      const filter = ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.setValueAtTime(filterFreq, t0);
      filter.Q.value = q;

      const env = ctx.createGain();
      env.gain.setValueAtTime(0.0001, t0);
      env.gain.linearRampToValueAtTime(gain, t0 + 0.015);
      env.gain.exponentialRampToValueAtTime(0.0001, t0 + duration);

      src.connect(filter);
      filter.connect(env);
      env.connect(this.masterGain);
      src.start(t0);
      src.stop(t0 + duration + 0.02);
    } catch {
      // Silent fallback
    }
  }

  /** Tactile brass/wood click for general room interactions. */
  playClick() {
    this.tone({ type: 'triangle', freq: 520, endFreq: 210, duration: 0.055, gain: 0.14 });
  }

  /** Soft fabric lift sound when folding the rug corner. */
  playRugLift() {
    this.noiseBurst({ duration: 0.22, filterFreq: 460, q: 0.9, gain: 0.22 });
    this.tone({ type: 'sine', freq: 180, endFreq: 120, duration: 0.14, gain: 0.08 });
  }

  /** Crisp metallic key or item pickup chime. */
  playPickup() {
    this.tone({ type: 'sine', freq: 880, duration: 0.14, gain: 0.16, delay: 0 });
    this.tone({ type: 'triangle', freq: 1318.5, duration: 0.22, gain: 0.15, delay: 0.065 });
  }

  /** Wooden desk drawer unlocking and sliding open. */
  playDrawerSlide() {
    this.tone({ type: 'square', freq: 310, endFreq: 170, duration: 0.06, gain: 0.09, delay: 0 });
    this.noiseBurst({ duration: 0.34, filterFreq: 540, q: 1.4, gain: 0.24, delay: 0.05 });
    this.tone({ type: 'sine', freq: 145, endFreq: 95, duration: 0.18, gain: 0.12, delay: 0.24 });
  }

  /** Mechanical detent tick when turning a safe combination wheel. */
  playDialTick() {
    this.tone({ type: 'square', freq: 1050, endFreq: 420, duration: 0.032, gain: 0.11 });
    this.noiseBurst({ duration: 0.028, filterFreq: 1800, q: 2.2, gain: 0.09 });
  }

  /** Subtle brass tone when pressing a door keypad digit. */
  playKeypadBeep(digit = 5) {
    const base = 460 + (Number(digit) || 0) * 42;
    this.tone({ type: 'sine', freq: base, duration: 0.075, gain: 0.14 });
    this.tone({ type: 'triangle', freq: base * 1.5, duration: 0.055, gain: 0.05 });
  }

  /** Dull clunk / locked latch rattle for wrong combinations. */
  playError() {
    this.tone({ type: 'sawtooth', freq: 155, endFreq: 98, duration: 0.18, gain: 0.16, delay: 0 });
    this.tone({ type: 'sawtooth', freq: 128, endFreq: 86, duration: 0.2, gain: 0.14, delay: 0.12 });
    this.noiseBurst({ duration: 0.12, filterFreq: 300, q: 1.2, gain: 0.15, delay: 0.02 });
  }

  /** Ultraviolet torch shimmer when illuminating hidden ink. */
  playUvHum() {
    this.tone({ type: 'sine', freq: 340, endFreq: 720, duration: 0.32, gain: 0.12, delay: 0 });
    this.tone({ type: 'triangle', freq: 680, endFreq: 1040, duration: 0.36, gain: 0.09, delay: 0.08 });
  }

  /** Warm horological chime when opening the floor safe or solving a stage. */
  playSuccess() {
    this.noiseBurst({ duration: 0.1, filterFreq: 680, q: 1.5, gain: 0.16, delay: 0 });
    this.tone({ type: 'triangle', freq: 523.25, duration: 0.22, gain: 0.17, delay: 0.04 });
    this.tone({ type: 'triangle', freq: 659.25, duration: 0.25, gain: 0.17, delay: 0.13 });
    this.tone({ type: 'sine', freq: 783.99, duration: 0.4, gain: 0.19, delay: 0.22 });
  }

  /** Heavy lock bolt release + luminous escape fanfare. */
  playDoorUnlock() {
    this.noiseBurst({ duration: 0.14, filterFreq: 420, q: 1.1, gain: 0.25, delay: 0 });
    this.tone({ type: 'triangle', freq: 523.25, duration: 0.25, gain: 0.16, delay: 0.08 });
    this.tone({ type: 'triangle', freq: 659.25, duration: 0.28, gain: 0.16, delay: 0.18 });
    this.tone({ type: 'triangle', freq: 783.99, duration: 0.32, gain: 0.17, delay: 0.28 });
    this.tone({ type: 'sine', freq: 1046.5, duration: 0.65, gain: 0.2, delay: 0.38 });
  }
}
