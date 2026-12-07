import type { SwarmActivityPhaseId } from './swarmActivityDirector';

export interface SwarmAudioTelemetry {
  readonly avgSpeedMs: number;
  readonly phase: SwarmActivityPhaseId;
  readonly droneCount: number;
  readonly jammingActive: boolean;
  readonly liveMotion: boolean;
  readonly dt: number;
}

export type AudioContextCtor = new () => AudioContext;

export interface SwarmAudioFoleyOptions {
  readonly createAudioContext?: () => AudioContext | null;
  readonly autoAttachLifecycle?: boolean;
}

function resolveDefaultAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  const win = window as Window & {
    AudioContext?: AudioContextCtor;
    webkitAudioContext?: AudioContextCtor;
  };
  const Ctor = win.AudioContext ?? win.webkitAudioContext;
  if (typeof Ctor !== 'function') return null;
  try {
    return new Ctor();
  } catch {
    return null;
  }
}

/**
 * Deterministic 2-second seamless pink-tinted alpine wind noise buffer
 * (zero external audio files, zero CDN requests, CSP-safe).
 */
function createAlpineWindBuffer(ctx: AudioContext): AudioBuffer {
  const sampleRate = ctx.sampleRate || 44100;
  const length = Math.max(1024, Math.floor(sampleRate * 2.0));
  const buffer = ctx.createBuffer(1, length, sampleRate);
  const channel = buffer.getChannelData(0);

  // Deterministic LCG-32 + Voss-style 3-stage pink filter
  let seed = 0x51a70529;
  let b0 = 0;
  let b1 = 0;
  let b2 = 0;

  for (let i = 0; i < length; i++) {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    const white = (seed / 2147483648.0) - 1.0;
    b0 = 0.997 * b0 + white * 0.0299;
    b1 = 0.985 * b1 + white * 0.0325;
    b2 = 0.950 * b2 + white * 0.0482;
    const pink = (b0 + b1 + b2 + white * 0.06) * 1.45;
    channel[i] = Math.max(-0.95, Math.min(0.95, pink));
  }

  // Crossfade tail into head over 512 samples for seamless loop without click
  const fadeLen = Math.min(512, Math.floor(length / 8));
  for (let i = 0; i < fadeLen; i++) {
    const t = i / fadeLen;
    channel[length - fadeLen + i] =
      channel[length - fadeLen + i] * (1 - t) + channel[i] * t;
  }

  return buffer;
}

/**
 * Opt-in Procedural Web Audio API Alpine UAV & LiDAR SAR Foley Synthesizer.
 * - Strictly muted by default: creates ZERO AudioContext until explicit user opt-in.
 * - Synthesizes filtered high-altitude mountain wind, velocity/phase-modulated brushless
 *   quadcopter rotor harmonics, crisp LiDAR SAR sweep pings, and CBF/formation-lock chimes.
 * - Auto-silences immediately on `tvt:pause-bg-webgl`, `document.hidden`, Docs open, or dispose.
 */
export class SwarmAudioFoleyEngine {
  private readonly createContextFn: () => AudioContext | null;
  private readonly autoAttachLifecycle: boolean;
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private windGain: GainNode | null = null;
  private windFilter: BiquadFilterNode | null = null;
  private windSource: AudioBufferSourceNode | null = null;
  private windLfo: OscillatorNode | null = null;
  private windLfoGain: GainNode | null = null;

  private rotorGain: GainNode | null = null;
  private rotorFilter: BiquadFilterNode | null = null;
  private rotorOscA: OscillatorNode | null = null;
  private rotorOscB: OscillatorNode | null = null;

  private enabled = false;
  private externalPaused = false;
  private hiddenPaused = false;
  private disposed = false;
  private lifecycleAttached = false;
  private lidarPingAccumSec = 0;
  private lastPhase: SwarmActivityPhaseId = 'swarm_launch';
  private lastCueCount = 0;

  public constructor(options: SwarmAudioFoleyOptions = {}) {
    this.createContextFn = options.createAudioContext ?? resolveDefaultAudioContext;
    this.autoAttachLifecycle = options.autoAttachLifecycle ?? true;
    if (typeof document !== 'undefined') {
      this.hiddenPaused = document.hidden;
    }
  }

  public isEnabled(): boolean {
    return this.enabled && !this.disposed;
  }

  public isInitialized(): boolean {
    return this.ctx !== null;
  }

  public isSilenced(): boolean {
    return !this.enabled || this.externalPaused || this.hiddenPaused || this.disposed || !this.ctx;
  }

  public getCueCount(): number {
    return this.lastCueCount;
  }

  public toggle(): boolean {
    return this.setEnabled(!this.enabled);
  }

  public setEnabled(next: boolean): boolean {
    if (this.disposed) return false;
    if (!next) {
      this.enabled = false;
      this.applyMuteState();
      return false;
    }

    if (!this.ensureGraphInitialized()) {
      this.enabled = false;
      return false;
    }

    this.enabled = true;
    this.attachLifecycleListeners();
    this.applyMuteState();
    this.triggerPhaseCue(this.lastPhase);
    return true;
  }

  public setPaused(paused: boolean): void {
    if (this.disposed) return;
    if (this.externalPaused === paused) return;
    this.externalPaused = paused;
    this.applyMuteState();
  }

  public updateTelemetry(telemetry: SwarmAudioTelemetry): void {
    this.lastPhase = telemetry.phase;
    if (this.isSilenced() || !this.ctx || !this.rotorOscA || !this.rotorOscB || !this.rotorFilter || !this.rotorGain || !this.windFilter || !this.windGain) {
      return;
    }

    const now = this.ctx.currentTime;
    const clampedSpeed = Math.max(0, Math.min(20, Number.isFinite(telemetry.avgSpeedMs) ? telemetry.avgSpeedMs : 0));
    const speedRatio = clampedSpeed / 14.0;
    const fleetRatio = Math.max(0.25, Math.min(1.0, telemetry.droneCount / 64));

    const phasePitchBoost =
      telemetry.phase === 'cbf_evade'
        ? 1.18
        : telemetry.phase === 'swarm_launch'
          ? 1.08
          : telemetry.phase === 'lidar_sar_sweep'
            ? 1.02
            : 0.94;

    // Brushless quadcopter harmonic fundamental + overtone modulation
    const baseFreq = (108 + speedRatio * 44) * phasePitchBoost;
    const overtoneFreq = baseFreq * 2.02 + (telemetry.jammingActive ? 3.5 : 1.4);
    this.rotorOscA.frequency.setTargetAtTime(baseFreq, now, 0.08);
    this.rotorOscB.frequency.setTargetAtTime(overtoneFreq, now, 0.08);

    const cutoff = 420 + speedRatio * 340 + (telemetry.phase === 'cbf_evade' ? 160 : 0);
    this.rotorFilter.frequency.setTargetAtTime(cutoff, now, 0.09);

    const targetRotorVol = telemetry.liveMotion
      ? (0.042 + fleetRatio * 0.032 + speedRatio * 0.018) * (telemetry.phase === 'cbf_evade' ? 1.15 : 1.0)
      : 0.012;
    this.rotorGain.gain.setTargetAtTime(targetRotorVol, now, 0.12);

    // Subtle mountain ridge wind swell
    const targetWindFreq = telemetry.phase === 'cbf_evade' ? 510 : telemetry.phase === 'lidar_sar_sweep' ? 430 : 365;
    this.windFilter.frequency.setTargetAtTime(targetWindFreq, now, 0.25);
    this.windGain.gain.setTargetAtTime(telemetry.jammingActive ? 0.056 : 0.044, now, 0.22);

    // Rhythmic LiDAR SAR sweep ping scheduler (zero allocations)
    const dt = Number.isFinite(telemetry.dt) && telemetry.dt > 0 ? Math.min(0.05, telemetry.dt) : 0;
    if (telemetry.liveMotion && dt > 0) {
      this.lidarPingAccumSec += dt;
      const interval =
        telemetry.phase === 'lidar_sar_sweep'
          ? 1.75
          : telemetry.phase === 'target_rtb'
            ? 2.8
            : 3.8;
      if (this.lidarPingAccumSec >= interval) {
        this.lidarPingAccumSec = 0;
        this.triggerLidarPing(telemetry.phase === 'lidar_sar_sweep' ? 1.0 : 0.55);
      }
    }
  }

  public triggerLidarPing(intensity = 0.85): void {
    if (this.isSilenced() || !this.ctx || !this.masterGain) return;
    try {
      const now = this.ctx.currentTime;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(1380, now);
      osc.frequency.exponentialRampToValueAtTime(1960, now + 0.085);

      const peak = 0.042 * Math.max(0.2, Math.min(1.2, intensity));
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.linearRampToValueAtTime(peak, now + 0.012);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.14);

      osc.connect(gain);
      gain.connect(this.masterGain);
      osc.start(now);
      osc.stop(now + 0.15);
      this.lastCueCount += 1;
    } catch {
      // Safe no-op if audio context closed mid-transition
    }
  }

  public triggerPhaseCue(phase: SwarmActivityPhaseId): void {
    this.lastPhase = phase;
    if (this.isSilenced() || !this.ctx || !this.masterGain) return;

    if (phase === 'swarm_launch') {
      this.playToneSequence([
        { freqHz: 523.25, delaySec: 0, durSec: 0.11, gain: 0.055, type: 'triangle' },
        { freqHz: 783.99, delaySec: 0.085, durSec: 0.16, gain: 0.06, type: 'sine' },
      ]);
      return;
    }

    if (phase === 'lidar_sar_sweep') {
      this.playToneSequence([
        { freqHz: 1174.66, delaySec: 0, durSec: 0.09, gain: 0.048, type: 'sine' },
        { freqHz: 1567.98, delaySec: 0.09, durSec: 0.13, gain: 0.052, type: 'sine' },
      ]);
      return;
    }

    if (phase === 'cbf_evade') {
      // Distinct Control Barrier Function safety-envelope caution double chime
      this.playToneSequence([
        { freqHz: 698.46, delaySec: 0, durSec: 0.085, gain: 0.068, type: 'triangle' },
        { freqHz: 587.33, delaySec: 0.105, durSec: 0.12, gain: 0.065, type: 'triangle' },
      ]);
      return;
    }

    // Phase 4: target_rtb — confident emerald formation-lock triad chime
    this.playToneSequence([
      { freqHz: 523.25, delaySec: 0, durSec: 0.1, gain: 0.05, type: 'sine' },
      { freqHz: 659.25, delaySec: 0.08, durSec: 0.11, gain: 0.052, type: 'sine' },
      { freqHz: 1046.5, delaySec: 0.16, durSec: 0.18, gain: 0.056, type: 'triangle' },
    ]);
  }

  public triggerTourCue(stopIndex: number): void {
    if (this.isSilenced() || !this.ctx || !this.masterGain) return;
    const baseHz = 660 + (stopIndex % 4) * 88;
    this.playToneSequence([
      { freqHz: baseHz, delaySec: 0, durSec: 0.08, gain: 0.036, type: 'sine' },
      { freqHz: baseHz * 1.25, delaySec: 0.06, durSec: 0.11, gain: 0.034, type: 'sine' },
    ]);
  }

  public dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.enabled = false;
    this.detachLifecycleListeners();

    const safeStop = (node: AudioScheduledSourceNode | null) => {
      if (!node) return;
      try {
        node.stop();
      } catch {
        // Ignore already-stopped source nodes
      }
      try {
        node.disconnect();
      } catch {
        // Ignore disconnect errors
      }
    };

    safeStop(this.windSource);
    safeStop(this.windLfo);
    safeStop(this.rotorOscA);
    safeStop(this.rotorOscB);

    const safeDisconnect = (node: AudioNode | null) => {
      if (!node) return;
      try {
        node.disconnect();
      } catch {
        // Ignore disconnect errors
      }
    };

    safeDisconnect(this.windLfoGain);
    safeDisconnect(this.windFilter);
    safeDisconnect(this.windGain);
    safeDisconnect(this.rotorFilter);
    safeDisconnect(this.rotorGain);
    safeDisconnect(this.masterGain);

    this.windSource = null;
    this.windLfo = null;
    this.windLfoGain = null;
    this.windFilter = null;
    this.windGain = null;
    this.rotorOscA = null;
    this.rotorOscB = null;
    this.rotorFilter = null;
    this.rotorGain = null;
    this.masterGain = null;

    if (this.ctx) {
      try {
        void this.ctx.close();
      } catch {
        // Ignore close errors
      }
      this.ctx = null;
    }
  }

  private ensureGraphInitialized(): boolean {
    if (this.ctx) return true;
    const ctx = this.createContextFn();
    if (!ctx) return false;

    try {
      const masterGain = ctx.createGain();
      masterGain.gain.setValueAtTime(0.0, ctx.currentTime);
      masterGain.connect(ctx.destination);

      // Layer 1: High-Altitude Alpine Mountain Wind
      const windBuffer = createAlpineWindBuffer(ctx);
      const windSource = ctx.createBufferSource();
      windSource.buffer = windBuffer;
      windSource.loop = true;

      const windFilter = ctx.createBiquadFilter();
      windFilter.type = 'bandpass';
      windFilter.frequency.setValueAtTime(380, ctx.currentTime);
      windFilter.Q.setValueAtTime(1.55, ctx.currentTime);

      const windLfo = ctx.createOscillator();
      windLfo.type = 'sine';
      windLfo.frequency.setValueAtTime(0.14, ctx.currentTime);
      const windLfoGain = ctx.createGain();
      windLfoGain.gain.setValueAtTime(115, ctx.currentTime);
      windLfo.connect(windLfoGain);
      windLfoGain.connect(windFilter.frequency);

      const windGain = ctx.createGain();
      windGain.gain.setValueAtTime(0.044, ctx.currentTime);

      windSource.connect(windFilter);
      windFilter.connect(windGain);
      windGain.connect(masterGain);

      // Layer 2: Quadcopter Brushless Rotor Harmonic Hum
      const rotorFilter = ctx.createBiquadFilter();
      rotorFilter.type = 'lowpass';
      rotorFilter.frequency.setValueAtTime(520, ctx.currentTime);
      rotorFilter.Q.setValueAtTime(1.2, ctx.currentTime);

      const rotorGain = ctx.createGain();
      rotorGain.gain.setValueAtTime(0.055, ctx.currentTime);

      const rotorOscA = ctx.createOscillator();
      rotorOscA.type = 'sawtooth';
      rotorOscA.frequency.setValueAtTime(118, ctx.currentTime);

      const rotorOscB = ctx.createOscillator();
      rotorOscB.type = 'triangle';
      rotorOscB.frequency.setValueAtTime(238.5, ctx.currentTime);

      rotorOscA.connect(rotorFilter);
      rotorOscB.connect(rotorFilter);
      rotorFilter.connect(rotorGain);
      rotorGain.connect(masterGain);

      windSource.start();
      windLfo.start();
      rotorOscA.start();
      rotorOscB.start();

      this.ctx = ctx;
      this.masterGain = masterGain;
      this.windSource = windSource;
      this.windFilter = windFilter;
      this.windLfo = windLfo;
      this.windLfoGain = windLfoGain;
      this.windGain = windGain;
      this.rotorFilter = rotorFilter;
      this.rotorGain = rotorGain;
      this.rotorOscA = rotorOscA;
      this.rotorOscB = rotorOscB;
      return true;
    } catch {
      try {
        void ctx.close();
      } catch {
        // Ignore cleanup failure
      }
      return false;
    }
  }

  private playToneSequence(
    notes: ReadonlyArray<{
      readonly freqHz: number;
      readonly delaySec: number;
      readonly durSec: number;
      readonly gain: number;
      readonly type: OscillatorType;
    }>,
  ): void {
    if (!this.ctx || !this.masterGain) return;
    try {
      const baseNow = this.ctx.currentTime;
      for (let i = 0; i < notes.length; i++) {
        const n = notes[i];
        const t0 = baseNow + n.delaySec;
        const osc = this.ctx.createOscillator();
        const env = this.ctx.createGain();
        osc.type = n.type;
        osc.frequency.setValueAtTime(n.freqHz, t0);

        env.gain.setValueAtTime(0.0001, t0);
        env.gain.linearRampToValueAtTime(n.gain, t0 + 0.014);
        env.gain.exponentialRampToValueAtTime(0.0001, t0 + n.durSec);

        osc.connect(env);
        env.connect(this.masterGain);
        osc.start(t0);
        osc.stop(t0 + n.durSec + 0.02);
      }
      this.lastCueCount += 1;
    } catch {
      // Safe no-op if audio node scheduling fails
    }
  }

  private applyMuteState(): void {
    if (!this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;
    const shouldSilence = !this.enabled || this.externalPaused || this.hiddenPaused || this.disposed;
    try {
      this.masterGain.gain.cancelScheduledValues(now);
      if (shouldSilence) {
        this.masterGain.gain.setTargetAtTime(0.0, now, 0.025);
        if (this.ctx.state === 'running' && typeof this.ctx.suspend === 'function') {
          void this.ctx.suspend();
        }
      } else {
        if (this.ctx.state === 'suspended' && typeof this.ctx.resume === 'function') {
          void this.ctx.resume();
        }
        this.masterGain.gain.setTargetAtTime(0.82, now, 0.05);
      }
    } catch {
      // Defensive guard against mock/closed contexts
    }
  }

  private readonly handleVisibilityChange = (): void => {
    if (typeof document === 'undefined') return;
    this.hiddenPaused = document.hidden;
    this.applyMuteState();
  };

  private readonly handlePauseBgWebgl = (ev: Event): void => {
    const custom = ev as CustomEvent<{ paused?: boolean }>;
    this.setPaused(Boolean(custom.detail?.paused));
  };

  private attachLifecycleListeners(): void {
    if (!this.autoAttachLifecycle || this.lifecycleAttached) return;
    this.lifecycleAttached = true;
    if (typeof document !== 'undefined') {
      this.hiddenPaused = document.hidden;
      document.addEventListener('visibilitychange', this.handleVisibilityChange);
    }
    if (typeof window !== 'undefined') {
      window.addEventListener('tvt:pause-bg-webgl', this.handlePauseBgWebgl as EventListener);
    }
  }

  private detachLifecycleListeners(): void {
    if (!this.lifecycleAttached) return;
    this.lifecycleAttached = false;
    if (typeof document !== 'undefined') {
      document.removeEventListener('visibilitychange', this.handleVisibilityChange);
    }
    if (typeof window !== 'undefined') {
      window.removeEventListener('tvt:pause-bg-webgl', this.handlePauseBgWebgl as EventListener);
    }
  }
}
