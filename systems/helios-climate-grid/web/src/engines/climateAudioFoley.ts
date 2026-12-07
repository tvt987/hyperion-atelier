/**
 * Wave 19E Opt-In Procedural Web Audio North Sea & Helicopter Foley Engine.
 * Strictly MUTED BY DEFAULT — creates an AudioContext ONLY when user explicitly opts in!
 *
 * Synthesizes 100% procedurally (0 network audio assets, CSP default-src 'self' compliant):
 *  - Soft North Sea ocean wind & swell bed (pink/brownian filtered noise modulated by wind & gale)
 *  - Rhythmic low-frequency Airbus H145 twin-rotor blade thump pulsing down gently on helipad touchdown
 *  - Subtle 50Hz-derived HVDC transformer hum + gentle harmonic lock chime on touchdown & clean dispatch
 *
 * Automatically silences on `tvt:pause-bg-webgl`, `document.hidden`, or Docs/Modal open.
 * Gracefully degrades with zero errors in Node/Vitest/headless environments lacking Web Audio.
 */
import type { ClimateActivityPhase } from './climateActivityDirector';

export interface ClimateFoleyTelemetry {
  readonly phase: ClimateActivityPhase;
  readonly scaleMode: 'orbital' | 'offshore';
  readonly windSpeedMs: number;
  readonly galeFactor: number;
  readonly heliRpmNorm: number;
  readonly heliLandedFlush: boolean;
  readonly hvdcPulseIntensity: number;
  readonly cleanHaloOpacity: number;
}

export interface FoleyMixTargets {
  readonly windGain: number;
  readonly windCutoffHz: number;
  readonly breezeGain: number;
  readonly breezeBandHz: number;
  readonly rotorGain: number;
  readonly rotorFundamentalHz: number;
  readonly rotorBeatHz: number;
  readonly rotorModDepth: number;
  readonly hvdcHumGain: number;
  readonly hvdcFreqHz: number;
}

export interface ClimateAudioFoleyOptions {
  readonly audioContextFactory?: () => AudioContext | null;
  readonly autoAttachLifecycle?: boolean;
}

function clamp(v: number, lo: number, hi: number): number {
  return v < lo ? lo : v > hi ? hi : v;
}

/**
 * Pure deterministic acoustic mix mapper driving North Sea ocean wind,
 * Airbus H145 twin-rotor blade thump, and HVDC transformer harmonics.
 */
export function computeFoleyMixTargets(t: ClimateFoleyTelemetry): FoleyMixTargets {
  const windNorm = clamp((t.windSpeedMs - 3.5) / 20.5, 0, 1);
  const galeNorm = clamp((t.galeFactor - 1.0) / 1.5, 0, 1);
  const rpm = clamp(t.heliRpmNorm, 0, 1);
  const hvdc = clamp(t.hvdcPulseIntensity, 0, 1);
  const halo = clamp(t.cleanHaloOpacity, 0, 1);

  if (t.scaleMode === 'orbital') {
    // Quiet stratospheric wind bed & subtle satellite telemetry hum; helicopter rotor silent in orbit
    return {
      windGain: 0.024 + windNorm * 0.012,
      windCutoffHz: 185 + windNorm * 65,
      breezeGain: 0.008,
      breezeBandHz: 420,
      rotorGain: 0.0,
      rotorFundamentalHz: 30,
      rotorBeatHz: 5.0,
      rotorModDepth: 0.0,
      hvdcHumGain: 0.012 + hvdc * 0.008,
      hvdcFreqHz: 110,
    };
  }

  // Offshore North Sea wind & ocean swell
  const windGain = 0.048 + windNorm * 0.036 + galeNorm * 0.048;
  const windCutoffHz = 210 + windNorm * 165 + galeNorm * 290;
  const breezeGain = 0.016 + windNorm * 0.02 + galeNorm * 0.045;
  const breezeBandHz = 540 + windNorm * 240 + galeNorm * 410;

  // Airbus H145 twin-rotor blade thump: full rhythmic presence on approach, pulsing down gently on touchdown!
  const touchdownSoftener = t.heliLandedFlush ? 0.62 : 1.0;
  const rotorGain = (0.008 + Math.pow(rpm, 1.25) * 0.105) * touchdownSoftener;
  const rotorFundamentalHz = 27.5 + rpm * 14.5;
  const rotorBeatHz = 4.6 + rpm * 11.4;
  const rotorModDepth = 0.25 + rpm * 0.42;

  // Subtle North Sea 50 Hz HVDC converter transformer harmonic shimmer
  const hvdcHumGain = 0.014 + hvdc * 0.016 + halo * 0.014;
  const hvdcFreqHz = t.phase === 'clean_dispatch' ? 150 : 100;

  return {
    windGain,
    windCutoffHz,
    breezeGain,
    breezeBandHz,
    rotorGain,
    rotorFundamentalHz,
    rotorBeatHz,
    rotorModDepth,
    hvdcHumGain,
    hvdcFreqHz,
  };
}

function defaultAudioContextFactory(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  const w = window as unknown as {
    AudioContext?: typeof AudioContext;
    webkitAudioContext?: typeof AudioContext;
  };
  const Ctor = w.AudioContext ?? w.webkitAudioContext;
  if (typeof Ctor !== 'function') return null;
  try {
    return new Ctor();
  } catch {
    return null;
  }
}

export class ClimateAudioFoley {
  private readonly audioContextFactory: () => AudioContext | null;
  private readonly autoAttachLifecycle: boolean;

  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private windSource: AudioBufferSourceNode | null = null;
  private windLowpass: BiquadFilterNode | null = null;
  private windGain: GainNode | null = null;
  private breezeBandpass: BiquadFilterNode | null = null;
  private breezeGain: GainNode | null = null;

  private rotorOscSub: OscillatorNode | null = null;
  private rotorOscHarm: OscillatorNode | null = null;
  private rotorFilter: BiquadFilterNode | null = null;
  private rotorPulseGain: GainNode | null = null;
  private rotorLfo: OscillatorNode | null = null;
  private rotorLfoDepth: GainNode | null = null;
  private rotorMasterGain: GainNode | null = null;

  private hvdcOscBase: OscillatorNode | null = null;
  private hvdcOscFifth: OscillatorNode | null = null;
  private hvdcGain: GainNode | null = null;

  private userEnabled = false;
  private externalPaused = false;
  private docHidden = false;
  private isDisposed = false;
  private audioUnavailable = false;
  private lastPhase: ClimateActivityPhase = 'approach';
  private lifecycleAttached = false;

  private lastTargets: FoleyMixTargets = computeFoleyMixTargets({
    phase: 'approach',
    scaleMode: 'offshore',
    windSpeedMs: 9.8,
    galeFactor: 1.0,
    heliRpmNorm: 1.0,
    heliLandedFlush: false,
    hvdcPulseIntensity: 0.78,
    cleanHaloOpacity: 0.16,
  });

  public constructor(options: ClimateAudioFoleyOptions = {}) {
    this.audioContextFactory = options.audioContextFactory ?? defaultAudioContextFactory;
    this.autoAttachLifecycle = options.autoAttachLifecycle ?? true;

    if (this.autoAttachLifecycle) {
      this.attachLifecycle();
    }
  }

  public isEnabled(): boolean {
    return this.userEnabled;
  }

  public isSilenced(): boolean {
    return !this.userEnabled || this.externalPaused || this.docHidden || this.isDisposed;
  }

  public isAudioAvailable(): boolean {
    return !this.audioUnavailable;
  }

  public getLastMixTargets(): Readonly<FoleyMixTargets> {
    return this.lastTargets;
  }

  /**
   * Explicitly toggles opt-in procedural soundscape.
   * Returns true if audio is enabled (even if temporarily silenced by tab visibility / modal).
   */
  public setEnabled(enabled: boolean): boolean {
    if (this.isDisposed) return false;
    this.userEnabled = enabled;

    if (enabled) {
      const ok = this.ensureGraphInitialized();
      if (!ok) {
        this.userEnabled = false;
        this.audioUnavailable = true;
        return false;
      }
      this.applyMixToNodes(this.lastTargets);
    }

    this.syncAudibleState();
    return this.userEnabled;
  }

  public toggle(): boolean {
    return this.setEnabled(!this.userEnabled);
  }

  public setExternalPaused(paused: boolean): void {
    if (this.externalPaused === paused) return;
    this.externalPaused = paused;
    this.syncAudibleState();
  }

  /**
   * Updates acoustic synthesis targets smoothly from live scene & choreography telemetry.
   * Zero allocations on the hot path; safe to call every frame or at 10-30Hz.
   */
  public updateTelemetry(telemetry: ClimateFoleyTelemetry): void {
    if (this.isDisposed) return;

    const phaseChanged = telemetry.phase !== this.lastPhase;
    this.lastPhase = telemetry.phase;
    const targets = computeFoleyMixTargets(telemetry);
    this.lastTargets = targets;

    if (!this.ctx || !this.userEnabled) return;

    this.applyMixToNodes(targets);

    if (phaseChanged && !this.isSilenced()) {
      if (telemetry.phase === 'touchdown') {
        this.triggerHvdcChime('touchdown');
      } else if (telemetry.phase === 'clean_dispatch') {
        this.triggerHvdcChime('clean_dispatch');
      }
    }
  }

  /** Plays a soft, harmonic HVDC transformer lock / clean-dispatch confirmation chime. */
  public triggerHvdcChime(mode: 'touchdown' | 'clean_dispatch'): void {
    if (!this.ctx || !this.masterGain || this.isSilenced()) return;
    try {
      const now = this.ctx.currentTime;
      const baseHz = mode === 'clean_dispatch' ? 528.0 : 392.0;
      const harmHz = mode === 'clean_dispatch' ? 792.0 : 587.33;

      const oscA = this.ctx.createOscillator();
      const oscB = this.ctx.createOscillator();
      const env = this.ctx.createGain();

      oscA.type = 'sine';
      oscB.type = 'sine';
      oscA.frequency.setValueAtTime(baseHz, now);
      oscB.frequency.setValueAtTime(harmHz, now);

      env.gain.setValueAtTime(0.0001, now);
      env.gain.linearRampToValueAtTime(0.036, now + 0.035);
      env.gain.exponentialRampToValueAtTime(0.0001, now + 0.85);

      oscA.connect(env);
      oscB.connect(env);
      env.connect(this.masterGain);

      oscA.start(now);
      oscB.start(now);
      oscA.stop(now + 0.88);
      oscB.stop(now + 0.88);
      oscA.onended = () => {
        oscA.disconnect();
        oscB.disconnect();
        env.disconnect();
      };
    } catch {
      // Ignore Web Audio scheduling errors gracefully on restricted contexts
    }
  }

  private ensureGraphInitialized(): boolean {
    if (this.ctx) return true;
    const ctx = this.audioContextFactory();
    if (!ctx) return false;

    try {
      const masterGain = ctx.createGain();
      masterGain.gain.setValueAtTime(0.0, ctx.currentTime);
      masterGain.connect(ctx.destination);

      // 1. Seamless 3-second deterministic pink/brownian noise buffer for North Sea wind & ocean swells
      const sampleRate = ctx.sampleRate || 44100;
      const length = Math.max(sampleRate * 3, 44100);
      const noiseBuffer = ctx.createBuffer(1, length, sampleRate);
      const channel = noiseBuffer.getChannelData(0);
      let seed = 918273645;
      let b0 = 0;
      let b1 = 0;
      let b2 = 0;
      for (let i = 0; i < length; i++) {
        seed = (seed * 1664525 + 1013904223) >>> 0;
        const white = (seed / 4294967295) * 2 - 1;
        b0 = 0.997 * b0 + white * 0.029;
        b1 = 0.985 * b1 + white * 0.032;
        b2 = 0.950 * b2 + white * 0.048;
        channel[i] = clamp((b0 + b1 + b2 + white * 0.018) * 1.9, -1, 1);
      }

      const windSource = ctx.createBufferSource();
      windSource.buffer = noiseBuffer;
      windSource.loop = true;

      const windLowpass = ctx.createBiquadFilter();
      windLowpass.type = 'lowpass';
      windLowpass.frequency.setValueAtTime(260, ctx.currentTime);
      windLowpass.Q.setValueAtTime(0.7, ctx.currentTime);

      const windGain = ctx.createGain();
      windGain.gain.setValueAtTime(0.05, ctx.currentTime);

      const breezeBandpass = ctx.createBiquadFilter();
      breezeBandpass.type = 'bandpass';
      breezeBandpass.frequency.setValueAtTime(640, ctx.currentTime);
      breezeBandpass.Q.setValueAtTime(0.85, ctx.currentTime);

      const breezeGain = ctx.createGain();
      breezeGain.gain.setValueAtTime(0.018, ctx.currentTime);

      windSource.connect(windLowpass);
      windLowpass.connect(windGain);
      windGain.connect(masterGain);

      windSource.connect(breezeBandpass);
      breezeBandpass.connect(breezeGain);
      breezeGain.connect(masterGain);

      // 2. Rhythmic low-frequency Airbus H145 twin-rotor blade thump (modulated by blade-pass LFO)
      const rotorOscSub = ctx.createOscillator();
      rotorOscSub.type = 'sine';
      rotorOscSub.frequency.setValueAtTime(40, ctx.currentTime);

      const rotorOscHarm = ctx.createOscillator();
      rotorOscHarm.type = 'triangle';
      rotorOscHarm.frequency.setValueAtTime(80, ctx.currentTime);

      const rotorFilter = ctx.createBiquadFilter();
      rotorFilter.type = 'lowpass';
      rotorFilter.frequency.setValueAtTime(145, ctx.currentTime);
      rotorFilter.Q.setValueAtTime(1.2, ctx.currentTime);

      const rotorPulseGain = ctx.createGain();
      rotorPulseGain.gain.setValueAtTime(0.65, ctx.currentTime);

      const rotorLfo = ctx.createOscillator();
      rotorLfo.type = 'sine';
      rotorLfo.frequency.setValueAtTime(14.5, ctx.currentTime);

      const rotorLfoDepth = ctx.createGain();
      rotorLfoDepth.gain.setValueAtTime(0.45, ctx.currentTime);

      const rotorMasterGain = ctx.createGain();
      rotorMasterGain.gain.setValueAtTime(0.08, ctx.currentTime);

      rotorOscSub.connect(rotorFilter);
      rotorOscHarm.connect(rotorFilter);
      rotorFilter.connect(rotorPulseGain);
      rotorLfo.connect(rotorLfoDepth);
      rotorLfoDepth.connect(rotorPulseGain.gain);
      rotorPulseGain.connect(rotorMasterGain);
      rotorMasterGain.connect(masterGain);

      // 3. Subtle 50 Hz-derived HVDC Converter Transformer Harmonic Hum
      const hvdcOscBase = ctx.createOscillator();
      hvdcOscBase.type = 'sine';
      hvdcOscBase.frequency.setValueAtTime(100, ctx.currentTime);

      const hvdcOscFifth = ctx.createOscillator();
      hvdcOscFifth.type = 'sine';
      hvdcOscFifth.frequency.setValueAtTime(150, ctx.currentTime);

      const hvdcGain = ctx.createGain();
      hvdcGain.gain.setValueAtTime(0.02, ctx.currentTime);

      hvdcOscBase.connect(hvdcGain);
      hvdcOscFifth.connect(hvdcGain);
      hvdcGain.connect(masterGain);

      windSource.start();
      rotorOscSub.start();
      rotorOscHarm.start();
      rotorLfo.start();
      hvdcOscBase.start();
      hvdcOscFifth.start();

      this.ctx = ctx;
      this.masterGain = masterGain;
      this.windSource = windSource;
      this.windLowpass = windLowpass;
      this.windGain = windGain;
      this.breezeBandpass = breezeBandpass;
      this.breezeGain = breezeGain;
      this.rotorOscSub = rotorOscSub;
      this.rotorOscHarm = rotorOscHarm;
      this.rotorFilter = rotorFilter;
      this.rotorPulseGain = rotorPulseGain;
      this.rotorLfo = rotorLfo;
      this.rotorLfoDepth = rotorLfoDepth;
      this.rotorMasterGain = rotorMasterGain;
      this.hvdcOscBase = hvdcOscBase;
      this.hvdcOscFifth = hvdcOscFifth;
      this.hvdcGain = hvdcGain;

      return true;
    } catch {
      try {
        void ctx.close?.();
      } catch {
        // Ignore cleanup failure
      }
      return false;
    }
  }

  private applyMixToNodes(m: FoleyMixTargets): void {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    const tau = 0.14;
    this.windGain?.gain.setTargetAtTime(m.windGain, now, tau);
    this.windLowpass?.frequency.setTargetAtTime(m.windCutoffHz, now, tau);
    this.breezeGain?.gain.setTargetAtTime(m.breezeGain, now, tau);
    this.breezeBandpass?.frequency.setTargetAtTime(m.breezeBandHz, now, tau);

    this.rotorMasterGain?.gain.setTargetAtTime(m.rotorGain, now, 0.16);
    this.rotorOscSub?.frequency.setTargetAtTime(m.rotorFundamentalHz, now, 0.18);
    this.rotorOscHarm?.frequency.setTargetAtTime(m.rotorFundamentalHz * 2.0, now, 0.18);
    this.rotorLfo?.frequency.setTargetAtTime(m.rotorBeatHz, now, 0.18);
    this.rotorLfoDepth?.gain.setTargetAtTime(m.rotorModDepth, now, 0.16);

    this.hvdcGain?.gain.setTargetAtTime(m.hvdcHumGain, now, 0.22);
    this.hvdcOscBase?.frequency.setTargetAtTime(m.hvdcFreqHz, now, 0.22);
    this.hvdcOscFifth?.frequency.setTargetAtTime(m.hvdcFreqHz * 1.5, now, 0.22);
  }

  private syncAudibleState(): void {
    if (!this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;
    const audible = !this.isSilenced();
    if (audible) {
      if (this.ctx.state === 'suspended' && typeof this.ctx.resume === 'function') {
        void this.ctx.resume().catch(() => {});
      }
      this.masterGain.gain.setTargetAtTime(0.55, now, 0.08);
    } else {
      this.masterGain.gain.setTargetAtTime(0.0, now, 0.04);
      if (this.ctx.state === 'running' && typeof this.ctx.suspend === 'function') {
        void this.ctx.suspend().catch(() => {});
      }
    }
  }

  private readonly handleVisibilityChange = (): void => {
    if (typeof document === 'undefined') return;
    this.docHidden = document.hidden;
    this.syncAudibleState();
  };

  private readonly handlePauseBgWebgl = (ev: Event): void => {
    const custom = ev as CustomEvent<{ paused?: boolean }>;
    this.setExternalPaused(Boolean(custom.detail?.paused));
  };

  private attachLifecycle(): void {
    if (this.lifecycleAttached) return;
    this.lifecycleAttached = true;
    if (typeof document !== 'undefined') {
      this.docHidden = document.hidden;
      document.addEventListener('visibilitychange', this.handleVisibilityChange);
    }
    if (typeof window !== 'undefined') {
      window.addEventListener('tvt:pause-bg-webgl', this.handlePauseBgWebgl as EventListener);
    }
  }

  public dispose(): void {
    if (this.isDisposed) return;
    this.isDisposed = true;
    this.userEnabled = false;

    if (this.lifecycleAttached) {
      this.lifecycleAttached = false;
      if (typeof document !== 'undefined') {
        document.removeEventListener('visibilitychange', this.handleVisibilityChange);
      }
      if (typeof window !== 'undefined') {
        window.removeEventListener('tvt:pause-bg-webgl', this.handlePauseBgWebgl as EventListener);
      }
    }

    const stopSafely = (node: { stop?: () => void; disconnect?: () => void } | null): void => {
      if (!node) return;
      try {
        node.stop?.();
      } catch {
        // Ignore already-stopped node
      }
      try {
        node.disconnect?.();
      } catch {
        // Ignore disconnect failure
      }
    };

    stopSafely(this.windSource);
    stopSafely(this.rotorOscSub);
    stopSafely(this.rotorOscHarm);
    stopSafely(this.rotorLfo);
    stopSafely(this.hvdcOscBase);
    stopSafely(this.hvdcOscFifth);

    this.windLowpass?.disconnect();
    this.windGain?.disconnect();
    this.breezeBandpass?.disconnect();
    this.breezeGain?.disconnect();
    this.rotorFilter?.disconnect();
    this.rotorPulseGain?.disconnect();
    this.rotorLfoDepth?.disconnect();
    this.rotorMasterGain?.disconnect();
    this.hvdcGain?.disconnect();
    this.masterGain?.disconnect();

    if (this.ctx) {
      try {
        void this.ctx.close?.().catch(() => {});
      } catch {
        // Ignore close errors
      }
    }

    this.ctx = null;
    this.masterGain = null;
    this.windSource = null;
    this.windLowpass = null;
    this.windGain = null;
    this.breezeBandpass = null;
    this.breezeGain = null;
    this.rotorOscSub = null;
    this.rotorOscHarm = null;
    this.rotorFilter = null;
    this.rotorPulseGain = null;
    this.rotorLfo = null;
    this.rotorLfoDepth = null;
    this.rotorMasterGain = null;
    this.hvdcOscBase = null;
    this.hvdcOscFifth = null;
    this.hvdcGain = null;
  }
}
