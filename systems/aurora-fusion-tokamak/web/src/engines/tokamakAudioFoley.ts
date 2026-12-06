import type { TokamakActivityPhaseId } from "./tokamakActivityDirector";

export type TokamakAudioStatus = "muted" | "active" | "suspended" | "unavailable";

export interface TokamakAudioTelemetry {
  readonly toroidalFieldT: number;
  readonly auxHeatingMw: number;
  readonly energyGainQ: number;
  readonly nbiBeamPower: number;
  readonly elmAlertLevel: number;
  readonly ignitionCrownGlow: number;
  readonly quenchLevel: number;
  readonly activePhase: TokamakActivityPhaseId;
  readonly isPlaying: boolean;
}

export interface TokamakAudioSynthParams {
  readonly masterGain: number;
  readonly droneFundamentalHz: number;
  readonly droneHarmonicHz: number;
  readonly droneFilterHz: number;
  readonly droneGain: number;
  readonly nbiShimmerHz: number;
  readonly nbiFilterHz: number;
  readonly nbiNoiseGain: number;
  readonly nbiToneGain: number;
  readonly ignitionChordGain: number;
  readonly ignitionBaseHz: number;
  readonly elmPulseGain: number;
}

function clamp(v: number, lo: number, hi: number): number {
  if (!Number.isFinite(v)) return lo;
  return v < lo ? lo : v > hi ? hi : v;
}

/**
 * Pure deterministic synthesizer parameter mapping from live tokamak physics &
 * Living Stage choreography into warm superconducting acoustics.
 */
export function computeTokamakSoundscape(
  telemetry: Readonly<TokamakAudioTelemetry>,
): TokamakAudioSynthParams {
  const bt = clamp(telemetry.toroidalFieldT, 2.0, 14.0);
  const btNorm = (bt - 2.0) / 12.0; // 0..1
  const auxNorm = clamp(telemetry.auxHeatingMw / 120.0, 0, 1);
  const nbiPower = clamp(telemetry.nbiBeamPower, 0, 1);
  const elm = clamp(telemetry.elmAlertLevel, 0, 1);
  const crown = clamp(telemetry.ignitionCrownGlow, 0, 1);
  const quench = clamp(telemetry.quenchLevel, 0, 1);
  const qNorm = clamp((telemetry.energyGainQ - 8.5) / 6.5, 0, 1);

  // Warm superconducting toroidal coil fundamental (54 Hz @ 2T -> 114 Hz @ 14T)
  const droneFundamentalHz = 54 + btNorm * 60 - quench * 12;
  const droneHarmonicHz = droneFundamentalHz * 1.5; // Pure musical fifth
  const droneFilterHz = 185 + btNorm * 190 + nbiPower * 70 - quench * 55;
  const droneGain = telemetry.isPlaying ? 0.11 + btNorm * 0.045 : 0.0;

  // Crisp 1 MeV Neutral Beam Injector shimmer + plasma stream air
  const nbiComposite = clamp(nbiPower * 0.72 + auxNorm * 0.28, 0, 1);
  const nbiShimmerHz = 310 + nbiComposite * 240 + btNorm * 55;
  const nbiFilterHz = 620 + nbiComposite * 1380 + quench * 480;
  const nbiNoiseGain = telemetry.isPlaying
    ? 0.008 + nbiComposite * 0.042 + quench * 0.025
    : 0.0;
  const nbiToneGain = telemetry.isPlaying ? nbiComposite * 0.032 : 0.0;

  // Q > 10 Burning Plasma Ignition open-fifth + ninth harmonic chord
  const ignitionBlend = clamp(
    Math.max(crown, qNorm * 0.85) * (1 - quench * 0.85),
    0,
    1,
  );
  const ignitionChordGain = telemetry.isPlaying ? ignitionBlend * 0.042 : 0.0;
  const ignitionBaseHz = 220 + btNorm * 24;

  // Subtle RWM Saddle-Coil ELM damping harmonic pulse
  const elmPulseGain = telemetry.isPlaying ? elm * 0.028 * (1 - quench * 0.6) : 0.0;

  return {
    masterGain: telemetry.isPlaying ? 0.34 : 0.0,
    droneFundamentalHz,
    droneHarmonicHz,
    droneFilterHz,
    droneGain,
    nbiShimmerHz,
    nbiFilterHz,
    nbiNoiseGain,
    nbiToneGain,
    ignitionChordGain,
    ignitionBaseHz,
    elmPulseGain,
  };
}

interface AudioParamLike {
  value: number;
  setTargetAtTime(target: number, startTime: number, timeConstant: number): void;
}

interface AudioNodeLike {
  connect(dest: AudioNodeLike): AudioNodeLike | void;
  disconnect(): void;
}

interface GainNodeLike extends AudioNodeLike {
  readonly gain: AudioParamLike;
}

interface OscillatorNodeLike extends AudioNodeLike {
  type: OscillatorType;
  readonly frequency: AudioParamLike;
  start(when?: number): void;
  stop(when?: number): void;
}

interface BiquadFilterNodeLike extends AudioNodeLike {
  type: BiquadFilterType;
  readonly frequency: AudioParamLike;
  readonly Q: AudioParamLike;
}

interface AudioBufferLike {
  getChannelData(channel: number): Float32Array;
}

interface AudioBufferSourceNodeLike extends AudioNodeLike {
  buffer: AudioBufferLike | null;
  loop: boolean;
  start(when?: number): void;
  stop(when?: number): void;
}

export interface AudioContextLike {
  readonly currentTime: number;
  readonly sampleRate: number;
  readonly state: AudioContextState;
  readonly destination: AudioNodeLike;
  createGain(): GainNodeLike;
  createOscillator(): OscillatorNodeLike;
  createBiquadFilter(): BiquadFilterNodeLike;
  createBuffer(channels: number, length: number, sampleRate: number): AudioBufferLike;
  createBufferSource(): AudioBufferSourceNodeLike;
  resume(): Promise<void>;
  suspend(): Promise<void>;
  close(): Promise<void>;
}

export interface TokamakAudioFoleyOptions {
  readonly createContext?: () => AudioContextLike | null;
}

function defaultCreateAudioContext(): AudioContextLike | null {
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

interface AudioGraphNodes {
  ctx: AudioContextLike;
  masterGain: GainNodeLike;
  droneFilter: BiquadFilterNodeLike;
  droneGain: GainNodeLike;
  droneOsc1: OscillatorNodeLike;
  droneOsc2: OscillatorNodeLike;
  droneLfo: OscillatorNodeLike;
  droneLfoGain: GainNodeLike;
  nbiNoiseSource: AudioBufferSourceNodeLike;
  nbiNoiseFilter: BiquadFilterNodeLike;
  nbiNoiseGain: GainNodeLike;
  nbiShimmerOsc: OscillatorNodeLike;
  nbiShimmerGain: GainNodeLike;
  elmOsc: OscillatorNodeLike;
  elmGain: GainNodeLike;
  chordOsc1: OscillatorNodeLike;
  chordOsc2: OscillatorNodeLike;
  chordOsc3: OscillatorNodeLike;
  chordGain: GainNodeLike;
}

/**
 * Wave 19C Opt-In Procedural Web Audio Fusion Tokamak Soundscape.
 * - Strictly muted by default (zero AudioContext created until user clicks Sound: ON).
 * - Synthesizes warm superconducting coil drone (B_T), crisp NBI pulse shimmer,
 *   RWM ELM damping tone, and Q>10 harmonic ignition chord.
 * - Auto-silences on tvt:pause-bg-webgl, document.hidden, or simulation pause.
 */
export class TokamakAudioFoley {
  private readonly createContextFn: () => AudioContextLike | null;
  private graph: AudioGraphNodes | null = null;
  private enabled = false;
  private externalPaused = false;
  private hiddenPaused = false;
  private unavailable = false;
  private disposed = false;
  private lastTelemetry: TokamakAudioTelemetry | null = null;

  public constructor(options?: TokamakAudioFoleyOptions) {
    this.createContextFn = options?.createContext ?? defaultCreateAudioContext;
    this.attachLifecycleListeners();
  }

  public get isEnabled(): boolean {
    return this.enabled && !this.unavailable;
  }

  public get status(): TokamakAudioStatus {
    if (this.unavailable) return "unavailable";
    if (!this.enabled) return "muted";
    if (this.externalPaused || this.hiddenPaused) return "suspended";
    return "active";
  }

  private readonly handleVisibility = (): void => {
    if (typeof document === "undefined") return;
    this.hiddenPaused = document.hidden;
    this.syncGateState();
  };

  private readonly handleModalPause = (ev: Event): void => {
    const paused = Boolean((ev as CustomEvent<{ paused?: boolean }>).detail?.paused);
    this.externalPaused = paused;
    this.syncGateState();
  };

  private attachLifecycleListeners(): void {
    if (typeof document !== "undefined") {
      this.hiddenPaused = document.hidden;
      document.addEventListener("visibilitychange", this.handleVisibility);
    }
    if (typeof window !== "undefined") {
      window.addEventListener("tvt:pause-bg-webgl", this.handleModalPause);
    }
  }

  private ensureGraph(): boolean {
    if (this.disposed || this.unavailable) return false;
    if (this.graph) return true;

    const ctx = this.createContextFn();
    if (!ctx) {
      this.unavailable = true;
      return false;
    }

    try {
      const masterGain = ctx.createGain();
      masterGain.gain.value = 0.0001;
      masterGain.connect(ctx.destination);

      // 1. Warm Superconducting Toroidal Harmonic Drone (B_T modulated)
      const droneFilter = ctx.createBiquadFilter();
      droneFilter.type = "lowpass";
      droneFilter.frequency.value = 230;
      droneFilter.Q.value = 1.3;

      const droneGain = ctx.createGain();
      droneGain.gain.value = 0.0001;

      const droneOsc1 = ctx.createOscillator();
      droneOsc1.type = "sine";
      droneOsc1.frequency.value = 70;

      const droneOsc2 = ctx.createOscillator();
      droneOsc2.type = "triangle";
      droneOsc2.frequency.value = 105;

      const droneLfo = ctx.createOscillator();
      droneLfo.type = "sine";
      droneLfo.frequency.value = 0.24;

      const droneLfoGain = ctx.createGain();
      droneLfoGain.gain.value = 18;
      droneLfo.connect(droneLfoGain);
      droneLfoGain.connect(droneFilter.frequency as unknown as AudioNodeLike);

      droneOsc1.connect(droneFilter);
      droneOsc2.connect(droneFilter);
      droneFilter.connect(droneGain);
      droneGain.connect(masterGain);

      // 2. NBI Neutral Beam 1 MeV Pulse Shimmer (deterministic filtered noise + resonant tone)
      const sampleRate = Math.max(8000, ctx.sampleRate || 44100);
      const bufferLen = Math.min(sampleRate * 2, 96000);
      const noiseBuf = ctx.createBuffer(1, bufferLen, sampleRate);
      const ch = noiseBuf.getChannelData(0);
      let lfsr = 0x20261205;
      let pink = 0;
      for (let i = 0; i < bufferLen; i++) {
        lfsr = (Math.imul(lfsr, 1664525) + 1013904223) | 0;
        const white = ((lfsr >>> 0) / 4294967295) * 2 - 1;
        pink = pink * 0.92 + white * 0.08;
        ch[i] = pink * 2.2;
      }

      const nbiNoiseSource = ctx.createBufferSource();
      nbiNoiseSource.buffer = noiseBuf;
      nbiNoiseSource.loop = true;

      const nbiNoiseFilter = ctx.createBiquadFilter();
      nbiNoiseFilter.type = "bandpass";
      nbiNoiseFilter.frequency.value = 920;
      nbiNoiseFilter.Q.value = 2.4;

      const nbiNoiseGain = ctx.createGain();
      nbiNoiseGain.gain.value = 0.0001;

      nbiNoiseSource.connect(nbiNoiseFilter);
      nbiNoiseFilter.connect(nbiNoiseGain);
      nbiNoiseGain.connect(masterGain);

      const nbiShimmerOsc = ctx.createOscillator();
      nbiShimmerOsc.type = "sine";
      nbiShimmerOsc.frequency.value = 420;

      const nbiShimmerGain = ctx.createGain();
      nbiShimmerGain.gain.value = 0.0001;
      nbiShimmerOsc.connect(nbiShimmerGain);
      nbiShimmerGain.connect(masterGain);

      // 3. RWM Saddle-Coil ELM Damping Tone
      const elmOsc = ctx.createOscillator();
      elmOsc.type = "triangle";
      elmOsc.frequency.value = 148;
      const elmGain = ctx.createGain();
      elmGain.gain.value = 0.0001;
      elmOsc.connect(elmGain);
      elmGain.connect(masterGain);

      // 4. Q > 10 Burning Plasma Ignition Harmonic Chord (A3 + E4 + B4 open ninth)
      const chordGain = ctx.createGain();
      chordGain.gain.value = 0.0001;
      chordGain.connect(masterGain);

      const chordOsc1 = ctx.createOscillator();
      chordOsc1.type = "sine";
      chordOsc1.frequency.value = 220;
      const chordOsc2 = ctx.createOscillator();
      chordOsc2.type = "sine";
      chordOsc2.frequency.value = 330;
      const chordOsc3 = ctx.createOscillator();
      chordOsc3.type = "sine";
      chordOsc3.frequency.value = 495;

      chordOsc1.connect(chordGain);
      chordOsc2.connect(chordGain);
      chordOsc3.connect(chordGain);

      droneOsc1.start();
      droneOsc2.start();
      droneLfo.start();
      nbiNoiseSource.start();
      nbiShimmerOsc.start();
      elmOsc.start();
      chordOsc1.start();
      chordOsc2.start();
      chordOsc3.start();

      this.graph = {
        ctx,
        masterGain,
        droneFilter,
        droneGain,
        droneOsc1,
        droneOsc2,
        droneLfo,
        droneLfoGain,
        nbiNoiseSource,
        nbiNoiseFilter,
        nbiNoiseGain,
        nbiShimmerOsc,
        nbiShimmerGain,
        elmOsc,
        elmGain,
        chordOsc1,
        chordOsc2,
        chordOsc3,
        chordGain,
      };
      return true;
    } catch {
      this.unavailable = true;
      return false;
    }
  }

  private syncGateState(): void {
    const g = this.graph;
    if (!g || this.disposed) return;

    const shouldPlay = this.enabled && !this.externalPaused && !this.hiddenPaused;
    const now = g.ctx.currentTime;

    if (!shouldPlay) {
      g.masterGain.gain.setTargetAtTime(0.0001, now, 0.05);
      if (g.ctx.state === "running") {
        void g.ctx.suspend().catch(() => undefined);
      }
      return;
    }

    if (g.ctx.state === "suspended") {
      void g.ctx.resume().catch(() => undefined);
    }
    if (this.lastTelemetry) {
      this.applyParams(computeTokamakSoundscape(this.lastTelemetry));
    } else {
      g.masterGain.gain.setTargetAtTime(0.28, now, 0.1);
    }
  }

  private applyParams(p: TokamakAudioSynthParams): void {
    const g = this.graph;
    if (!g) return;
    const now = g.ctx.currentTime;
    const tau = 0.09;

    g.masterGain.gain.setTargetAtTime(Math.max(0.0001, p.masterGain), now, tau);
    g.droneOsc1.frequency.setTargetAtTime(p.droneFundamentalHz, now, tau);
    g.droneOsc2.frequency.setTargetAtTime(p.droneHarmonicHz, now, tau);
    g.droneFilter.frequency.setTargetAtTime(p.droneFilterHz, now, tau);
    g.droneGain.gain.setTargetAtTime(Math.max(0.0001, p.droneGain), now, tau);

    g.nbiNoiseFilter.frequency.setTargetAtTime(p.nbiFilterHz, now, tau);
    g.nbiNoiseGain.gain.setTargetAtTime(Math.max(0.0001, p.nbiNoiseGain), now, tau);
    g.nbiShimmerOsc.frequency.setTargetAtTime(p.nbiShimmerHz, now, tau);
    g.nbiShimmerGain.gain.setTargetAtTime(Math.max(0.0001, p.nbiToneGain), now, tau);

    g.elmGain.gain.setTargetAtTime(Math.max(0.0001, p.elmPulseGain), now, tau);

    g.chordOsc1.frequency.setTargetAtTime(p.ignitionBaseHz, now, 0.18);
    g.chordOsc2.frequency.setTargetAtTime(p.ignitionBaseHz * 1.5, now, 0.18);
    g.chordOsc3.frequency.setTargetAtTime(p.ignitionBaseHz * 2.25, now, 0.18);
    g.chordGain.gain.setTargetAtTime(Math.max(0.0001, p.ignitionChordGain), now, 0.18);
  }

  /** Toggle procedural audio cleanly from a user gesture. Never throws if Web Audio unavailable. */
  public setEnabled(enabled: boolean): boolean {
    if (this.disposed) return false;
    this.enabled = Boolean(enabled);
    if (this.enabled) {
      if (!this.ensureGraph()) {
        this.enabled = false;
        return false;
      }
    }
    this.syncGateState();
    return this.isEnabled;
  }

  /** External pause hook (e.g. Docs modal open or tab hidden) */
  public setExternalPaused(paused: boolean): void {
    this.externalPaused = Boolean(paused);
    this.syncGateState();
  }

  /** Zero-allocation frame telemetry update (no-op when muted or suspended) */
  public update(telemetry: Readonly<TokamakAudioTelemetry>): void {
    this.lastTelemetry = telemetry;
    if (!this.enabled || this.externalPaused || this.hiddenPaused || !this.graph || this.disposed) {
      return;
    }
    this.applyParams(computeTokamakSoundscape(telemetry));
  }

  public dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.enabled = false;

    if (typeof document !== "undefined") {
      document.removeEventListener("visibilitychange", this.handleVisibility);
    }
    if (typeof window !== "undefined") {
      window.removeEventListener("tvt:pause-bg-webgl", this.handleModalPause);
    }

    const g = this.graph;
    this.graph = null;
    if (g) {
      const stoppers = [
        g.droneOsc1,
        g.droneOsc2,
        g.droneLfo,
        g.nbiNoiseSource,
        g.nbiShimmerOsc,
        g.elmOsc,
        g.chordOsc1,
        g.chordOsc2,
        g.chordOsc3,
      ];
      for (let i = 0; i < stoppers.length; i++) {
        try {
          stoppers[i].stop();
        } catch {
          // Already stopped
        }
        try {
          stoppers[i].disconnect();
        } catch {
          // Ignore disconnect errors
        }
      }
      try {
        g.masterGain.disconnect();
      } catch {
        // Ignore
      }
      void g.ctx.close().catch(() => undefined);
    }
  }
}
