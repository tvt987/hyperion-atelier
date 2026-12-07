import type { SuperPodActivityPhase } from "./superpodActivityDirector";

export interface SuperPodFoleyTelemetry {
  /** Normalized cluster GPU compute load [0..1]. */
  readonly rackLoad: number;
  /** Peak or mean NVL72 rack junction temperature in Celsius (e.g., 42..92). */
  readonly avgTempC: number;
  /** Autonomous thermal-inspection drone activity / scan intensity [0..1]. */
  readonly droneIntensity: number;
  /** Current Living World choreography phase. */
  readonly phase: SuperPodActivityPhase;
  /** Whether the 3D stage is actively playing. */
  readonly isPlaying: boolean;
}

export interface SuperPodAudioFoleyOptions {
  /** Optional factory override for deterministic unit testing. */
  readonly audioContextFactory?: () => AudioContext | null;
  /** Master output ceiling gain (kept refined and non-fatiguing). Default: 0.22. */
  readonly masterGainCap?: number;
  /** Attach window/document lifecycle listeners automatically. Default: true. */
  readonly attachLifecycleListeners?: boolean;
}

export interface SuperPodAudioFoleySnapshot {
  readonly enabled: boolean;
  readonly suspended: boolean;
  readonly supported: boolean;
  readonly hasContext: boolean;
  readonly disposed: boolean;
}

type WindowWithWebkitAudio = typeof globalThis & {
  AudioContext?: typeof AudioContext;
  webkitAudioContext?: typeof AudioContext;
};

function defaultCreateAudioContext(): AudioContext | null {
  const g = globalThis as WindowWithWebkitAudio;
  const Ctor = g.AudioContext ?? g.webkitAudioContext;
  if (typeof Ctor !== "function") {
    return null;
  }
  try {
    return new Ctor();
  } catch {
    return null;
  }
}

function clamp01(v: number): number {
  if (!Number.isFinite(v)) return 0;
  return v < 0 ? 0 : v > 1 ? 1 : v;
}

/**
 * Deterministic pink-weighted noise generator for CDU liquid-cooling coolant flow.
 * Zero external audio assets, zero fetch calls, 100% CSP-safe.
 */
function buildCoolantFlowNoiseBuffer(ctx: AudioContext, durationSec = 2.0): AudioBuffer {
  const sampleRate = Math.max(8000, ctx.sampleRate || 44100);
  const length = Math.floor(sampleRate * durationSec);
  const buffer = ctx.createBuffer(1, length, sampleRate);
  const data = buffer.getChannelData(0);

  let seed = 0x5f3759df;
  let b0 = 0;
  let b1 = 0;
  let b2 = 0;

  for (let i = 0; i < length; i++) {
    // Deterministic LCG PRNG -> zero Math.random variance
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    const white = (seed / 0xffffffff) * 2 - 1;
    // 3-pole pinking filter for smooth pressurized fluid flow texture
    b0 = 0.997 * b0 + white * 0.0299;
    b1 = 0.985 * b1 + white * 0.0325;
    b2 = 0.95 * b2 + white * 0.0481;
    const sample = (b0 + b1 + b2 + white * 0.015) * 0.65;
    data[i] = Math.max(-1, Math.min(1, sample));
  }

  // Smooth cross-fade loop seam across the last 256 samples to avoid clicks
  const seam = Math.min(256, Math.floor(length * 0.1));
  for (let i = 0; i < seam; i++) {
    const t = i / seam;
    const tailIdx = length - seam + i;
    data[tailIdx] = data[tailIdx] * (1 - t) + data[i] * t;
  }

  return buffer;
}

/**
 * Opt-in procedural Web Audio API synthesizer for the NVL72 SuperPOD Hall.
 * - Muted by default; creates ZERO AudioContext until explicitly enabled by user gesture.
 * - Synthesizes CDU liquid-cooling flow, 60Hz power-bus hum, thermal drone whirr,
 *   and crisp NVLink AllReduce / Hot-Spare failover phase chimes.
 * - Auto-silences immediately on `tvt:pause-bg-webgl`, `document.hidden`,
 *   Docs drawer pause, or `dispose()`.
 */
export class SuperPodAudioFoley {
  private readonly contextFactory: () => AudioContext | null;
  private readonly masterGainCap: number;
  private readonly attachLifecycle: boolean;

  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private coolantGain: GainNode | null = null;
  private coolantFilter: BiquadFilterNode | null = null;
  private coolantSource: AudioBufferSourceNode | null = null;
  private humOsc60: OscillatorNode | null = null;
  private humOsc120: OscillatorNode | null = null;
  private humGain: GainNode | null = null;
  private droneOscA: OscillatorNode | null = null;
  private droneOscB: OscillatorNode | null = null;
  private droneFilter: BiquadFilterNode | null = null;
  private droneGain: GainNode | null = null;

  private userEnabled = false;
  private modalPaused = false;
  private externalPaused = false;
  private documentHidden = false;
  private disposed = false;
  private supported = true;
  private lastPhase: SuperPodActivityPhase | null = null;
  private listenersAttached = false;

  public constructor(options: SuperPodAudioFoleyOptions = {}) {
    this.contextFactory = options.audioContextFactory ?? defaultCreateAudioContext;
    this.masterGainCap = Math.max(0.02, Math.min(0.4, options.masterGainCap ?? 0.22));
    this.attachLifecycle = options.attachLifecycleListeners ?? true;

    if (typeof document !== "undefined") {
      this.documentHidden = Boolean(document.hidden);
    }

    if (this.attachLifecycle) {
      this.attachLifecycleGuards();
    }
  }

  public isEnabled(): boolean {
    return this.userEnabled && !this.disposed;
  }

  public getSnapshot(): SuperPodAudioFoleySnapshot {
    const isSilenced =
      this.disposed ||
      !this.userEnabled ||
      this.modalPaused ||
      this.externalPaused ||
      this.documentHidden;
    return {
      enabled: this.userEnabled && !this.disposed,
      suspended: isSilenced || (this.ctx ? this.ctx.state !== "running" : true),
      supported: this.supported,
      hasContext: this.ctx !== null,
      disposed: this.disposed,
    };
  }

  /**
   * Explicitly toggles or sets user opt-in audio state.
   * Creates the Web Audio graph lazily ONLY when enabled for the first time.
   */
  public setEnabled(enabled: boolean): boolean {
    if (this.disposed) {
      return false;
    }

    if (!enabled) {
      this.userEnabled = false;
      this.applySilenceState(true);
      return false;
    }

    if (!this.ensureAudioGraph()) {
      this.userEnabled = false;
      this.supported = false;
      return false;
    }

    this.userEnabled = true;
    this.syncPlaybackGate();
    if (!this.isEffectivelySilenced()) {
      this.triggerEnableConfirmChime();
    }
    return true;
  }

  public toggle(): boolean {
    return this.setEnabled(!this.userEnabled);
  }

  /**
   * Direct pause hook (e.g. Docs Drawer open/close) in addition to tvt:pause-bg-webgl.
   */
  public setExternalPause(paused: boolean): void {
    if (this.disposed || this.externalPaused === paused) {
      return;
    }
    this.externalPaused = paused;
    this.syncPlaybackGate();
  }

  /**
   * Modulates CDU pump flow, 60Hz power-bus hum, and thermal drone whirr from live telemetry.
   * Zero AudioNode creation; mutates scheduled AudioParams only.
   */
  public updateTelemetry(telemetry: SuperPodFoleyTelemetry): void {
    if (this.disposed || !this.ctx || !this.userEnabled || this.isEffectivelySilenced()) {
      this.lastPhase = telemetry.phase;
      return;
    }

    const now = this.ctx.currentTime;
    const load = clamp01(telemetry.rackLoad);
    const thermalNorm = clamp01((telemetry.avgTempC - 40) / 50);
    const droneAct = clamp01(telemetry.droneIntensity);
    const playScale = telemetry.isPlaying ? 1.0 : 0.35;

    // 1. CDU Liquid-Cooling Pump Flow (low-pass filtered pink noise)
    if (this.coolantFilter && this.coolantGain) {
      const targetCutoff = 220 + load * 150 + thermalNorm * 140;
      const targetGain = (0.18 + load * 0.14 + thermalNorm * 0.1) * playScale;
      this.setSmoothParam(this.coolantFilter.frequency, targetCutoff, now, 0.14);
      this.setSmoothParam(this.coolantGain.gain, targetGain, now, 0.14);
    }

    // 2. 60Hz Power-Bus Hum modulated by GPU rack load
    if (this.humOsc60 && this.humOsc120 && this.humGain) {
      const targetFreq = 60 + load * 1.4 + thermalNorm * 0.8;
      const targetHumGain = (0.045 + load * 0.045) * playScale;
      this.setSmoothParam(this.humOsc60.frequency, targetFreq, now, 0.16);
      this.setSmoothParam(this.humOsc120.frequency, targetFreq * 2, now, 0.16);
      this.setSmoothParam(this.humGain.gain, targetHumGain, now, 0.16);
    }

    // 3. Miniature Thermal-Inspection Drone Whirr
    if (this.droneOscA && this.droneOscB && this.droneFilter && this.droneGain) {
      const phaseBoost =
        telemetry.phase === "hot_spare_swap"
          ? 1.0
          : telemetry.phase === "ring_allreduce"
            ? 0.62
            : 0.28;
      const droneLevel = Math.max(droneAct, phaseBoost * 0.55);
      const rotorBase = 178 + droneLevel * 58;
      this.setSmoothParam(this.droneOscA.frequency, rotorBase, now, 0.12);
      this.setSmoothParam(this.droneOscB.frequency, rotorBase * 2.015, now, 0.12);
      this.setSmoothParam(this.droneFilter.frequency, 460 + droneLevel * 380, now, 0.12);
      this.setSmoothParam(
        this.droneGain.gain,
        (0.008 + droneLevel * 0.032) * playScale,
        now,
        0.12
      );
    }

    // Trigger phase transition chime automatically on live phase change
    if (this.lastPhase !== null && this.lastPhase !== telemetry.phase) {
      this.triggerPhaseCue(telemetry.phase);
    }
    this.lastPhase = telemetry.phase;
  }

  /**
   * Synthesizes a crisp, non-fatiguing acoustic cue for each Living World choreography phase.
   */
  public triggerPhaseCue(phase: SuperPodActivityPhase): void {
    if (this.disposed || !this.ctx || !this.masterGain || !this.userEnabled || this.isEffectivelySilenced()) {
      return;
    }
    const now = this.ctx.currentTime;

    if (phase === "ring_allreduce") {
      // Crisp NVLink AllReduce sync arpeggio (C5 -> G5 -> C6)
      this.scheduleTone(523.25, now, 0.14, 0.11, "sine");
      this.scheduleTone(783.99, now + 0.065, 0.16, 0.1, "triangle");
      this.scheduleTone(1046.5, now + 0.13, 0.22, 0.085, "sine");
      return;
    }

    if (phase === "hot_spare_swap") {
      // Hot-Spare failover cadence: crisp telemetry alert -> emerald reroute confirmation
      this.scheduleTone(622.25, now, 0.11, 0.11, "triangle");
      this.scheduleTone(466.16, now + 0.09, 0.11, 0.1, "triangle");
      this.scheduleTone(698.46, now + 0.19, 0.24, 0.11, "sine");
      return;
    }

    if (phase === "goodput_lock") {
      // Emerald 99.4% Goodput Lock harmonic triad
      this.scheduleTone(523.25, now, 0.26, 0.09, "sine");
      this.scheduleTone(659.25, now + 0.05, 0.28, 0.085, "sine");
      this.scheduleTone(783.99, now + 0.1, 0.34, 0.09, "sine");
      this.scheduleTone(1174.66, now + 0.16, 0.36, 0.065, "sine");
      return;
    }

    // tensor_train nominal copper sync pulse
    this.scheduleTone(440.0, now, 0.15, 0.085, "sine");
    this.scheduleTone(659.25, now + 0.075, 0.2, 0.08, "sine");
  }

  /**
   * Subtle two-note telemetry chime when launching the 4-stop Guided Camera Tour.
   */
  public triggerTourCue(): void {
    if (this.disposed || !this.ctx || !this.masterGain || !this.userEnabled || this.isEffectivelySilenced()) {
      return;
    }
    const now = this.ctx.currentTime;
    this.scheduleTone(587.33, now, 0.13, 0.085, "sine");
    this.scheduleTone(880.0, now + 0.075, 0.2, 0.08, "sine");
  }

  public dispose(): void {
    if (this.disposed) {
      return;
    }
    this.disposed = true;
    this.userEnabled = false;
    this.detachLifecycleGuards();

    try {
      this.coolantSource?.stop();
    } catch {
      // Already stopped
    }
    try {
      this.humOsc60?.stop();
      this.humOsc120?.stop();
      this.droneOscA?.stop();
      this.droneOscB?.stop();
    } catch {
      // Already stopped
    }

    this.coolantSource?.disconnect();
    this.coolantFilter?.disconnect();
    this.coolantGain?.disconnect();
    this.humOsc60?.disconnect();
    this.humOsc120?.disconnect();
    this.humGain?.disconnect();
    this.droneOscA?.disconnect();
    this.droneOscB?.disconnect();
    this.droneFilter?.disconnect();
    this.droneGain?.disconnect();
    this.masterGain?.disconnect();

    this.coolantSource = null;
    this.coolantFilter = null;
    this.coolantGain = null;
    this.humOsc60 = null;
    this.humOsc120 = null;
    this.humGain = null;
    this.droneOscA = null;
    this.droneOscB = null;
    this.droneFilter = null;
    this.droneGain = null;
    this.masterGain = null;

    if (this.ctx) {
      const ctxToClose = this.ctx;
      this.ctx = null;
      try {
        void ctxToClose.close();
      } catch {
        // Ignore close errors in mock/closing environments
      }
    }
  }

  private isEffectivelySilenced(): boolean {
    return (
      this.disposed ||
      !this.userEnabled ||
      this.modalPaused ||
      this.externalPaused ||
      this.documentHidden
    );
  }

  private ensureAudioGraph(): boolean {
    if (this.ctx) {
      return true;
    }
    const ctx = this.contextFactory();
    if (!ctx) {
      return false;
    }

    try {
      const master = ctx.createGain();
      master.gain.setValueAtTime(0.0001, ctx.currentTime);
      master.connect(ctx.destination);

      // 1. CDU Liquid-Cooling Pump Flow (low-pass filtered pink noise loop)
      const noiseBuf = buildCoolantFlowNoiseBuffer(ctx, 2.0);
      const coolantSrc = ctx.createBufferSource();
      coolantSrc.buffer = noiseBuf;
      coolantSrc.loop = true;

      const coolantLp = ctx.createBiquadFilter();
      coolantLp.type = "lowpass";
      coolantLp.frequency.setValueAtTime(290, ctx.currentTime);
      coolantLp.Q.setValueAtTime(1.15, ctx.currentTime);

      const coolantGain = ctx.createGain();
      coolantGain.gain.setValueAtTime(0.22, ctx.currentTime);

      coolantSrc.connect(coolantLp);
      coolantLp.connect(coolantGain);
      coolantGain.connect(master);
      coolantSrc.start();

      // 2. 60Hz Power-Bus Hum (60Hz sine + subtle 120Hz triangle harmonic)
      const humLp = ctx.createBiquadFilter();
      humLp.type = "lowpass";
      humLp.frequency.setValueAtTime(195, ctx.currentTime);

      const humGain = ctx.createGain();
      humGain.gain.setValueAtTime(0.06, ctx.currentTime);

      const osc60 = ctx.createOscillator();
      osc60.type = "sine";
      osc60.frequency.setValueAtTime(60, ctx.currentTime);

      const osc120 = ctx.createOscillator();
      osc120.type = "triangle";
      osc120.frequency.setValueAtTime(120, ctx.currentTime);

      const osc120Trim = ctx.createGain();
      osc120Trim.gain.setValueAtTime(0.22, ctx.currentTime);

      osc60.connect(humLp);
      osc120.connect(osc120Trim);
      osc120Trim.connect(humLp);
      humLp.connect(humGain);
      humGain.connect(master);

      osc60.start();
      osc120.start();

      // 3. Miniature Thermal-Inspection Drone Whirr
      const droneBp = ctx.createBiquadFilter();
      droneBp.type = "bandpass";
      droneBp.frequency.setValueAtTime(560, ctx.currentTime);
      droneBp.Q.setValueAtTime(2.6, ctx.currentTime);

      const droneGain = ctx.createGain();
      droneGain.gain.setValueAtTime(0.015, ctx.currentTime);

      const droneA = ctx.createOscillator();
      droneA.type = "sawtooth";
      droneA.frequency.setValueAtTime(196, ctx.currentTime);

      const droneB = ctx.createOscillator();
      droneB.type = "triangle";
      droneB.frequency.setValueAtTime(395, ctx.currentTime);

      droneA.connect(droneBp);
      droneB.connect(droneBp);
      droneBp.connect(droneGain);
      droneGain.connect(master);

      droneA.start();
      droneB.start();

      this.ctx = ctx;
      this.masterGain = master;
      this.coolantSource = coolantSrc;
      this.coolantFilter = coolantLp;
      this.coolantGain = coolantGain;
      this.humOsc60 = osc60;
      this.humOsc120 = osc120;
      this.humGain = humGain;
      this.droneOscA = droneA;
      this.droneOscB = droneB;
      this.droneFilter = droneBp;
      this.droneGain = droneGain;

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

  private setSmoothParam(param: AudioParam, value: number, now: number, timeConstant: number): void {
    if (typeof param.setTargetAtTime === "function") {
      param.setTargetAtTime(value, now, timeConstant);
    } else {
      param.setValueAtTime(value, now);
    }
  }

  private scheduleTone(
    freqHz: number,
    startTime: number,
    durationSec: number,
    peakGain: number,
    type: OscillatorType
  ): void {
    if (!this.ctx || !this.masterGain) return;
    try {
      const osc = this.ctx.createOscillator();
      const env = this.ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freqHz, startTime);

      env.gain.setValueAtTime(0.0001, startTime);
      env.gain.linearRampToValueAtTime(peakGain, startTime + 0.014);
      env.gain.exponentialRampToValueAtTime(0.0001, startTime + durationSec);

      osc.connect(env);
      env.connect(this.masterGain);

      osc.start(startTime);
      osc.stop(startTime + durationSec + 0.02);
      osc.onended = () => {
        osc.disconnect();
        env.disconnect();
      };
    } catch {
      // Safe fallback for minimal mock AudioContext implementations
    }
  }

  private triggerEnableConfirmChime(): void {
    if (!this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;
    this.scheduleTone(523.25, now + 0.02, 0.12, 0.08, "sine");
    this.scheduleTone(783.99, now + 0.09, 0.18, 0.075, "sine");
  }

  private syncPlaybackGate(): void {
    if (!this.ctx) {
      return;
    }
    this.applySilenceState(this.isEffectivelySilenced());
  }

  private applySilenceState(silence: boolean): void {
    if (!this.ctx || !this.masterGain) {
      return;
    }
    const now = this.ctx.currentTime;
    if (silence) {
      if (typeof this.masterGain.gain.cancelScheduledValues === "function") {
        this.masterGain.gain.cancelScheduledValues(now);
      }
      this.setSmoothParam(this.masterGain.gain, 0.0001, now, 0.02);
      if (this.ctx.state !== "suspended" && typeof this.ctx.suspend === "function") {
        try {
          void this.ctx.suspend();
        } catch {
          // Ignore suspend failures
        }
      }
    } else {
      if (this.ctx.state === "suspended" && typeof this.ctx.resume === "function") {
        try {
          void this.ctx.resume();
        } catch {
          // Ignore resume failures
        }
      }
      if (typeof this.masterGain.gain.cancelScheduledValues === "function") {
        this.masterGain.gain.cancelScheduledValues(now);
      }
      this.setSmoothParam(this.masterGain.gain, this.masterGainCap, now, 0.06);
    }
  }

  private readonly handleModalPause = (ev: Event): void => {
    const detail = (ev as CustomEvent<{ paused?: boolean }>).detail;
    const paused = Boolean(detail?.paused);
    if (paused === this.modalPaused) {
      return;
    }
    this.modalPaused = paused;
    this.syncPlaybackGate();
  };

  private readonly handleVisibilityChange = (): void => {
    if (typeof document === "undefined") {
      return;
    }
    this.documentHidden = Boolean(document.hidden);
    this.syncPlaybackGate();
  };

  private attachLifecycleGuards(): void {
    if (this.listenersAttached) {
      return;
    }
    this.listenersAttached = true;
    if (typeof window !== "undefined") {
      window.addEventListener("tvt:pause-bg-webgl", this.handleModalPause);
    }
    if (typeof document !== "undefined") {
      document.addEventListener("visibilitychange", this.handleVisibilityChange);
    }
  }

  private detachLifecycleGuards(): void {
    if (!this.listenersAttached) {
      return;
    }
    this.listenersAttached = false;
    if (typeof window !== "undefined") {
      window.removeEventListener("tvt:pause-bg-webgl", this.handleModalPause);
    }
    if (typeof document !== "undefined") {
      document.removeEventListener("visibilitychange", this.handleVisibilityChange);
    }
  }
}
