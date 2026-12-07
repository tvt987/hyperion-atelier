import type {
  ClearingActivityPhase,
  ClearingChoreographySnapshot,
} from './clearingActivityDirector';
import type { StageLightingMode } from '../engine/types';

export interface AudioParamLike {
  value: number;
  setValueAtTime(value: number, startTime: number): void;
  linearRampToValueAtTime(value: number, endTime: number): void;
  exponentialRampToValueAtTime(value: number, endTime: number): void;
  cancelScheduledValues?(cancelTime: number): void;
}

export interface AudioNodeLike {
  connect(destination: AudioNodeLike): AudioNodeLike | void;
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
  readonly state: AudioContextState | string;
  readonly currentTime: number;
  readonly sampleRate: number;
  readonly destination: AudioNodeLike;
  createGain(): GainNodeLike;
  createOscillator(): OscillatorNodeLike;
  createBiquadFilter(): BiquadFilterNodeLike;
  createBuffer(numberOfChannels: number, length: number, sampleRate: number): AudioBufferLike;
  createBufferSource(): AudioBufferSourceNodeLike;
  resume(): Promise<void> | void;
  suspend(): Promise<void> | void;
  close(): Promise<void> | void;
}

export type AudioContextFactory = () => AudioContextLike | null;

export interface SepaAudioFoleyOptions {
  readonly contextFactory?: AudioContextFactory;
  readonly attachLifecycleListeners?: boolean;
  readonly masterGainLevel?: number;
}

export interface SepaAudioState {
  readonly supported: boolean;
  readonly enabled: boolean;
  readonly active: boolean;
  readonly contextCreated: boolean;
  readonly modalPaused: boolean;
  readonly docsPaused: boolean;
  readonly documentHidden: boolean;
  readonly simulationPaused: boolean;
  readonly disposed: boolean;
  readonly currentPhase: ClearingActivityPhase;
}

// Institutional Euro-harmonic frequencies (Hz) for pacs.008 routing ticks & TIPS chimes
const PACS008_TICK_FREQS = [587.33, 659.25, 880.0, 987.77, 1174.66, 783.99] as const;
const NETTING_TICK_FREQS = [523.25, 659.25, 783.99, 1046.5] as const;
const FINALITY_BELL_PARTIALS: readonly { freq: number; gain: number; decaySec: number }[] = [
  { freq: 523.25, gain: 0.16, decaySec: 1.35 },
  { freq: 1046.5, gain: 0.09, decaySec: 1.05 },
  { freq: 1567.98, gain: 0.055, decaySec: 0.85 },
  { freq: 2637.02, gain: 0.028, decaySec: 0.55 },
];

function resolveDefaultAudioContextConstructor(): (new () => AudioContextLike) | null {
  if (typeof globalThis === 'undefined') return null;
  const g = globalThis as unknown as {
    AudioContext?: new () => AudioContextLike;
    webkitAudioContext?: new () => AudioContextLike;
  };
  return g.AudioContext ?? g.webkitAudioContext ?? null;
}

/**
 * Opt-In 100% Procedural Web Audio Frankfurt ECB Clearing Hall Foley Engine.
 * - Muted by default: creates ZERO AudioContext instances until setEnabled(true) is called.
 * - Zero external audio assets or CDN URLs (100% CSP-safe, $0).
 * - Auto-silences immediately on tvt:pause-bg-webgl, document.hidden, Docs drawer open,
 *   simulation pause, or dispose().
 */
export class SepaAudioFoley {
  private readonly customFactory?: AudioContextFactory;
  private readonly attachListeners: boolean;
  private readonly masterGainTarget: number;

  private ctx: AudioContextLike | null = null;
  private masterGain: GainNodeLike | null = null;
  private roomBedGain: GainNodeLike | null = null;
  private roomBedFilter: BiquadFilterNodeLike | null = null;
  private noiseSource: AudioBufferSourceNodeLike | null = null;
  private droneOscA: OscillatorNodeLike | null = null;
  private droneOscB: OscillatorNodeLike | null = null;
  private droneGain: GainNodeLike | null = null;

  private enabled = false;
  private modalPaused = false;
  private docsPaused = false;
  private documentHidden = false;
  private simulationPaused = false;
  private disposed = false;
  private listenersAttached = false;

  private currentPhase: ClearingActivityPhase = 'PACS008_INGEST';
  private tickAccumulatorSec = 0;
  private tickSequenceIdx = 0;
  private radarAccumulatorSec = 0;
  private pressAccumulatorSec = 0;

  public constructor(options: SepaAudioFoleyOptions = {}) {
    this.customFactory = options.contextFactory;
    this.attachListeners = options.attachLifecycleListeners ?? true;
    this.masterGainTarget = Math.max(0.04, Math.min(0.4, options.masterGainLevel ?? 0.22));
    if (typeof document !== 'undefined') {
      this.documentHidden = Boolean(document.hidden);
    }
    if (this.attachListeners) {
      this.bindLifecycleListeners();
    }
  }

  public isSupported(): boolean {
    if (this.customFactory) return true;
    return resolveDefaultAudioContextConstructor() !== null;
  }

  public isEnabled(): boolean {
    return this.enabled && !this.disposed;
  }

  public isActivelyAudible(): boolean {
    return (
      !this.disposed &&
      this.enabled &&
      this.ctx !== null &&
      !this.modalPaused &&
      !this.docsPaused &&
      !this.documentHidden &&
      !this.simulationPaused
    );
  }

  public getState(): SepaAudioState {
    return {
      supported: this.isSupported(),
      enabled: this.enabled,
      active: this.isActivelyAudible(),
      contextCreated: this.ctx !== null,
      modalPaused: this.modalPaused,
      docsPaused: this.docsPaused,
      documentHidden: this.documentHidden,
      simulationPaused: this.simulationPaused,
      disposed: this.disposed,
      currentPhase: this.currentPhase,
    };
  }

  public setEnabled(next: boolean): boolean {
    if (this.disposed) return false;
    const want = Boolean(next);
    if (!want) {
      this.enabled = false;
      this.applyPlaybackGate(true);
      return false;
    }

    if (!this.ensureAudioGraph()) {
      this.enabled = false;
      return false;
    }

    this.enabled = true;
    this.applyPlaybackGate(false);
    // Subtle institutional readiness confirmation chime on opt-in
    if (this.isActivelyAudible()) {
      this.playTickTone(880.0, 0.045, 0.08, 'sine');
      this.playTickTone(1174.66, 0.035, 0.11, 'sine', 0.055);
    }
    return true;
  }

  public toggle(): boolean {
    return this.setEnabled(!this.enabled);
  }

  public setDocsOpen(open: boolean): void {
    if (this.disposed) return;
    const next = Boolean(open);
    if (this.docsPaused === next) return;
    this.docsPaused = next;
    this.applyPlaybackGate(next);
  }

  public setSimulationPaused(paused: boolean): void {
    if (this.disposed) return;
    const next = Boolean(paused);
    if (this.simulationPaused === next) return;
    this.simulationPaused = next;
    this.applyPlaybackGate(next);
  }

  public onPhaseTransition(phase: ClearingActivityPhase): void {
    this.currentPhase = phase;
    if (!this.isActivelyAudible()) return;

    if (phase === 'TIPS_FINALITY') {
      this.playFinalityBell();
    } else if (phase === 'AML_SCREEN') {
      this.playAmlRadarSweep(1.0);
    } else if (phase === 'LIQUIDITY_NET') {
      // Mechanical netting press hydraulic compression + brass escapement lock chord
      this.playNettingPressLock(1.0);
    } else {
      // Crisp pneumatic rail-shuttle pacs.008 ingest harmonic relay pair
      this.playTickTone(659.25, 0.04, 0.07, 'sine');
      this.playTickTone(987.77, 0.035, 0.09, 'sine', 0.045);
    }
  }

  public triggerPaymentCue(settled: boolean): void {
    if (!this.isActivelyAudible()) return;
    if (settled) {
      this.playFinalityBell();
    } else {
      // Soft low compliance rejection tone (AM02 / TM01 / RR04)
      this.playTickTone(246.94, 0.06, 0.14, 'triangle');
      this.playTickTone(196.0, 0.065, 0.18, 'triangle', 0.09);
    }
  }

  public triggerTourStopCue(stopIndex: number): void {
    if (!this.isActivelyAudible()) return;
    const baseFreq = PACS008_TICK_FREQS[Math.abs(stopIndex) % PACS008_TICK_FREQS.length];
    this.playTickTone(baseFreq, 0.038, 0.14, 'sine');
  }

  /**
   * Frame-locked foley update called from the stage runtime loop (zero setInterval timers).
   */
  public update(
    rawDt: number,
    snap: Readonly<ClearingChoreographySnapshot>,
    lightingMode: StageLightingMode = 'DAYLIGHT',
  ): void {
    if (!this.isActivelyAudible() || !this.ctx) return;
    const dt = Number.isFinite(rawDt) && rawDt > 0 ? Math.min(rawDt, 0.05) : 0;
    if (dt <= 0) return;

    // Modulate quiet marble-vault acoustic room bed gently by lighting & breathing
    if (this.roomBedFilter && this.droneGain) {
      const targetCutoff = lightingMode === 'NIGHT_AUDIT' ? 210 : 285;
      this.roomBedFilter.frequency.setValueAtTime(targetCutoff, this.ctx.currentTime);
      const breath = 0.012 + 0.004 * Math.sin(snap.totalElapsedSec * 0.85);
      this.droneGain.gain.setValueAtTime(breath, this.ctx.currentTime);
    }

    // High-speed ISO-20022 clearing rail-shuttle pneumatic routing ticks
    const combinedSpeed = Math.max(0.6, (snap.railShuttleSpeed + snap.shuttleSpeed) * 0.5);
    const tickInterval = Math.max(0.24, 0.52 / combinedSpeed);
    this.tickAccumulatorSec += dt;
    if (this.tickAccumulatorSec >= tickInterval) {
      this.tickAccumulatorSec = 0;
      const palette = snap.nettingWeight > 0.5 ? NETTING_TICK_FREQS : PACS008_TICK_FREQS;
      const freq = palette[this.tickSequenceIdx % palette.length];
      this.tickSequenceIdx += 1;
      const wave: OscillatorType = snap.nettingWeight > 0.5 ? 'triangle' : 'sine';
      this.playTickTone(freq, 0.028, 0.065, wave);
    }

    // Mechanical Netting Press brass escapement lock cadence when hydraulic jaws compress
    if (snap.nettingPress.jawClosure > 0.65) {
      this.pressAccumulatorSec += dt;
      if (this.pressAccumulatorSec >= 1.55) {
        this.pressAccumulatorSec = 0;
        this.playNettingPressLock(snap.nettingPress.platenDrop);
      }
    } else {
      this.pressAccumulatorSec = 0.85;
    }

    // Optical AML Prism interlock laser scan sweep when compliance alert is active
    const prismAlert = Math.max(snap.amlAlertIntensity, snap.prism.interlockFlare);
    if (prismAlert > 0.35) {
      this.radarAccumulatorSec += dt;
      if (this.radarAccumulatorSec >= 1.35) {
        this.radarAccumulatorSec = 0;
        this.playAmlRadarSweep(prismAlert);
      }
    } else {
      this.radarAccumulatorSec = 0.9;
    }
  }

  public dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.enabled = false;
    this.unbindLifecycleListeners();

    try {
      this.noiseSource?.stop();
    } catch {
      // Already stopped
    }
    try {
      this.droneOscA?.stop();
    } catch {
      // Already stopped
    }
    try {
      this.droneOscB?.stop();
    } catch {
      // Already stopped
    }

    this.noiseSource?.disconnect();
    this.droneOscA?.disconnect();
    this.droneOscB?.disconnect();
    this.roomBedFilter?.disconnect();
    this.roomBedGain?.disconnect();
    this.droneGain?.disconnect();
    this.masterGain?.disconnect();

    this.noiseSource = null;
    this.droneOscA = null;
    this.droneOscB = null;
    this.roomBedFilter = null;
    this.roomBedGain = null;
    this.droneGain = null;
    this.masterGain = null;

    if (this.ctx) {
      try {
        void this.ctx.close();
      } catch {
        // Safe close fallback
      }
      this.ctx = null;
    }
  }

  private ensureAudioGraph(): boolean {
    if (this.ctx && this.masterGain) return true;

    let created: AudioContextLike | null = null;
    try {
      if (this.customFactory) {
        created = this.customFactory();
      } else {
        const Ctor = resolveDefaultAudioContextConstructor();
        created = Ctor ? new Ctor() : null;
      }
    } catch {
      created = null;
    }

    if (!created) return false;
    this.ctx = created;

    const now = created.currentTime;
    const master = created.createGain();
    master.gain.setValueAtTime(0.0001, now);
    master.connect(created.destination);
    this.masterGain = master;

    // 1. Quiet marble-vault acoustic room air bed (2s looping procedural pink-tinted noise)
    const sampleRate = Math.max(8000, Math.min(48000, created.sampleRate || 44100));
    const frameCount = Math.floor(sampleRate * 2);
    const noiseBuffer = created.createBuffer(1, frameCount, sampleRate);
    const channel = noiseBuffer.getChannelData(0);
    let lastOut = 0;
    // Deterministic Lehmer PRNG for crisp reproducible marble room-air noise
    let seed = 18427;
    for (let i = 0; i < frameCount; i++) {
      seed = (seed * 16807) % 2147483647;
      const white = (seed / 2147483647) * 2 - 1;
      lastOut = (lastOut + 0.035 * white) / 1.035;
      channel[i] = lastOut * 2.2;
    }

    const noiseSrc = created.createBufferSource();
    noiseSrc.buffer = noiseBuffer;
    noiseSrc.loop = true;

    const bedFilter = created.createBiquadFilter();
    bedFilter.type = 'bandpass';
    bedFilter.frequency.setValueAtTime(260, now);
    bedFilter.Q.setValueAtTime(0.9, now);

    const bedGain = created.createGain();
    bedGain.gain.setValueAtTime(0.024, now);

    noiseSrc.connect(bedFilter);
    bedFilter.connect(bedGain);
    bedGain.connect(master);
    noiseSrc.start(now);

    this.noiseSource = noiseSrc;
    this.roomBedFilter = bedFilter;
    this.roomBedGain = bedGain;

    // 2. Soft Frankfurt marble hall architectural harmonic drone (A2 110Hz + E3 164.81Hz)
    const droneGain = created.createGain();
    droneGain.gain.setValueAtTime(0.014, now);
    droneGain.connect(master);
    this.droneGain = droneGain;

    const oscA = created.createOscillator();
    oscA.type = 'sine';
    oscA.frequency.setValueAtTime(110.0, now);
    oscA.connect(droneGain);
    oscA.start(now);
    this.droneOscA = oscA;

    const oscB = created.createOscillator();
    oscB.type = 'sine';
    oscB.frequency.setValueAtTime(164.81, now);
    oscB.connect(droneGain);
    oscB.start(now);
    this.droneOscB = oscB;

    return true;
  }

  private applyPlaybackGate(immediateSilence: boolean): void {
    if (!this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;
    const shouldPlay = this.isActivelyAudible();
    try {
      this.masterGain.gain.cancelScheduledValues?.(now);
      if (shouldPlay) {
        void this.ctx.resume();
        this.masterGain.gain.setValueAtTime(Math.max(0.0001, this.masterGain.gain.value), now);
        this.masterGain.gain.linearRampToValueAtTime(this.masterGainTarget, now + 0.08);
      } else {
        this.masterGain.gain.setValueAtTime(Math.max(0.0001, this.masterGain.gain.value), now);
        this.masterGain.gain.linearRampToValueAtTime(0.0001, now + (immediateSilence ? 0.025 : 0.06));
        void this.ctx.suspend();
      }
    } catch {
      // Ignore state-race errors on mocked/closing AudioContexts
    }
  }

  private playTickTone(
    freqHz: number,
    peakGain: number,
    decaySec: number,
    type: OscillatorType,
    delaySec = 0,
  ): void {
    if (!this.ctx || !this.masterGain) return;
    const start = this.ctx.currentTime + delaySec;
    const osc = this.ctx.createOscillator();
    const env = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freqHz, start);

    env.gain.setValueAtTime(0.0001, start);
    env.gain.linearRampToValueAtTime(peakGain, start + 0.005);
    env.gain.exponentialRampToValueAtTime(0.0001, start + decaySec);

    osc.connect(env);
    env.connect(this.masterGain);
    osc.start(start);
    osc.stop(start + decaySec + 0.015);
  }

  private playNettingPressLock(intensity: number): void {
    if (!this.ctx || !this.masterGain) return;
    const clamped = Math.max(0.3, Math.min(1, intensity));
    // Warm brushed-brass hydraulic compression fifth + crisp mechanical escapement latch
    this.playTickTone(261.63, 0.048 * clamped, 0.20, 'triangle');
    this.playTickTone(392.0, 0.042 * clamped, 0.24, 'sine', 0.045);
    this.playTickTone(783.99, 0.028 * clamped, 0.12, 'sine', 0.095);
  }

  private playAmlRadarSweep(intensity: number): void {
    if (!this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;
    const clamped = Math.max(0.25, Math.min(1, intensity));
    const dur = 0.42;

    const osc = this.ctx.createOscillator();
    const filter = this.ctx.createBiquadFilter();
    const env = this.ctx.createGain();

    osc.type = 'triangle';
    osc.frequency.setValueAtTime(420, now);
    osc.frequency.exponentialRampToValueAtTime(940, now + dur * 0.55);
    osc.frequency.exponentialRampToValueAtTime(520, now + dur);

    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(680, now);
    filter.Q.setValueAtTime(4.2, now);

    env.gain.setValueAtTime(0.0001, now);
    env.gain.linearRampToValueAtTime(0.065 * clamped, now + 0.03);
    env.gain.exponentialRampToValueAtTime(0.0001, now + dur);

    osc.connect(filter);
    filter.connect(env);
    env.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + dur + 0.02);
  }

  private playFinalityBell(): void {
    if (!this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;
    for (const partial of FINALITY_BELL_PARTIALS) {
      const osc = this.ctx.createOscillator();
      const env = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(partial.freq, now);

      env.gain.setValueAtTime(0.0001, now);
      env.gain.linearRampToValueAtTime(partial.gain, now + 0.012);
      env.gain.exponentialRampToValueAtTime(0.0001, now + partial.decaySec);

      osc.connect(env);
      env.connect(this.masterGain);
      osc.start(now);
      osc.stop(now + partial.decaySec + 0.02);
    }
  }

  private readonly handleModalPause = (ev: Event): void => {
    const paused = Boolean((ev as CustomEvent<{ paused?: boolean }>).detail?.paused);
    if (this.modalPaused === paused) return;
    this.modalPaused = paused;
    this.applyPlaybackGate(paused);
  };

  private readonly handleVisibilityChange = (): void => {
    if (typeof document === 'undefined') return;
    const hidden = Boolean(document.hidden);
    if (this.documentHidden === hidden) return;
    this.documentHidden = hidden;
    this.applyPlaybackGate(hidden);
  };

  private bindLifecycleListeners(): void {
    if (this.listenersAttached) return;
    this.listenersAttached = true;
    if (typeof window !== 'undefined') {
      window.addEventListener('tvt:pause-bg-webgl', this.handleModalPause);
    }
    if (typeof document !== 'undefined') {
      document.addEventListener('visibilitychange', this.handleVisibilityChange);
    }
  }

  private unbindLifecycleListeners(): void {
    if (!this.listenersAttached) return;
    this.listenersAttached = false;
    if (typeof window !== 'undefined') {
      window.removeEventListener('tvt:pause-bg-webgl', this.handleModalPause);
    }
    if (typeof document !== 'undefined') {
      document.removeEventListener('visibilitychange', this.handleVisibilityChange);
    }
  }
}
