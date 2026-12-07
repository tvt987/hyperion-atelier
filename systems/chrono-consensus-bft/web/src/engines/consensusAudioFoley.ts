/**
 * Wave 19E — Opt-In Procedural Web Audio HotStuff BFT Observatory Foley
 *
 * - Muted by default: creates ZERO AudioContext until the user explicitly enables Sound.
 * - 100% procedural Web Audio synthesis ($0, zero external audio assets or CDN URLs, strict CSP safe).
 * - Domain-authentic BFT acoustics:
 *   1. Quiet obsidian observatory harmonic room bed (D2/A2 filtered chamber drone + soft air).
 *   2. Crisp rotating HotStuff Leader-Baton escapement pulse ticks.
 *   3. Harmonic 2f+1 Quorum Certificate lock chord (Dmaj9 crystalline finality bell).
 *   4. Distinct Byzantine Equivocation Slash resonance (tritone metallic warning anvil).
 * - Immediately auto-silences on tvt:pause-bg-webgl, document.hidden, Docs drawer open,
 *   simulation pause, or dispose(), with safe no-op fallback when AudioContext is unavailable.
 */

export type ConsensusFoleyCue =
  | 'LEADER_BATON_TICK'
  | 'QUORUM_VOTE_CHORD'
  | 'BYZANTINE_SLASH'
  | 'FINALITY_LOCK_CHORD'
  | 'TOUR_STOP_CHIME';

export interface ConsensusAudioFoleySnapshot {
  readonly enabled: boolean;
  readonly audible: boolean;
  readonly supported: boolean;
  readonly hasAudioContext: boolean;
  readonly externallyPaused: boolean;
  readonly documentHidden: boolean;
  readonly disposed: boolean;
}

export interface AudioParamLike {
  value: number;
  setValueAtTime(value: number, startTime: number): unknown;
  linearRampToValueAtTime(value: number, endTime: number): unknown;
  exponentialRampToValueAtTime(value: number, endTime: number): unknown;
  cancelScheduledValues?(cancelTime: number): unknown;
}

export interface AudioNodeLike {
  connect(destination: AudioNodeLike): unknown;
  disconnect?(): void;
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
  readonly currentTime: number;
  readonly sampleRate: number;
  readonly state: AudioContextState | string;
  readonly destination: AudioNodeLike;
  createGain(): GainNodeLike;
  createOscillator(): OscillatorNodeLike;
  createBiquadFilter(): BiquadFilterNodeLike;
  createBuffer(numberOfChannels: number, length: number, sampleRate: number): AudioBufferLike;
  createBufferSource(): AudioBufferSourceNodeLike;
  resume(): Promise<void>;
  suspend(): Promise<void>;
  close(): Promise<void>;
}

export type AudioContextFactory = () => AudioContextLike | null;

export interface ConsensusAudioFoleyOptions {
  readonly createContext?: AudioContextFactory;
  readonly attachGlobalListeners?: boolean;
}

export type ConsensusAudioListener = (snapshot: ConsensusAudioFoleySnapshot) => void;

const MASTER_ACTIVE_GAIN = 0.24;
const SILENT_FLOOR_GAIN = 0.0001;

function detectBrowserAudioContextCtor(): (new () => AudioContextLike) | null {
  if (typeof window === 'undefined') return null;
  const win = window as unknown as {
    AudioContext?: new () => AudioContextLike;
    webkitAudioContext?: new () => AudioContextLike;
  };
  return win.AudioContext ?? win.webkitAudioContext ?? null;
}

function defaultAudioContextFactory(): AudioContextLike | null {
  const Ctor = detectBrowserAudioContextCtor();
  if (!Ctor) return null;
  try {
    return new Ctor();
  } catch {
    return null;
  }
}

export class ConsensusAudioFoley {
  private readonly createContextFn: AudioContextFactory;
  private readonly attachGlobalListeners: boolean;
  private readonly listeners = new Set<ConsensusAudioListener>();

  private ctx: AudioContextLike | null = null;
  private masterGain: GainNodeLike | null = null;
  private bedGain: GainNodeLike | null = null;
  private bedOscA: OscillatorNodeLike | null = null;
  private bedOscB: OscillatorNodeLike | null = null;
  private bedAirSource: AudioBufferSourceNodeLike | null = null;

  private enabled = false;
  private externallyPaused = false;
  private modalPaused = false;
  private simPaused = false;
  private documentHidden = false;
  private disposed = false;
  private supported: boolean;
  private lastTickTimeSec = -1;

  public constructor(options: ConsensusAudioFoleyOptions = {}) {
    this.createContextFn = options.createContext ?? defaultAudioContextFactory;
    this.attachGlobalListeners = options.attachGlobalListeners ?? true;
    this.supported = Boolean(options.createContext || detectBrowserAudioContextCtor());

    if (typeof document !== 'undefined') {
      this.documentHidden = Boolean(document.hidden);
    }

    if (this.attachGlobalListeners && typeof window !== 'undefined') {
      window.addEventListener('tvt:pause-bg-webgl', this.handleModalPauseEvent);
    }
    if (this.attachGlobalListeners && typeof document !== 'undefined') {
      document.addEventListener('visibilitychange', this.handleVisibilityChangeEvent);
    }
  }

  public get isEnabled(): boolean {
    return this.enabled;
  }

  public get hasAudioContext(): boolean {
    return this.ctx !== null;
  }

  public get isAudible(): boolean {
    return (
      this.enabled &&
      !this.disposed &&
      !this.externallyPaused &&
      !this.modalPaused &&
      !this.simPaused &&
      !this.documentHidden &&
      this.ctx !== null
    );
  }

  public subscribe(listener: ConsensusAudioListener): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  public getSnapshot(): ConsensusAudioFoleySnapshot {
    return {
      enabled: this.enabled,
      audible: this.isAudible,
      supported: this.supported,
      hasAudioContext: this.ctx !== null,
      externallyPaused: this.externallyPaused || this.modalPaused || this.simPaused,
      documentHidden: this.documentHidden,
      disposed: this.disposed
    };
  }

  public toggle(): ConsensusAudioFoleySnapshot {
    return this.setEnabled(!this.enabled);
  }

  public setEnabled(nextEnabled: boolean): ConsensusAudioFoleySnapshot {
    if (this.disposed) return this.getSnapshot();
    const want = Boolean(nextEnabled);
    if (want === this.enabled) {
      return this.getSnapshot();
    }

    if (want) {
      if (!this.ensureAudioGraph()) {
        this.enabled = false;
        this.supported = false;
        this.emit();
        return this.getSnapshot();
      }
      this.enabled = true;
      this.applyPlaybackState();
      if (this.isAudible) {
        this.triggerLeaderBatonTick(0);
      }
    } else {
      this.enabled = false;
      this.applyPlaybackState();
    }

    this.emit();
    return this.getSnapshot();
  }

  public setExternallyPaused(paused: boolean): void {
    if (this.disposed) return;
    const next = Boolean(paused);
    if (next === this.externallyPaused) return;
    this.externallyPaused = next;
    this.applyPlaybackState();
    this.emit();
  }

  public setSimulationPlaying(playing: boolean): void {
    if (this.disposed) return;
    const nextSimPaused = !playing;
    if (nextSimPaused === this.simPaused) return;
    this.simPaused = nextSimPaused;
    this.applyPlaybackState();
    this.emit();
  }

  public triggerCue(cue: ConsensusFoleyCue, indexHint = 0): void {
    if (!this.isAudible) return;
    switch (cue) {
      case 'LEADER_BATON_TICK':
        this.triggerLeaderBatonTick(indexHint);
        break;
      case 'QUORUM_VOTE_CHORD':
        this.triggerQuorumLockChord(false);
        break;
      case 'FINALITY_LOCK_CHORD':
        this.triggerQuorumLockChord(true);
        break;
      case 'BYZANTINE_SLASH':
        this.triggerByzantineSlash();
        break;
      case 'TOUR_STOP_CHIME':
        this.triggerTourStopChime(indexHint);
        break;
    }
  }

  /**
   * 1. Crisp rotating HotStuff Leader-Baton horological escapement tick.
   */
  public triggerLeaderBatonTick(viewHint = 0): void {
    if (!this.isAudible || !this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;
    if (this.lastTickTimeSec >= 0 && now - this.lastTickTimeSec < 0.08) {
      return;
    }
    this.lastTickTimeSec = now;

    try {
      const pitchStep = ((Math.abs(Math.trunc(viewHint)) % 5) - 2) * 32;
      const baseFreq = 1280 + pitchStep;

      const osc = this.ctx.createOscillator();
      const overtone = this.ctx.createOscillator();
      const filter = this.ctx.createBiquadFilter();
      const env = this.ctx.createGain();

      osc.type = 'triangle';
      osc.frequency.setValueAtTime(baseFreq, now);
      osc.frequency.exponentialRampToValueAtTime(baseFreq * 0.72, now + 0.042);

      overtone.type = 'sine';
      overtone.frequency.setValueAtTime(baseFreq * 2.02, now);

      filter.type = 'bandpass';
      filter.frequency.setValueAtTime(baseFreq * 1.15, now);
      filter.Q.setValueAtTime(3.2, now);

      env.gain.setValueAtTime(SILENT_FLOOR_GAIN, now);
      env.gain.linearRampToValueAtTime(0.18, now + 0.004);
      env.gain.exponentialRampToValueAtTime(SILENT_FLOOR_GAIN, now + 0.068);

      osc.connect(filter);
      overtone.connect(filter);
      filter.connect(env);
      env.connect(this.masterGain);

      osc.start(now);
      overtone.start(now);
      osc.stop(now + 0.075);
      overtone.stop(now + 0.075);
    } catch {
      // Defensive no-op if audio node scheduling fails
    }
  }

  /**
   * 2. Harmonic 2f+1 Quorum Certificate lock chord (shimmering Dmaj9 crystalline seal).
   */
  public triggerQuorumLockChord(finalitySeal = true): void {
    if (!this.isAudible || !this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;

    try {
      const freqs = finalitySeal
        ? [293.66, 440.0, 554.37, 739.99]
        : [293.66, 369.99, 440.0];
      const tailSec = finalitySeal ? 0.82 : 0.48;
      const peakGain = finalitySeal ? 0.075 : 0.055;

      const filter = this.ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(finalitySeal ? 2400 : 1850, now);
      filter.frequency.exponentialRampToValueAtTime(720, now + tailSec);
      filter.Q.setValueAtTime(1.1, now);
      filter.connect(this.masterGain);

      for (let i = 0; i < freqs.length; i++) {
        const startAt = now + i * 0.028;
        const osc = this.ctx.createOscillator();
        const env = this.ctx.createGain();
        osc.type = i % 2 === 0 ? 'sine' : 'triangle';
        osc.frequency.setValueAtTime(freqs[i], startAt);

        env.gain.setValueAtTime(SILENT_FLOOR_GAIN, startAt);
        env.gain.linearRampToValueAtTime(peakGain, startAt + 0.022);
        env.gain.exponentialRampToValueAtTime(SILENT_FLOOR_GAIN, startAt + tailSec);

        osc.connect(env);
        env.connect(filter);
        osc.start(startAt);
        osc.stop(startAt + tailSec + 0.02);
      }
    } catch {
      // Defensive no-op
    }
  }

  /**
   * 3. Distinct Byzantine Equivocation Slash resonance (tritone metallic containment lock).
   */
  public triggerByzantineSlash(): void {
    if (!this.isAudible || !this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;

    try {
      const oscLow = this.ctx.createOscillator();
      const oscTritone = this.ctx.createOscillator();
      const filter = this.ctx.createBiquadFilter();
      const env = this.ctx.createGain();

      oscLow.type = 'sawtooth';
      oscLow.frequency.setValueAtTime(146.83, now);
      oscLow.frequency.exponentialRampToValueAtTime(110.0, now + 0.42);

      oscTritone.type = 'triangle';
      oscTritone.frequency.setValueAtTime(207.65, now);
      oscTritone.frequency.exponentialRampToValueAtTime(155.56, now + 0.42);

      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(1240, now);
      filter.frequency.exponentialRampToValueAtTime(190, now + 0.46);
      filter.Q.setValueAtTime(4.8, now);

      env.gain.setValueAtTime(SILENT_FLOOR_GAIN, now);
      env.gain.linearRampToValueAtTime(0.16, now + 0.014);
      env.gain.exponentialRampToValueAtTime(SILENT_FLOOR_GAIN, now + 0.48);

      oscLow.connect(filter);
      oscTritone.connect(filter);
      filter.connect(env);
      env.connect(this.masterGain);

      oscLow.start(now);
      oscTritone.start(now);
      oscLow.stop(now + 0.50);
      oscTritone.stop(now + 0.50);
    } catch {
      // Defensive no-op
    }
  }

  /**
   * 4. Soft observatory glass ping for Guided Cinematic Camera Tour waypoint transitions.
   */
  public triggerTourStopChime(stopIndex = 0): void {
    if (!this.isAudible || !this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;

    try {
      const scale = [523.25, 587.33, 659.25, 783.99];
      const freq = scale[((Math.trunc(stopIndex) % scale.length) + scale.length) % scale.length];

      const osc = this.ctx.createOscillator();
      const env = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, now);

      env.gain.setValueAtTime(SILENT_FLOOR_GAIN, now);
      env.gain.linearRampToValueAtTime(0.06, now + 0.015);
      env.gain.exponentialRampToValueAtTime(SILENT_FLOOR_GAIN, now + 0.28);

      osc.connect(env);
      env.connect(this.masterGain);
      osc.start(now);
      osc.stop(now + 0.30);
    } catch {
      // Defensive no-op
    }
  }

  public dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.enabled = false;

    if (this.attachGlobalListeners && typeof window !== 'undefined') {
      window.removeEventListener('tvt:pause-bg-webgl', this.handleModalPauseEvent);
    }
    if (this.attachGlobalListeners && typeof document !== 'undefined') {
      document.removeEventListener('visibilitychange', this.handleVisibilityChangeEvent);
    }

    this.teardownAudioGraph();
    this.emit();
    this.listeners.clear();
  }

  private ensureAudioGraph(): boolean {
    if (this.ctx) return true;
    const created = this.createContextFn();
    if (!created) return false;

    try {
      const now = created.currentTime;
      const master = created.createGain();
      master.gain.setValueAtTime(SILENT_FLOOR_GAIN, now);
      master.connect(created.destination);

      const bedGain = created.createGain();
      bedGain.gain.setValueAtTime(0.11, now);

      const bedFilter = created.createBiquadFilter();
      bedFilter.type = 'lowpass';
      bedFilter.frequency.setValueAtTime(240, now);
      bedFilter.Q.setValueAtTime(0.9, now);
      bedFilter.connect(bedGain);
      bedGain.connect(master);

      const oscA = created.createOscillator();
      oscA.type = 'sine';
      oscA.frequency.setValueAtTime(73.42, now);
      oscA.connect(bedFilter);
      oscA.start(now);

      const oscB = created.createOscillator();
      oscB.type = 'triangle';
      oscB.frequency.setValueAtTime(110.0, now);
      const oscBGain = created.createGain();
      oscBGain.gain.setValueAtTime(0.35, now);
      oscB.connect(oscBGain);
      oscBGain.connect(bedFilter);
      oscB.start(now);

      const sampleRate = Math.max(8000, Math.min(48000, Math.floor(created.sampleRate || 24000)));
      const bufferLen = Math.min(sampleRate * 2, 48000);
      const airBuf = created.createBuffer(1, bufferLen, sampleRate);
      const channel = airBuf.getChannelData(0);
      let b0 = 0;
      let b1 = 0;
      let lcg = 0x5f3759df;
      for (let i = 0; i < bufferLen; i++) {
        lcg = (Math.imul(lcg, 1664525) + 1013904223) >>> 0;
        const white = (lcg / 0xffffffff) * 2 - 1;
        b0 = 0.985 * b0 + white * 0.032;
        b1 = 0.94 * b1 + white * 0.055;
        channel[i] = (b0 + b1) * 0.14;
      }

      const airSource = created.createBufferSource();
      airSource.buffer = airBuf;
      airSource.loop = true;

      const airFilter = created.createBiquadFilter();
      airFilter.type = 'bandpass';
      airFilter.frequency.setValueAtTime(360, now);
      airFilter.Q.setValueAtTime(0.8, now);

      const airGain = created.createGain();
      airGain.gain.setValueAtTime(0.05, now);

      airSource.connect(airFilter);
      airFilter.connect(airGain);
      airGain.connect(bedGain);
      airSource.start(now);

      this.ctx = created;
      this.masterGain = master;
      this.bedGain = bedGain;
      this.bedOscA = oscA;
      this.bedOscB = oscB;
      this.bedAirSource = airSource;
      return true;
    } catch {
      try {
        void created.close();
      } catch {
        // ignore
      }
      return false;
    }
  }

  private applyPlaybackState(): void {
    if (!this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;
    const shouldSound = this.isAudible;

    try {
      this.masterGain.gain.cancelScheduledValues?.(now);
      if (shouldSound) {
        if (this.ctx.state === 'suspended') {
          void this.ctx.resume().catch(() => {});
        }
        this.masterGain.gain.setValueAtTime(
          Math.max(SILENT_FLOOR_GAIN, this.masterGain.gain.value || SILENT_FLOOR_GAIN),
          now
        );
        this.masterGain.gain.linearRampToValueAtTime(MASTER_ACTIVE_GAIN, now + 0.06);
      } else {
        this.masterGain.gain.setValueAtTime(
          Math.max(SILENT_FLOOR_GAIN, this.masterGain.gain.value || SILENT_FLOOR_GAIN),
          now
        );
        this.masterGain.gain.linearRampToValueAtTime(SILENT_FLOOR_GAIN, now + 0.03);
        if (this.ctx.state === 'running') {
          void this.ctx.suspend().catch(() => {});
        }
      }
    } catch {
      // Defensive no-op
    }
  }

  private teardownAudioGraph(): void {
    const safeStop = (node: { stop: (when?: number) => void; disconnect?: () => void } | null) => {
      if (!node) return;
      try {
        node.stop();
      } catch {
        // already stopped
      }
      try {
        node.disconnect?.();
      } catch {
        // ignore
      }
    };

    safeStop(this.bedOscA);
    safeStop(this.bedOscB);
    safeStop(this.bedAirSource);
    this.bedOscA = null;
    this.bedOscB = null;
    this.bedAirSource = null;

    try {
      this.bedGain?.disconnect?.();
      this.masterGain?.disconnect?.();
    } catch {
      // ignore
    }
    this.bedGain = null;
    this.masterGain = null;

    if (this.ctx) {
      try {
        void this.ctx.close().catch(() => {});
      } catch {
        // ignore
      }
      this.ctx = null;
    }
  }

  private readonly handleModalPauseEvent = (ev: Event): void => {
    if (this.disposed) return;
    const paused = Boolean((ev as CustomEvent<{ paused?: boolean }>).detail?.paused);
    if (paused === this.modalPaused) return;
    this.modalPaused = paused;
    this.applyPlaybackState();
    this.emit();
  };

  private readonly handleVisibilityChangeEvent = (): void => {
    if (this.disposed || typeof document === 'undefined') return;
    const hidden = Boolean(document.hidden);
    if (hidden === this.documentHidden) return;
    this.documentHidden = hidden;
    this.applyPlaybackState();
    this.emit();
  };

  private emit(): void {
    const snap = this.getSnapshot();
    for (const listener of this.listeners) {
      listener(snap);
    }
  }
}
