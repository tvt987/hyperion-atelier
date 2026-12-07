import type { CitadelActivityPhase } from "./citadelActivityDirector";

export interface AudioParamLike {
  value: number;
  setValueAtTime(value: number, startTime: number): unknown;
  linearRampToValueAtTime(value: number, endTime: number): unknown;
  exponentialRampToValueAtTime(value: number, endTime: number): unknown;
  cancelScheduledValues?(cancelTime: number): unknown;
}

export interface AudioNodeLike {
  connect(destination: AudioNodeLike): unknown;
  disconnect(): void;
}

export interface GainNodeLike extends AudioNodeLike {
  readonly gain: AudioParamLike;
}

export interface OscillatorNodeLike extends AudioNodeLike {
  type: OscillatorType;
  readonly frequency: AudioParamLike;
  start(when?: number): void;
  stop(when?: number): void;
}

export interface BiquadFilterNodeLike extends AudioNodeLike {
  type: BiquadFilterType;
  readonly frequency: AudioParamLike;
  readonly Q: AudioParamLike;
}

export interface AudioContextLike {
  readonly state: AudioContextState;
  readonly currentTime: number;
  readonly destination: AudioNodeLike;
  createGain(): GainNodeLike;
  createOscillator(): OscillatorNodeLike;
  createBiquadFilter(): BiquadFilterNodeLike;
  resume(): Promise<void>;
  suspend(): Promise<void>;
  close(): Promise<void>;
}

export interface CitadelAudioFoleyOptions {
  readonly audioContextFactory?: () => AudioContextLike | null;
  readonly attachWindowListeners?: boolean;
  readonly onEnabledChange?: (enabled: boolean) => void;
}

function defaultAudioContextFactory(): AudioContextLike | null {
  if (typeof window === "undefined") return null;
  const win = window as unknown as {
    AudioContext?: new () => AudioContextLike;
    webkitAudioContext?: new () => AudioContextLike;
  };
  const Ctor = win.AudioContext ?? win.webkitAudioContext;
  if (!Ctor) return null;
  try {
    return new Ctor();
  } catch {
    return null;
  }
}

const AMBIENT_BED_GAIN = 0.032;
const MASTER_ACTIVE_GAIN = 0.52;

/**
 * Opt-In Procedural Web Audio Zero-Trust Citadel Foley ($0, zero external files, CSP-safe).
 *
 * - Strictly muted by default: creates ZERO AudioContext until explicit user opt-in.
 * - Synthesizes cleanroom HSM vault hum, SPIFFE SVID courier attestation arpeggio,
 *   hex-laser mTLS collimator lock chimes, and drop-down magnetic quarantine cage clamp pulses.
 * - Auto-silences immediately on `tvt:pause-bg-webgl`, `document.hidden`, Docs open, or dispose().
 * - Safe no-op fallback if Web Audio API is unavailable.
 */
export class CitadelAudioFoley {
  private readonly factory: () => AudioContextLike | null;
  private readonly attachListeners: boolean;
  private readonly onEnabledChange?: (enabled: boolean) => void;

  private ctx: AudioContextLike | null = null;
  private masterGain: GainNodeLike | null = null;
  private ambientGain: GainNodeLike | null = null;
  private ambientFilter: BiquadFilterNodeLike | null = null;
  private humOscLow: OscillatorNodeLike | null = null;
  private humOscMid: OscillatorNodeLike | null = null;
  private humOscAir: OscillatorNodeLike | null = null;

  private enabled = false;
  private pausedByEvent = false;
  private pausedByExternal = false;
  private pausedByHidden = false;
  private disposed = false;
  private listenersAttached = false;

  public constructor(options?: CitadelAudioFoleyOptions) {
    this.factory = options?.audioContextFactory ?? defaultAudioContextFactory;
    this.attachListeners = options?.attachWindowListeners ?? true;
    this.onEnabledChange = options?.onEnabledChange;

    if (typeof document !== "undefined") {
      this.pausedByHidden = document.hidden;
    }
    if (this.attachListeners) {
      this.attachLifecycleListeners();
    }
  }

  public isEnabled(): boolean {
    return this.enabled && !this.disposed;
  }

  public isSilenced(): boolean {
    return (
      this.disposed ||
      !this.enabled ||
      this.pausedByEvent ||
      this.pausedByExternal ||
      this.pausedByHidden
    );
  }

  public hasAudioContext(): boolean {
    return this.ctx !== null;
  }

  public isDisposed(): boolean {
    return this.disposed;
  }

  public setEnabled(next: boolean): boolean {
    if (this.disposed) return false;
    if (next === this.enabled) return this.enabled;

    if (next) {
      const initialized = this.ensureAudioGraph();
      if (!initialized) {
        this.enabled = false;
        this.onEnabledChange?.(false);
        return false;
      }
      this.enabled = true;
      this.syncOutputState();
      if (!this.isSilenced()) {
        this.playMtlsRotationChime();
      }
    } else {
      this.enabled = false;
      this.syncOutputState();
    }

    this.onEnabledChange?.(this.enabled);
    return this.enabled;
  }

  public toggle(): boolean {
    return this.setEnabled(!this.enabled);
  }

  public setExternalPaused(paused: boolean): void {
    if (this.disposed || paused === this.pausedByExternal) return;
    this.pausedByExternal = paused;
    this.syncOutputState();
  }

  public playPhaseCue(phase: CitadelActivityPhase): void {
    if (this.isSilenced() || !this.ctx || !this.masterGain) return;
    if (phase === "svid-issue") {
      this.playSvidIssuanceArpeggio();
    } else if (phase === "mtls-verify") {
      this.playMtlsRotationChime();
      this.playTurretLaserLockCue();
    } else if (phase === "rogue-trap") {
      this.playQuarantineLockPulse();
    } else {
      this.playCitadelLockChord();
    }
  }

  /**
   * Cryptographic SPIFFE SVID token-issuance crystalline arpeggio (E5 -> B5 -> E6).
   */
  public playSvidIssuanceArpeggio(): void {
    if (this.isSilenced() || !this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;
    const notes = [659.25, 987.77, 1318.51];
    for (let i = 0; i < notes.length; i += 1) {
      const start = now + i * 0.068;
      this.scheduleTone({
        freq: notes[i],
        type: i === 2 ? "triangle" : "sine",
        start,
        attack: 0.008,
        duration: 0.24,
        peakGain: i === 2 ? 0.075 : 0.09,
        filterHz: 3400,
      });
    }
  }

  /**
   * Mutual TLS 1.3 handshake & SVID rotation confirmation chime (A4 -> E5 -> C#6).
   */
  public playMtlsRotationChime(): void {
    if (this.isSilenced() || !this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;
    this.scheduleTone({
      freq: 440,
      type: "sine",
      start: now,
      attack: 0.01,
      duration: 0.22,
      peakGain: 0.085,
      filterHz: 2400,
    });
    this.scheduleTone({
      freq: 659.25,
      type: "sine",
      start: now + 0.075,
      attack: 0.008,
      duration: 0.28,
      peakGain: 0.09,
      filterHz: 2800,
    });
    this.scheduleTone({
      freq: 1108.73,
      type: "triangle",
      start: now + 0.14,
      attack: 0.006,
      duration: 0.2,
      peakGain: 0.045,
      filterHz: 3200,
    });
  }

  /**
   * Rogue-Pod Quarantine pulse & perimeter bulkhead shield lock tone.
   */
  public playQuarantineLockPulse(): void {
    if (this.isSilenced() || !this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;

    // 1. Deep electromagnetic bulkhead seal thump (110 Hz -> 68 Hz)
    this.scheduleTone({
      freq: 110,
      endFreq: 68,
      type: "triangle",
      start: now,
      attack: 0.006,
      duration: 0.26,
      peakGain: 0.14,
      filterHz: 360,
    });

    // 2. Sharp controlled dual quarantine lock pulses (311 Hz -> 233 Hz)
    this.scheduleTone({
      freq: 311.13,
      endFreq: 233.08,
      type: "sawtooth",
      start: now + 0.02,
      attack: 0.005,
      duration: 0.14,
      peakGain: 0.065,
      filterHz: 960,
      filterType: "bandpass",
    });
    this.scheduleTone({
      freq: 293.66,
      endFreq: 220.0,
      type: "sawtooth",
      start: now + 0.19,
      attack: 0.005,
      duration: 0.16,
      peakGain: 0.055,
      filterHz: 880,
      filterType: "bandpass",
    });

    // 3. Crisp telemetry intercept confirmation glint
    this.scheduleTone({
      freq: 880,
      type: "sine",
      start: now + 0.22,
      attack: 0.004,
      duration: 0.12,
      peakGain: 0.05,
      filterHz: 2600,
    });
  }

  /**
   * Zero-Trust Crown Vault verification seal chord (C5 + G5 + B5 + D6).
   */
  public playCitadelLockChord(): void {
    if (this.isSilenced() || !this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;
    const chord = [523.25, 783.99, 987.77, 1174.66];
    for (let i = 0; i < chord.length; i += 1) {
      this.scheduleTone({
        freq: chord[i],
        type: "sine",
        start: now + i * 0.048,
        attack: 0.012,
        duration: 0.36,
        peakGain: 0.065,
        filterHz: 3000,
      });
    }
  }

  /**
   * Crisp optical collimator servo-lock chirp for Twin Hex-Laser Gatekeeper Turrets.
   */
  public playTurretLaserLockCue(): void {
    if (this.isSilenced() || !this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;
    this.scheduleTone({
      freq: 740,
      endFreq: 1174.66,
      type: "sine",
      start: now,
      attack: 0.004,
      duration: 0.13,
      peakGain: 0.075,
      filterHz: 3200,
    });
    this.scheduleTone({
      freq: 1480,
      type: "triangle",
      start: now + 0.085,
      attack: 0.004,
      duration: 0.14,
      peakGain: 0.055,
      filterHz: 3600,
    });
  }

  /**
   * Subtle crystalline tone when Guided Tour transitions to a new architectural stop.
   */
  public playTourStopCue(stopIndex: number): void {
    if (this.isSilenced() || !this.ctx || !this.masterGain) return;
    const scale = [587.33, 739.99, 880.0, 1174.66];
    const freq = scale[Math.abs(stopIndex) % scale.length];
    const now = this.ctx.currentTime;
    this.scheduleTone({
      freq,
      type: "sine",
      start: now,
      attack: 0.01,
      duration: 0.22,
      peakGain: 0.055,
      filterHz: 2600,
    });
  }

  public dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.enabled = false;
    this.detachLifecycleListeners();

    const oscs = [this.humOscLow, this.humOscMid, this.humOscAir];
    for (const osc of oscs) {
      if (!osc) continue;
      try {
        osc.stop();
      } catch {
        // Ignore already-stopped oscillator
      }
      try {
        osc.disconnect();
      } catch {
        // Ignore disconnect failure
      }
    }
    this.humOscLow = null;
    this.humOscMid = null;
    this.humOscAir = null;

    try {
      this.ambientFilter?.disconnect();
      this.ambientGain?.disconnect();
      this.masterGain?.disconnect();
    } catch {
      // Ignore cleanup disconnect failure
    }
    this.ambientFilter = null;
    this.ambientGain = null;
    this.masterGain = null;

    if (this.ctx) {
      const closingCtx = this.ctx;
      this.ctx = null;
      try {
        void closingCtx.close();
      } catch {
        // Ignore close failure
      }
    }
  }

  private ensureAudioGraph(): boolean {
    if (this.ctx && this.masterGain) return true;
    const created = this.factory();
    if (!created) return false;

    try {
      const master = created.createGain();
      master.gain.setValueAtTime(0.0001, created.currentTime);
      master.connect(created.destination);

      // Quiet cleanroom HSM vault hum bed (low-passed 58Hz + 116Hz + 174Hz harmonic air)
      const ambGain = created.createGain();
      ambGain.gain.setValueAtTime(AMBIENT_BED_GAIN, created.currentTime);

      const ambFilter = created.createBiquadFilter();
      ambFilter.type = "lowpass";
      ambFilter.frequency.setValueAtTime(220, created.currentTime);
      ambFilter.Q.setValueAtTime(0.7, created.currentTime);
      ambFilter.connect(ambGain);
      ambGain.connect(master);

      const oscLow = created.createOscillator();
      oscLow.type = "sine";
      oscLow.frequency.setValueAtTime(58, created.currentTime);
      oscLow.connect(ambFilter);
      oscLow.start();

      const oscMid = created.createOscillator();
      oscMid.type = "triangle";
      oscMid.frequency.setValueAtTime(116.25, created.currentTime);
      const midTrim = created.createGain();
      midTrim.gain.setValueAtTime(0.32, created.currentTime);
      oscMid.connect(midTrim);
      midTrim.connect(ambFilter);
      oscMid.start();

      const oscAir = created.createOscillator();
      oscAir.type = "sine";
      oscAir.frequency.setValueAtTime(174.4, created.currentTime);
      const airTrim = created.createGain();
      airTrim.gain.setValueAtTime(0.14, created.currentTime);
      oscAir.connect(airTrim);
      airTrim.connect(ambFilter);
      oscAir.start();

      this.ctx = created;
      this.masterGain = master;
      this.ambientGain = ambGain;
      this.ambientFilter = ambFilter;
      this.humOscLow = oscLow;
      this.humOscMid = oscMid;
      this.humOscAir = oscAir;
      return true;
    } catch {
      try {
        void created.close();
      } catch {
        // Ignore
      }
      return false;
    }
  }

  private scheduleTone(spec: {
    readonly freq: number;
    readonly endFreq?: number;
    readonly type: OscillatorType;
    readonly start: number;
    readonly attack: number;
    readonly duration: number;
    readonly peakGain: number;
    readonly filterHz: number;
    readonly filterType?: BiquadFilterType;
  }): void {
    if (!this.ctx || !this.masterGain) return;
    try {
      const osc = this.ctx.createOscillator();
      const filter = this.ctx.createBiquadFilter();
      const env = this.ctx.createGain();

      osc.type = spec.type;
      osc.frequency.setValueAtTime(spec.freq, spec.start);
      if (spec.endFreq && spec.endFreq > 0) {
        osc.frequency.exponentialRampToValueAtTime(spec.endFreq, spec.start + spec.duration);
      }

      filter.type = spec.filterType ?? "lowpass";
      filter.frequency.setValueAtTime(spec.filterHz, spec.start);
      filter.Q.setValueAtTime(spec.filterType === "bandpass" ? 2.4 : 0.8, spec.start);

      env.gain.setValueAtTime(0.0001, spec.start);
      env.gain.linearRampToValueAtTime(spec.peakGain, spec.start + spec.attack);
      env.gain.exponentialRampToValueAtTime(0.0001, spec.start + spec.duration);

      osc.connect(filter);
      filter.connect(env);
      env.connect(this.masterGain);

      osc.start(spec.start);
      osc.stop(spec.start + spec.duration + 0.02);
    } catch {
      // Defensive no-op if audio clock rejects scheduling
    }
  }

  private syncOutputState(): void {
    if (!this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;
    const silenced = this.isSilenced();
    try {
      this.masterGain.gain.cancelScheduledValues?.(now);
      this.masterGain.gain.setValueAtTime(
        Math.max(0.0001, this.masterGain.gain.value || 0.0001),
        now,
      );
      if (silenced) {
        this.masterGain.gain.linearRampToValueAtTime(0.0001, now + 0.05);
        if (this.ctx.state === "running") {
          void this.ctx.suspend();
        }
      } else {
        if (this.ctx.state === "suspended") {
          void this.ctx.resume();
        }
        this.masterGain.gain.linearRampToValueAtTime(MASTER_ACTIVE_GAIN, now + 0.18);
      }
    } catch {
      // Defensive no-op on restricted audio policies
    }
  }

  private readonly handlePauseBgWebgl = (ev: Event): void => {
    const paused = Boolean((ev as CustomEvent<{ paused?: boolean }>).detail?.paused);
    if (paused === this.pausedByEvent) return;
    this.pausedByEvent = paused;
    this.syncOutputState();
  };

  private readonly handleVisibilityChange = (): void => {
    if (typeof document === "undefined") return;
    this.pausedByHidden = document.hidden;
    this.syncOutputState();
  };

  private attachLifecycleListeners(): void {
    if (this.listenersAttached) return;
    this.listenersAttached = true;
    if (typeof window !== "undefined") {
      window.addEventListener("tvt:pause-bg-webgl", this.handlePauseBgWebgl);
    }
    if (typeof document !== "undefined") {
      document.addEventListener("visibilitychange", this.handleVisibilityChange);
    }
  }

  private detachLifecycleListeners(): void {
    if (!this.listenersAttached) return;
    this.listenersAttached = false;
    if (typeof window !== "undefined") {
      window.removeEventListener("tvt:pause-bg-webgl", this.handlePauseBgWebgl);
    }
    if (typeof document !== "undefined") {
      document.removeEventListener("visibilitychange", this.handleVisibilityChange);
    }
  }
}
