import type { ClusterActivityPhaseId } from "./clusterActivityDirector";

export type AudioSilenceReason = "bg-webgl" | "tab-hidden" | "docs-open";
export type MagneticLockKind = "grab" | "seat";

export interface AudioParamLike {
  value: number;
  setValueAtTime(value: number, startTime: number): void;
  linearRampToValueAtTime(value: number, endTime: number): void;
  exponentialRampToValueAtTime(value: number, endTime: number): void;
  setTargetAtTime(target: number, startTime: number, timeConstant: number): void;
  cancelScheduledValues?(cancelTime: number): void;
}

export interface AudioNodeLike {
  connect(destination: AudioNodeLike): AudioNodeLike | void;
  disconnect(): void;
}

export interface GainNodeLike extends AudioNodeLike {
  readonly gain: AudioParamLike;
}

export interface BiquadFilterNodeLike extends AudioNodeLike {
  type: BiquadFilterType;
  readonly frequency: AudioParamLike;
  readonly Q: AudioParamLike;
}

export interface OscillatorNodeLike extends AudioNodeLike {
  type: OscillatorType;
  readonly frequency: AudioParamLike;
  start(when?: number): void;
  stop(when?: number): void;
}

export interface AudioBufferLike {
  getChannelData(channel: number): Float32Array;
}

export interface AudioBufferSourceNodeLike extends AudioNodeLike {
  buffer: AudioBufferLike | null;
  loop: boolean;
  start(when?: number): void;
  stop(when?: number): void;
}

export interface AudioContextLike {
  readonly currentTime: number;
  readonly sampleRate: number;
  readonly state: AudioContextState | string;
  readonly destination: AudioNodeLike;
  createGain(): GainNodeLike;
  createBiquadFilter(): BiquadFilterNodeLike;
  createOscillator(): OscillatorNodeLike;
  createBuffer(numChannels: number, length: number, sampleRate: number): AudioBufferLike;
  createBufferSource(): AudioBufferSourceNodeLike;
  resume(): Promise<void> | void;
  suspend(): Promise<void> | void;
  close(): Promise<void> | void;
}

export type AudioContextFactory = () => AudioContextLike | null;

export interface ClusterAudioFoleyOptions {
  readonly createContext?: AudioContextFactory;
  readonly masterVolume?: number;
}

export interface ClusterAudioFoleySnapshot {
  readonly enabled: boolean;
  readonly contextCreated: boolean;
  readonly silenced: boolean;
  readonly activeSilenceReasons: readonly AudioSilenceReason[];
  readonly disposed: boolean;
  readonly supported: boolean;
}

function defaultAudioContextFactory(): AudioContextLike | null {
  if (typeof window === "undefined") {
    return null;
  }
  const win = window as unknown as {
    AudioContext?: new () => AudioContextLike;
    webkitAudioContext?: new () => AudioContextLike;
  };
  const Ctor = win.AudioContext ?? win.webkitAudioContext;
  if (typeof Ctor !== "function") {
    return null;
  }
  try {
    return new Ctor();
  } catch {
    return null;
  }
}

function clamp(value: number, min: number, max: number): number {
  if (!Number.isFinite(value)) return min;
  return value < min ? min : value > max ? max : value;
}

/**
 * Opt-In Procedural Web Audio K8s Datacenter Foley Synthesizer (Wave 19E).
 * - Strictly muted by default (0 AudioContext allocations until user opts in).
 * - Zero external audio assets or CDN URLs (100% CSP-safe procedural synthesis).
 * - Synthesizes:
 *   1. Low-pass liquid-cooled datacenter HVAC / CRAC airflow bed + soft PDU hum.
 *   2. Overhead gantry pod-crane velocity-modulated servo whirr.
 *   3. Magnetic spreader pod grab/seat lock clicks.
 *   4. Crisp Kubernetes phase cues (Intake Scan, Bin-Pack Scale, Node Evict, Quorum Healthy).
 * - Auto-silences immediately on `tvt:pause-bg-webgl`, `document.hidden`, Docs drawer open,
 *   and cleanly tears down on `dispose()`.
 */
export class ClusterAudioFoleyEngine {
  private readonly createContext: AudioContextFactory;
  private readonly masterVolume: number;

  private ctx: AudioContextLike | null = null;
  private masterGain: GainNodeLike | null = null;
  private hvacGain: GainNodeLike | null = null;
  private hvacSource: AudioBufferSourceNodeLike | null = null;
  private pduOscA: OscillatorNodeLike | null = null;
  private pduOscB: OscillatorNodeLike | null = null;
  private servoOscMain: OscillatorNodeLike | null = null;
  private servoOscSub: OscillatorNodeLike | null = null;
  private servoFilter: BiquadFilterNodeLike | null = null;
  private servoGain: GainNodeLike | null = null;
  private noiseClickBuffer: AudioBufferLike | null = null;

  private enabled = false;
  private disposed = false;
  private supported = true;
  private readonly silenceReasons = new Set<AudioSilenceReason>();
  private lastLockClickAt = -1;

  public constructor(options: ClusterAudioFoleyOptions = {}) {
    this.createContext = options.createContext ?? defaultAudioContextFactory;
    this.masterVolume = clamp(options.masterVolume ?? 0.52, 0.05, 1.0);
  }

  public getSnapshot(): ClusterAudioFoleySnapshot {
    return {
      enabled: this.enabled,
      contextCreated: this.ctx !== null,
      silenced: !this.enabled || this.silenceReasons.size > 0 || this.disposed,
      activeSilenceReasons: Array.from(this.silenceReasons),
      disposed: this.disposed,
      supported: this.supported,
    };
  }

  public isEnabled(): boolean {
    return this.enabled && !this.disposed;
  }

  public setEnabled(nextEnabled: boolean): boolean {
    if (this.disposed) {
      this.enabled = false;
      return false;
    }

    if (!nextEnabled) {
      this.enabled = false;
      this.applyOutputGate();
      return false;
    }

    if (!this.ensureAudioGraph()) {
      this.enabled = false;
      return false;
    }

    this.enabled = true;
    this.applyOutputGate();
    return true;
  }

  public toggle(): boolean {
    return this.setEnabled(!this.enabled);
  }

  public setSilenceReason(reason: AudioSilenceReason, active: boolean): void {
    if (active) {
      this.silenceReasons.add(reason);
    } else {
      this.silenceReasons.delete(reason);
    }
    this.applyOutputGate();
  }

  private isAudible(): boolean {
    return (
      !this.disposed &&
      this.enabled &&
      this.silenceReasons.size === 0 &&
      this.ctx !== null &&
      this.masterGain !== null
    );
  }

  private ensureAudioGraph(): boolean {
    if (this.ctx) return true;
    if (this.disposed) return false;

    let created: AudioContextLike | null = null;
    try {
      created = this.createContext();
    } catch {
      created = null;
    }

    if (!created) {
      this.supported = false;
      return false;
    }

    try {
      this.ctx = created;
      const now = created.currentTime;

      const masterGain = created.createGain();
      masterGain.gain.setValueAtTime(0.0001, now);
      masterGain.connect(created.destination);
      this.masterGain = masterGain;

      // 1. Datacenter HVAC / CRAC Airflow Bed (deterministic seeded brownian-weighted noise)
      const sr = Math.max(8000, Math.floor(created.sampleRate || 44100));
      const bedLen = Math.min(sr * 2, 96000);
      const bedBuffer = created.createBuffer(1, bedLen, sr);
      const bedData = bedBuffer.getChannelData(0);
      let seed = 0x5f3759df;
      let brown = 0;
      for (let i = 0; i < bedLen; i++) {
        seed = (seed * 1664525 + 1013904223) >>> 0;
        const white = (seed / 0xffffffff) * 2 - 1;
        brown = (brown + 0.045 * white) / 1.045;
        // Seamless loop fade at edges (last 256 samples)
        const edgeFade =
          i < 256
            ? i / 256
            : i > bedLen - 256
              ? (bedLen - i) / 256
              : 1;
        bedData[i] = clamp(brown * 2.6, -1, 1) * edgeFade;
      }

      const hvacSource = created.createBufferSource();
      hvacSource.buffer = bedBuffer;
      hvacSource.loop = true;

      const hvacLowpass = created.createBiquadFilter();
      hvacLowpass.type = "lowpass";
      hvacLowpass.frequency.setValueAtTime(245, now);
      hvacLowpass.Q.setValueAtTime(0.85, now);

      const hvacResonator = created.createBiquadFilter();
      hvacResonator.type = "bandpass";
      hvacResonator.frequency.setValueAtTime(118, now);
      hvacResonator.Q.setValueAtTime(0.7, now);

      const hvacGain = created.createGain();
      hvacGain.gain.setValueAtTime(0.085, now);

      hvacSource.connect(hvacLowpass);
      hvacLowpass.connect(hvacResonator);
      hvacResonator.connect(hvacGain);
      hvacGain.connect(masterGain);
      hvacSource.start(now);

      this.hvacSource = hvacSource;
      this.hvacGain = hvacGain;

      // Subtle 58 Hz / 116 Hz cabinet PDU power hum
      const pduGain = created.createGain();
      pduGain.gain.setValueAtTime(0.012, now);
      pduGain.connect(masterGain);

      const pduOscA = created.createOscillator();
      pduOscA.type = "sine";
      pduOscA.frequency.setValueAtTime(58, now);
      pduOscA.connect(pduGain);
      pduOscA.start(now);

      const pduOscB = created.createOscillator();
      pduOscB.type = "sine";
      pduOscB.frequency.setValueAtTime(116, now);
      const pduSubGain = created.createGain();
      pduSubGain.gain.setValueAtTime(0.45, now);
      pduOscB.connect(pduSubGain);
      pduSubGain.connect(pduGain);
      pduOscB.start(now);

      this.pduOscA = pduOscA;
      this.pduOscB = pduOscB;

      // 2. Overhead Gantry Pod-Crane Servo Whirr (velocity-modulated, silent at rest)
      const servoFilter = created.createBiquadFilter();
      servoFilter.type = "bandpass";
      servoFilter.frequency.setValueAtTime(540, now);
      servoFilter.Q.setValueAtTime(3.1, now);

      const servoGain = created.createGain();
      servoGain.gain.setValueAtTime(0.0001, now);

      const servoOscMain = created.createOscillator();
      servoOscMain.type = "triangle";
      servoOscMain.frequency.setValueAtTime(210, now);
      servoOscMain.connect(servoFilter);

      const servoOscSub = created.createOscillator();
      servoOscSub.type = "sine";
      servoOscSub.frequency.setValueAtTime(105, now);
      servoOscSub.connect(servoFilter);

      servoFilter.connect(servoGain);
      servoGain.connect(masterGain);

      servoOscMain.start(now);
      servoOscSub.start(now);

      this.servoOscMain = servoOscMain;
      this.servoOscSub = servoOscSub;
      this.servoFilter = servoFilter;
      this.servoGain = servoGain;

      // Pre-build 28ms deterministic metallic click noise buffer for magnetic latch transients
      const clickLen = Math.max(128, Math.floor(sr * 0.028));
      const clickBuffer = created.createBuffer(1, clickLen, sr);
      const clickData = clickBuffer.getChannelData(0);
      let clickSeed = 0x243f6a88;
      for (let i = 0; i < clickLen; i++) {
        clickSeed = (clickSeed * 1664525 + 1013904223) >>> 0;
        const env = Math.exp((-i / clickLen) * 6.5);
        clickData[i] = ((clickSeed / 0xffffffff) * 2 - 1) * env;
      }
      this.noiseClickBuffer = clickBuffer;

      this.supported = true;
      return true;
    } catch {
      this.supported = false;
      this.ctx = null;
      this.masterGain = null;
      return false;
    }
  }

  private applyOutputGate(): void {
    if (!this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;
    const shouldPlay = this.isAudible();
    try {
      this.masterGain.gain.setTargetAtTime(
        shouldPlay ? this.masterVolume : 0.0001,
        now,
        0.028
      );
      if (shouldPlay) {
        if (this.ctx.state === "suspended") {
          void Promise.resolve(this.ctx.resume()).catch(() => undefined);
        }
      } else if (this.ctx.state === "running") {
        void Promise.resolve(this.ctx.suspend()).catch(() => undefined);
      }
    } catch {
      // Defensive guard against suspended/closed browser contexts
    }
  }

  /**
   * Modulates overhead gantry pod-crane servo whirr & HVAC air bed in real time.
   * Allocation-free so it can run safely inside the 60 FPS WebGL loop.
   */
  public updateCraneMotion(
    planarSpeed: number,
    hoistSpeed: number,
    isPlaying: boolean
  ): void {
    if (!this.isAudible() || !this.ctx || !this.servoGain || !this.servoOscMain || !this.servoOscSub || !this.servoFilter) {
      return;
    }
    const now = this.ctx.currentTime;
    const totalEnergy = isPlaying
      ? clamp(Math.abs(planarSpeed) * 0.42 + Math.abs(hoistSpeed) * 0.58, 0, 1)
      : 0;

    try {
      const targetServoGain = totalEnergy > 0.03 ? 0.006 + totalEnergy * 0.038 : 0.0001;
      const baseHz = 185 + totalEnergy * 215;
      const filterHz = 480 + totalEnergy * 640;

      this.servoGain.gain.setTargetAtTime(targetServoGain, now, 0.055);
      this.servoOscMain.frequency.setTargetAtTime(baseHz, now, 0.055);
      this.servoOscSub.frequency.setTargetAtTime(baseHz * 0.5, now, 0.055);
      this.servoFilter.frequency.setTargetAtTime(filterHz, now, 0.055);

      if (this.hvacGain) {
        this.hvacGain.gain.setTargetAtTime(isPlaying ? 0.085 : 0.035, now, 0.09);
      }
    } catch {
      // No-op if audio graph is mid-teardown
    }
  }

  /**
   * Plays a crisp precision magnetic lock click when the gantry spreader grabs or seats a GPU pod.
   */
  public playMagneticLockClick(kind: MagneticLockKind): void {
    if (!this.isAudible() || !this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;
    if (now - this.lastLockClickAt < 0.14) return;
    this.lastLockClickAt = now;

    try {
      // High-pass metallic latch transient
      if (this.noiseClickBuffer) {
        const src = this.ctx.createBufferSource();
        src.buffer = this.noiseClickBuffer;
        const hp = this.ctx.createBiquadFilter();
        hp.type = "highpass";
        hp.frequency.setValueAtTime(kind === "seat" ? 1650 : 2100, now);
        const g = this.ctx.createGain();
        g.gain.setValueAtTime(0.11, now);
        g.gain.exponentialRampToValueAtTime(0.0008, now + 0.028);
        src.connect(hp);
        hp.connect(g);
        g.connect(this.masterGain);
        src.start(now);
        src.stop(now + 0.03);
      }

      // Solenoid resonance thump + lock confirmation tone
      const osc = this.ctx.createOscillator();
      osc.type = "triangle";
      const startHz = kind === "grab" ? 1040 : 620;
      const endHz = kind === "grab" ? 510 : 940;
      osc.frequency.setValueAtTime(startHz, now);
      osc.frequency.exponentialRampToValueAtTime(endHz, now + 0.068);

      const env = this.ctx.createGain();
      env.gain.setValueAtTime(0.001, now);
      env.gain.linearRampToValueAtTime(0.095, now + 0.007);
      env.gain.exponentialRampToValueAtTime(0.0008, now + 0.082);

      osc.connect(env);
      env.connect(this.masterGain);
      osc.start(now);
      osc.stop(now + 0.09);
    } catch {
      // Defensive fallback
    }
  }

  /**
   * Plays domain-authentic Kubernetes orchestration chimes on Choreography phase changes:
   * - intake: Pod Intake Scanner dual-chime
   * - binpack: HPA Scale / Crane Dispatch ascending precision triad
   * - evict: Node Evict / PDB Advisory clean double-pulse
   * - optimal: Quorum Healthy / 99.2% Optimal Pack emerald major-ninth shimmer
   */
  public playPhaseCue(phase: ClusterActivityPhaseId): void {
    if (!this.isAudible() || !this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;

    switch (phase) {
      case "intake":
        this.scheduleTone(523.25, now, 0.14, 0.065, "sine");
        this.scheduleTone(659.25, now + 0.08, 0.18, 0.06, "sine");
        break;

      case "binpack":
        this.scheduleTone(440.0, now, 0.11, 0.065, "triangle");
        this.scheduleTone(587.33, now + 0.07, 0.13, 0.065, "triangle");
        this.scheduleTone(880.0, now + 0.14, 0.22, 0.055, "sine");
        break;

      case "evict":
        this.scheduleTone(830.61, now, 0.11, 0.075, "triangle");
        this.scheduleTone(622.25, now + 0.12, 0.16, 0.07, "triangle");
        break;

      case "optimal":
        this.scheduleTone(523.25, now, 0.36, 0.055, "sine");
        this.scheduleTone(659.25, now + 0.04, 0.4, 0.05, "sine");
        this.scheduleTone(783.99, now + 0.08, 0.44, 0.048, "sine");
        this.scheduleTone(1174.66, now + 0.12, 0.48, 0.036, "sine");
        break;
    }
  }

  /**
   * Soft optical detent chime when gliding to a Guided Camera Tour stop.
   */
  public playTourStopCue(stopIndex: number): void {
    if (!this.isAudible() || !this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;
    const notes = [493.88, 587.33, 659.25, 783.99] as const;
    const freq = notes[((stopIndex % notes.length) + notes.length) % notes.length];
    this.scheduleTone(freq, now, 0.16, 0.048, "sine");
  }

  private scheduleTone(
    freqHz: number,
    startTime: number,
    durationSec: number,
    peakGain: number,
    wave: OscillatorType
  ): void {
    if (!this.ctx || !this.masterGain) return;
    try {
      const osc = this.ctx.createOscillator();
      osc.type = wave;
      osc.frequency.setValueAtTime(freqHz, startTime);

      const env = this.ctx.createGain();
      env.gain.setValueAtTime(0.0008, startTime);
      env.gain.linearRampToValueAtTime(peakGain, startTime + 0.012);
      env.gain.exponentialRampToValueAtTime(0.0008, startTime + Math.max(0.04, durationSec));

      osc.connect(env);
      env.connect(this.masterGain);
      osc.start(startTime);
      osc.stop(startTime + Math.max(0.05, durationSec + 0.015));
    } catch {
      // Safe fallback
    }
  }

  public dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.enabled = false;
    this.silenceReasons.clear();

    const stopSafe = (node: { stop: (when?: number) => void; disconnect: () => void } | null) => {
      if (!node) return;
      try {
        node.stop();
      } catch {
        // Already stopped
      }
      try {
        node.disconnect();
      } catch {
        // Already disconnected
      }
    };

    stopSafe(this.hvacSource);
    stopSafe(this.pduOscA);
    stopSafe(this.pduOscB);
    stopSafe(this.servoOscMain);
    stopSafe(this.servoOscSub);

    try {
      this.servoFilter?.disconnect();
      this.servoGain?.disconnect();
      this.hvacGain?.disconnect();
      this.masterGain?.disconnect();
    } catch {
      // Ignore already disconnected nodes
    }

    if (this.ctx) {
      try {
        void Promise.resolve(this.ctx.close()).catch(() => undefined);
      } catch {
        // Ignore browser close rejection
      }
    }

    this.ctx = null;
    this.masterGain = null;
    this.hvacGain = null;
    this.hvacSource = null;
    this.pduOscA = null;
    this.pduOscB = null;
    this.servoOscMain = null;
    this.servoOscSub = null;
    this.servoFilter = null;
    this.servoGain = null;
    this.noiseClickBuffer = null;
  }
}
