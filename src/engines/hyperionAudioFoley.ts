/**
 * HYPERION ATELIER v20.0 — Wave 21D Opt-In Procedural Web Audio Command Bridge Foley
 * Muted by default (enabled = false). Zero external audio assets.
 * Generates tactile harmonic Web Audio chimes for the Neural-Core Gyroscope ignition,
 * 6-Probe Telemetry Fleet sweep, Articulated HUD Wing calibration, 68-System equilibrium lock,
 * live probe hover/click, guided tour toggles, and a soft breathing harmonic bridge pad
 * that auto-silences on document.hidden or tvt:pause-bg-webgl.
 */

interface PhaseChimeRecipe {
  notes: readonly number[];
  waveform: OscillatorType;
  spacingSec: number;
  decaySec: number;
  gain: number;
}

const PHASE_CHIME_RECIPES: readonly PhaseChimeRecipe[] = [
  // 01 Neural Core — warm champagne-brass & crystal gyroscope fifth shimmer
  {
    notes: [293.66, 440.0, 587.33],
    waveform: 'sine',
    spacingSec: 0.045,
    decaySec: 0.34,
    gain: 0.036,
  },
  // 02 6-Probe Sweep — agile crystalline orbital probe telemetry cascade
  {
    notes: [392.0, 493.88, 587.33, 783.99],
    waveform: 'triangle',
    spacingSec: 0.036,
    decaySec: 0.28,
    gain: 0.032,
  },
  // 03 HUD Calibration — articulated servo unfold & dual optical scan lock
  {
    notes: [220.0, 329.63, 440.0, 659.25],
    waveform: 'triangle',
    spacingSec: 0.024,
    decaySec: 0.25,
    gain: 0.04,
  },
  // 04 68/68 Equilibrium — radiant emerald-gold harmonic convergence resolution
  {
    notes: [261.63, 329.63, 392.0, 523.25, 659.25],
    waveform: 'sine',
    spacingSec: 0.036,
    decaySec: 0.44,
    gain: 0.034,
  },
] as const;

const PAD_TARGET_GAIN = 0.022;

export class HyperionCommandFoleyEngine {
  private ctx: AudioContext | null = null;
  private enabled = false;
  private silencedBySystem = false;
  private padMasterGain: GainNode | null = null;
  private padFilter: BiquadFilterNode | null = null;
  private padLfo: OscillatorNode | null = null;
  private padLfoGain: GainNode | null = null;
  private padVoices: OscillatorNode[] = [];
  private lastHoverAt = 0;
  private listeners = new Set<(enabled: boolean) => void>();

  public isEnabled(): boolean {
    return this.enabled;
  }

  public isSilencedBySystem(): boolean {
    return this.silencedBySystem;
  }

  public isAudible(): boolean {
    return this.enabled && !this.silencedBySystem;
  }

  public subscribe(listener: (enabled: boolean) => void): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  private emit(): void {
    for (const fn of this.listeners) {
      fn(this.enabled);
    }
  }

  private resolveAudioContextCtor(): (typeof AudioContext) | null {
    if (typeof window === 'undefined') return null;
    const ctor =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    return typeof ctor === 'function' ? ctor : null;
  }

  private ensureGraph(): AudioContext | null {
    if (this.ctx) {
      if (this.ctx.state === 'suspended' && this.isAudible()) {
        void this.ctx.resume().catch(() => {});
      }
      return this.ctx;
    }

    const Ctor = this.resolveAudioContextCtor();
    if (!Ctor) return null;

    try {
      const ctx = new Ctor();
      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = 460;
      filter.Q.value = 1.25;

      const lfo = ctx.createOscillator();
      const lfoGain = ctx.createGain();
      lfo.type = 'sine';
      lfo.frequency.value = 0.14;
      lfoGain.gain.value = 110;
      lfo.connect(lfoGain);
      lfoGain.connect(filter.frequency);
      lfo.start();

      const master = ctx.createGain();
      master.gain.value = 0.0001;

      filter.connect(master);
      master.connect(ctx.destination);

      const chordSpecs: ReadonlyArray<{ hz: number; detune: number; type: OscillatorType; level: number }> = [
        { hz: 73.42, detune: -3, type: 'sine', level: 0.42 },
        { hz: 110.0, detune: 2, type: 'triangle', level: 0.28 },
        { hz: 164.81, detune: -4, type: 'sine', level: 0.18 },
        { hz: 220.0, detune: 4, type: 'sine', level: 0.12 },
      ];

      const voices: OscillatorNode[] = [];
      for (const spec of chordSpecs) {
        const osc = ctx.createOscillator();
        const voiceGain = ctx.createGain();
        osc.type = spec.type;
        osc.frequency.value = spec.hz;
        osc.detune.value = spec.detune;
        voiceGain.gain.value = spec.level;
        osc.connect(voiceGain);
        voiceGain.connect(filter);
        osc.start();
        voices.push(osc);
      }

      this.ctx = ctx;
      this.padFilter = filter;
      this.padLfo = lfo;
      this.padLfoGain = lfoGain;
      this.padMasterGain = master;
      this.padVoices = voices;
      return ctx;
    } catch {
      return null;
    }
  }

  private syncPadEnvelope(rampSec: number): void {
    if (!this.ctx || !this.padMasterGain) return;
    const now = this.ctx.currentTime;
    const target = this.isAudible() ? PAD_TARGET_GAIN : 0.0001;
    try {
      this.padMasterGain.gain.cancelScheduledValues(now);
      const current = Math.max(0.0001, this.padMasterGain.gain.value);
      this.padMasterGain.gain.setValueAtTime(current, now);
      this.padMasterGain.gain.exponentialRampToValueAtTime(target, now + rampSec);
    } catch {
      // Safe fallback on headless or closed AudioContext
    }
  }

  private routeOneShot(ctx: AudioContext, node: AudioNode, panX = 0): void {
    const clampedPan = Math.min(0.55, Math.max(-0.55, panX));
    if (typeof ctx.createStereoPanner === 'function') {
      const panner = ctx.createStereoPanner();
      panner.pan.setValueAtTime(clampedPan, ctx.currentTime);
      node.connect(panner);
      panner.connect(ctx.destination);
    } else {
      node.connect(ctx.destination);
    }
  }

  public setEnabled(next: boolean): boolean {
    if (next === this.enabled) return this.enabled;

    if (next) {
      const ctx = this.ensureGraph();
      if (!ctx) {
        this.enabled = false;
        this.emit();
        return false;
      }
      this.enabled = true;
      if (ctx.state === 'suspended' && !this.silencedBySystem) {
        void ctx.resume().catch(() => {});
      }
      this.syncPadEnvelope(0.45);
      if (!this.silencedBySystem) {
        this.playPhaseTransition(0);
      }
    } else {
      this.enabled = false;
      this.syncPadEnvelope(0.22);
    }

    this.emit();
    return this.enabled;
  }

  public toggle(): boolean {
    return this.setEnabled(!this.enabled);
  }

  public setSystemSilenced(silenced: boolean): void {
    if (silenced === this.silencedBySystem) return;
    this.silencedBySystem = silenced;
    if (this.ctx) {
      if (silenced) {
        this.syncPadEnvelope(0.08);
      } else if (this.enabled) {
        if (this.ctx.state === 'suspended') {
          void this.ctx.resume().catch(() => {});
        }
        this.syncPadEnvelope(0.35);
      }
    }
  }

  public playPhaseTransition(phaseIndex: number): boolean {
    if (!this.isAudible()) return false;
    const ctx = this.ensureGraph();
    if (!ctx) return false;

    const safeIdx = ((Math.trunc(phaseIndex) % PHASE_CHIME_RECIPES.length) + PHASE_CHIME_RECIPES.length) % PHASE_CHIME_RECIPES.length;
    const recipe = PHASE_CHIME_RECIPES[safeIdx];
    const now = ctx.currentTime;

    try {
      recipe.notes.forEach((hz, idx) => {
        const start = now + idx * recipe.spacingSec;
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        const filter = ctx.createBiquadFilter();

        osc.type = recipe.waveform;
        osc.frequency.setValueAtTime(hz, start);
        osc.frequency.exponentialRampToValueAtTime(hz * 1.005, start + recipe.decaySec);

        filter.type = 'lowpass';
        filter.frequency.setValueAtTime(2400, start);

        gain.gain.setValueAtTime(0.0001, start);
        gain.gain.exponentialRampToValueAtTime(recipe.gain, start + 0.015);
        gain.gain.exponentialRampToValueAtTime(0.0001, start + recipe.decaySec);

        osc.connect(filter);
        filter.connect(gain);
        const spread = recipe.notes.length > 1 ? (idx / (recipe.notes.length - 1) - 0.5) * 0.65 : 0;
        this.routeOneShot(ctx, gain, spread);

        osc.start(start);
        osc.stop(start + recipe.decaySec + 0.02);
      });

      // Gently nudge pad filter brightness for surge/verified phases
      if (this.padFilter) {
        const targetCutoff = safeIdx === 2 ? 720 : safeIdx === 3 ? 620 : 460;
        this.padFilter.frequency.setTargetAtTime(targetCutoff, now, 0.25);
      }
      return true;
    } catch {
      return false;
    }
  }

  public playSatelliteInteract(kind: 'hover' | 'click', panX = 0): boolean {
    if (!this.isAudible()) return false;
    const nowMs = typeof performance !== 'undefined' ? performance.now() : Date.now();
    if (kind === 'hover' && nowMs - this.lastHoverAt < 150) {
      return false;
    }
    if (kind === 'hover') {
      this.lastHoverAt = nowMs;
    }

    const ctx = this.ensureGraph();
    if (!ctx) return false;
    const now = ctx.currentTime;

    try {
      if (kind === 'hover') {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(1180, now);
        osc.frequency.exponentialRampToValueAtTime(1560, now + 0.045);
        gain.gain.setValueAtTime(0.018, now);
        gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.06);
        osc.connect(gain);
        this.routeOneShot(ctx, gain, panX);
        osc.start(now);
        osc.stop(now + 0.07);
      } else {
        const freqs = [587.33, 880.0];
        freqs.forEach((hz, idx) => {
          const start = now + idx * 0.028;
          const osc = ctx.createOscillator();
          const gain = ctx.createGain();
          osc.type = 'triangle';
          osc.frequency.setValueAtTime(hz, start);
          gain.gain.setValueAtTime(0.036, start);
          gain.gain.exponentialRampToValueAtTime(0.0001, start + 0.16);
          osc.connect(gain);
          this.routeOneShot(ctx, gain, panX);
          osc.start(start);
          osc.stop(start + 0.18);
        });
      }
      return true;
    } catch {
      return false;
    }
  }

  public playTourToggle(active: boolean): boolean {
    if (!this.isAudible()) return false;
    const ctx = this.ensureGraph();
    if (!ctx) return false;
    const now = ctx.currentTime;

    try {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(active ? 440 : 660, now);
      osc.frequency.exponentialRampToValueAtTime(active ? 660 : 440, now + 0.14);
      gain.gain.setValueAtTime(0.028, now);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.18);
      osc.connect(gain);
      this.routeOneShot(ctx, gain, 0);
      osc.start(now);
      osc.stop(now + 0.2);
      return true;
    } catch {
      return false;
    }
  }

  public dispose(): void {
    this.enabled = false;
    this.silencedBySystem = false;
    for (const osc of this.padVoices) {
      try {
        osc.stop();
      } catch {
        // Already stopped
      }
    }
    try {
      this.padLfo?.stop();
    } catch {
      // Already stopped
    }
    this.padLfoGain?.disconnect();
    this.padFilter?.disconnect();
    this.padMasterGain?.disconnect();
    void this.ctx?.close().catch(() => {});
    this.ctx = null;
    this.padVoices = [];
    this.padLfo = null;
    this.padLfoGain = null;
    this.padFilter = null;
    this.padMasterGain = null;
    this.emit();
  }
}

export const hyperionAudioFoley = new HyperionCommandFoleyEngine();
