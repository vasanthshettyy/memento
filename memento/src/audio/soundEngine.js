// Zero-asset Web Audio API synthesizer

const PENTATONIC_HZ = [261.63, 293.66, 329.63, 392.0, 440.0, 523.25, 587.33, 659.25];

class SoundEngine {
  constructor() {
    this.ctx = null;
    this.muted = false;
    this._boundUnlock = () => this.unlock();
    if (typeof window !== 'undefined') {
      window.addEventListener('pointerdown', this._boundUnlock, { once: true, passive: true });
    }
  }

  _ensureContext() {
    if (!this.ctx && typeof window !== 'undefined') {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (AudioCtx) {
        this.ctx = new AudioCtx();
      }
    }
    return this.ctx;
  }

  unlock() {
    const ctx = this._ensureContext();
    if (ctx && ctx.state === 'suspended') {
      ctx.resume().catch(() => {});
    }
  }

  setMuted(bool) {
    this.muted = Boolean(bool);
  }

  isMuted() {
    return this.muted;
  }

  _tone({ freq, type = 'sine', duration = 0.08, gainPeak = 0.14, delay = 0 }) {
    if (this.muted) return;
    const ctx = this._ensureContext();
    if (!ctx) return;
    if (ctx.state === 'suspended') {
      ctx.resume().catch(() => {});
    }

    const now = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();

    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);

    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(gainPeak, now + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

    osc.connect(gain);
    gain.connect(ctx.destination);

    osc.start(now);
    osc.stop(now + duration + 0.02);
  }

  playTap(pitch = 480) {
    this._tone({ freq: pitch, type: 'triangle', duration: 0.045, gainPeak: 0.12 });
  }

  playChord() {
    [261.63, 329.63, 392.0].forEach((freq, i) => {
      this._tone({ freq, type: 'sine', duration: 0.24, gainPeak: 0.08, delay: i * 0.025 });
    });
  }

  playError() {
    this._tone({ freq: 185, type: 'sawtooth', duration: 0.14, gainPeak: 0.09 });
    this._tone({ freq: 145, type: 'sawtooth', duration: 0.18, gainPeak: 0.08, delay: 0.07 });
  }

  playNote(stepIndex = 0) {
    const idx = Math.abs(stepIndex) % PENTATONIC_HZ.length;
    this._tone({ freq: PENTATONIC_HZ[idx], type: 'sine', duration: 0.2, gainPeak: 0.14 });
  }
}

export const soundEngine = new SoundEngine();

