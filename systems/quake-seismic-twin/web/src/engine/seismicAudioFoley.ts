/**
 * Wave 19E Opt-In Procedural Web Audio Seismic & Shinkansen Foley Engine.
 *
 * - Strictly muted by default (creates ZERO AudioContext until explicit user click).
 * - $0 / CSP-safe: 100% procedural Web Audio API synthesis (zero external audio files or CDNs).
 * - Synthesizes Tokyo Basin low-pass sub-seismic P-wave rumble & S-wave tectonic tremor,
 *   Shinkansen VVVF cruise & regenerative magnetic emergency brake sweep, quadrotor inspection
 *   whir, and crisp JMA EEW alert / Base-Isolation LRB lock / All-Clear chimes.
 * - Auto-silences immediately on `tvt:pause-bg-webgl`, `document.hidden`, Docs drawer open,
 *   or unmount (`dispose()`), with a safe no-op fallback if `AudioContext` is absent.
 */

import type { SeismicActivityPhaseId } from './seismicActivityDirector';

export type AudioSilenceReason = 'hidden' | 'external' | 'docs' | 'sim';

export interface SeismicAudioFrameParams {
  readonly phase: SeismicActivityPhaseId;
  readonly pgaG: number;
  readonly ruptureClockS: number;
  readonly pArrivalS: number;
  readonly sArrivalS: number;
  readonly shinkansenSpeedKmh: number;
  readonly brakeIntensity: number;
  readonly safeStopAchieved: boolean;
  readonly elapsedSec: number;
}

type AudioContextConstructor = new () => AudioContext;

export interface SeismicAudioFoleyOptions {
  readonly audioContextCtor?: AudioContextConstructor | null;
  readonly autoAttachLifecycle?: boolean;
}

function resolveDefaultAudioContextCtor(): AudioContextConstructor | null {
  if (typeof window === 'undefined') return null;
  const win = window as Window & {
    AudioContext?: AudioContextConstructor;
    webkitAudioContext?: AudioContextConstructor;
  };
  return win.AudioContext ?? win.webkitAudioContext ?? null;
}

export class SeismicAudioFoley {
  private readonly ctor: AudioContextConstructor | null;
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private tremorFilter: BiquadFilterNode | null = null;
  private tremorGain: GainNode | null = null;
  private subOsc: OscillatorNode | null = null;
  private subGain: GainNode | null = null;
  private trainOsc: OscillatorNode | null = null;
  private trainFilter: BiquadFilterNode | null = null;
  private trainGain: GainNode | null = null;
  private droneOsc: OscillatorNode | null = null;
  private droneGain: GainNode | null = null;
  private noiseSource: AudioBufferSourceNode | null = null;

  private enabled = false;
  private disposed = false;
  private listenersAttached = false;
  private lastCuePhase: SeismicActivityPhaseId | null = null;
  private readonly silenceReasons = new Set<AudioSilenceReason>();
  private readonly stateListeners = new Set<(enabled: boolean, silenced: boolean) => void>();

  public constructor(options: SeismicAudioFoleyOptions = {}) {
    this.ctor =
      options.audioContextCtor !== undefined
        ? options.audioContextCtor
        : resolveDefaultAudioContextCtor();

    if (options.autoAttachLifecycle !== false) {
      this.attachLifecycleGuards();
    }
  }

  public isSupported(): boolean {
    return typeof this.ctor === 'function';
  }

  public isEnabled(): boolean {
    return this.enabled && !this.disposed;
  }

  public isSilenced(): boolean {
    return this.silenceReasons.size > 0 || !this.enabled || this.disposed;
  }

  public hasAudioContext(): boolean {
    return this.ctx !== null;
  }

  public getSilenceReasons(): readonly AudioSilenceReason[] {
    return Array.from(this.silenceReasons);
  }

  public onStateChange(listener: (enabled: boolean, silenced: boolean) => void): () => void {
    this.stateListeners.add(listener);
    return () => {
      this.stateListeners.delete(listener);
    };
  }

  private emitState(): void {
    const en = this.isEnabled();
    const sil = this.isSilenced();
    for (const cb of this.stateListeners) {
      cb(en, sil);
    }
  }

  private buildAudioGraph(): boolean {
    if (this.disposed || this.ctx !== null) return this.ctx !== null;
    if (typeof this.ctor !== 'function') return false;

    try {
      const ctx = new this.ctor();
      const now = ctx.currentTime;

      const masterGain = ctx.createGain();
      masterGain.gain.setValueAtTime(0, now);
      masterGain.connect(ctx.destination);

      // 1. Brownian Low-Frequency Tectonic Noise Bed (2s seamless looping buffer)
      const sampleRate = Math.max(8000, ctx.sampleRate || 44100);
      const length = Math.floor(sampleRate * 2.0);
      const noiseBuffer = ctx.createBuffer(1, length, sampleRate);
      const data = noiseBuffer.getChannelData(0);
      let brown = 0;
      let seed = 20260915;
      for (let i = 0; i < length; i++) {
        // Deterministic SplitMix-like LCG for reproducible zero-allocation noise generation
        seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
        const white = (seed / 0xffffffff) * 2 - 1;
        brown = (brown + 0.035 * white) / 1.035;
        // Crossfade loop ends smoothly so loop boundary has zero click
        const fade =
          i < 512 ? i / 512 : i > length - 512 ? (length - i) / 512 : 1.0;
        data[i] = Math.max(-1, Math.min(1, brown * 3.4 * fade));
      }

      const noiseSource = ctx.createBufferSource();
      noiseSource.buffer = noiseBuffer;
      noiseSource.loop = true;

      const tremorFilter = ctx.createBiquadFilter();
      tremorFilter.type = 'lowpass';
      tremorFilter.frequency.setValueAtTime(68, now);
      tremorFilter.Q.setValueAtTime(1.8, now);

      const tremorGain = ctx.createGain();
      tremorGain.gain.setValueAtTime(0, now);

      noiseSource.connect(tremorFilter);
      tremorFilter.connect(tremorGain);
      tremorGain.connect(masterGain);

      // 2. Sub-Seismic Tectonic Shear Body Oscillator
      const subOsc = ctx.createOscillator();
      subOsc.type = 'triangle';
      subOsc.frequency.setValueAtTime(42, now);

      const subGain = ctx.createGain();
      subGain.gain.setValueAtTime(0, now);

      subOsc.connect(subGain);
      subGain.connect(masterGain);

      // 3. Shinkansen VVVF Traction & Regenerative Magnetic Emergency Brake Sweep
      const trainOsc = ctx.createOscillator();
      trainOsc.type = 'sawtooth';
      trainOsc.frequency.setValueAtTime(240, now);

      const trainFilter = ctx.createBiquadFilter();
      trainFilter.type = 'bandpass';
      trainFilter.frequency.setValueAtTime(480, now);
      trainFilter.Q.setValueAtTime(4.2, now);

      const trainGain = ctx.createGain();
      trainGain.gain.setValueAtTime(0, now);

      trainOsc.connect(trainFilter);
      trainFilter.connect(trainGain);
      trainGain.connect(masterGain);

      // 4. Post-Quake Structural Inspection Recon Drone Soft Rotor Whir
      const droneOsc = ctx.createOscillator();
      droneOsc.type = 'sine';
      droneOsc.frequency.setValueAtTime(168, now);

      const droneGain = ctx.createGain();
      droneGain.gain.setValueAtTime(0, now);

      droneOsc.connect(droneGain);
      droneGain.connect(masterGain);

      noiseSource.start(now);
      subOsc.start(now);
      trainOsc.start(now);
      droneOsc.start(now);

      this.ctx = ctx;
      this.masterGain = masterGain;
      this.tremorFilter = tremorFilter;
      this.tremorGain = tremorGain;
      this.subOsc = subOsc;
      this.subGain = subGain;
      this.trainOsc = trainOsc;
      this.trainFilter = trainFilter;
      this.trainGain = trainGain;
      this.droneOsc = droneOsc;
      this.droneGain = droneGain;
      this.noiseSource = noiseSource;
      return true;
    } catch {
      return false;
    }
  }

  private applyMasterGainImmediate(): void {
    if (!this.ctx || !this.masterGain || this.disposed) return;
    const now = this.ctx.currentTime;
    const shouldSound = this.enabled && this.silenceReasons.size === 0;
    try {
      this.masterGain.gain.cancelScheduledValues(now);
      this.masterGain.gain.setTargetAtTime(shouldSound ? 0.82 : 0.0, now, shouldSound ? 0.06 : 0.025);
      if (shouldSound && this.ctx.state === 'suspended' && typeof this.ctx.resume === 'function') {
        void this.ctx.resume().catch(() => {
          // Ignore autoplay restriction rejections cleanly
        });
      } else if (!shouldSound && this.ctx.state === 'running' && typeof this.ctx.suspend === 'function') {
        // Silence immediately via gain ramp; keep context gracefully suspended while hidden/paused
        if (this.silenceReasons.size > 0) {
          void this.ctx.suspend().catch(() => {
            // Safe no-op
          });
        }
      }
    } catch {
      // Defensive guard for minimal audio mocks
    }
  }

  public setEnabled(next: boolean, initialPhase?: SeismicActivityPhaseId): boolean {
    if (this.disposed) return false;
    if (!next) {
      this.enabled = false;
      this.applyMasterGainImmediate();
      this.emitState();
      return false;
    }

    if (!this.buildAudioGraph()) {
      this.enabled = false;
      this.emitState();
      return false;
    }

    this.enabled = true;
    this.applyMasterGainImmediate();
    if (initialPhase && this.silenceReasons.size === 0) {
      this.triggerPhaseCue(initialPhase);
    }
    this.emitState();
    return true;
  }

  public toggle(currentPhase?: SeismicActivityPhaseId): boolean {
    return this.setEnabled(!this.enabled, currentPhase);
  }

  public setSilenceReason(reason: AudioSilenceReason, silenced: boolean): void {
    if (this.disposed) return;
    const had = this.silenceReasons.has(reason);
    if (silenced === had) return;
    if (silenced) {
      this.silenceReasons.add(reason);
    } else {
      this.silenceReasons.delete(reason);
    }
    this.applyMasterGainImmediate();
    this.emitState();
  }

  public update(params: SeismicAudioFrameParams): void {
    if (
      this.disposed ||
      !this.enabled ||
      this.silenceReasons.size > 0 ||
      !this.ctx ||
      !this.tremorFilter ||
      !this.tremorGain ||
      !this.subOsc ||
      !this.subGain ||
      !this.trainOsc ||
      !this.trainFilter ||
      !this.trainGain ||
      !this.droneOsc ||
      !this.droneGain
    ) {
      return;
    }

    const now = this.ctx.currentTime;
    const pgaNorm = Math.max(0.15, Math.min(1.0, params.pgaG / 0.85));
    const speedRatio = Math.max(0, Math.min(1, params.shinkansenSpeedKmh / 270));
    const brake = Math.max(0, Math.min(1, params.brakeIntensity));
    const inPWindow = params.ruptureClockS >= params.pArrivalS && params.ruptureClockS < params.sArrivalS;
    const inSWindow = params.ruptureClockS >= params.sArrivalS && params.ruptureClockS <= params.sArrivalS + 16;

    let tremorLevel = 0.02;
    let tremorCutoff = 62;
    let subFreq = 40;
    let subLevel = 0.006;
    let trainFreq = 185 + speedRatio * 135;
    let trainBand = 380 + speedRatio * 420;
    let trainLevel = speedRatio > 0.04 ? 0.016 * speedRatio : 0.0;
    let droneFreq = 166;
    let droneLevel = 0.0;

    if (params.phase === 'eew_brake' || inPWindow) {
      // Rising P-wave compressional rumble + Shinkansen regenerative IGBT brake downward electric sweep
      tremorLevel = 0.08 + pgaNorm * 0.08;
      tremorCutoff = 98 + Math.sin(params.elapsedSec * 7.5) * 14;
      subFreq = 48 + Math.sin(params.elapsedSec * 5.2) * 4;
      subLevel = 0.038 * pgaNorm;

      if (!params.safeStopAchieved && speedRatio > 0.02) {
        trainFreq = 92 + speedRatio * 410;
        trainBand = 240 + speedRatio * 880;
        trainLevel = Math.max(0.015, brake * 0.058 * (0.25 + speedRatio * 0.75));
      } else {
        trainLevel = 0.0;
      }
    }

    if (params.phase === 'swave_dampen' || inSWindow) {
      // Deep tectonic S-wave shear tremor modulated by low-frequency seismic envelope
      const shearSwell = 0.72 + 0.28 * Math.sin(params.elapsedSec * 4.4);
      tremorLevel = (0.14 + pgaNorm * 0.14) * shearSwell;
      tremorCutoff = 74 + shearSwell * 32;
      subFreq = 34 + shearSwell * 12;
      subLevel = 0.075 * pgaNorm * shearSwell;
      if (params.phase === 'swave_dampen') {
        trainLevel = 0.0;
      }
    }

    if (params.phase === 'drone_inspect') {
      // Calm post-quake settling + subtle emerald LiDAR recon quadrotor air hum
      tremorLevel = 0.016;
      tremorCutoff = 55;
      subLevel = 0.004;
      droneFreq = 162 + Math.sin(params.elapsedSec * 3.1) * 14;
      droneLevel = 0.02;
    }

    try {
      this.tremorFilter.frequency.setTargetAtTime(tremorCutoff, now, 0.09);
      this.tremorGain.gain.setTargetAtTime(tremorLevel, now, 0.09);
      this.subOsc.frequency.setTargetAtTime(subFreq, now, 0.09);
      this.subGain.gain.setTargetAtTime(subLevel, now, 0.09);
      this.trainOsc.frequency.setTargetAtTime(trainFreq, now, 0.07);
      this.trainFilter.frequency.setTargetAtTime(trainBand, now, 0.07);
      this.trainGain.gain.setTargetAtTime(trainLevel, now, 0.07);
      this.droneOsc.frequency.setTargetAtTime(droneFreq, now, 0.08);
      this.droneGain.gain.setTargetAtTime(droneLevel, now, 0.08);
    } catch {
      // Defensive guard
    }
  }

  public triggerPhaseCue(phase: SeismicActivityPhaseId): void {
    if (this.disposed || !this.enabled || this.silenceReasons.size > 0 || !this.ctx || !this.masterGain) {
      return;
    }
    this.lastCuePhase = phase;
    const ctx = this.ctx;
    const dest = this.masterGain;
    const now = ctx.currentTime;

    const scheduleTone = (
      freqHz: number,
      startOffsetS: number,
      durationS: number,
      peakGain: number,
      type: OscillatorType,
    ): void => {
      try {
        const osc = ctx.createOscillator();
        const env = ctx.createGain();
        osc.type = type;
        osc.frequency.setValueAtTime(freqHz, now + startOffsetS);

        env.gain.setValueAtTime(0.0001, now + startOffsetS);
        env.gain.linearRampToValueAtTime(peakGain, now + startOffsetS + 0.014);
        env.gain.exponentialRampToValueAtTime(0.0001, now + startOffsetS + durationS);

        osc.connect(env);
        env.connect(dest);
        osc.start(now + startOffsetS);
        osc.stop(now + startOffsetS + durationS + 0.02);
      } catch {
        // Defensive guard
      }
    };

    if (phase === 'eew_brake') {
      // Crisp JMA Early-Warning harmonic alert motif (A5 -> D6 -> A5)
      scheduleTone(880, 0.0, 0.14, 0.095, 'triangle');
      scheduleTone(1174.66, 0.13, 0.16, 0.105, 'sine');
      scheduleTone(880, 0.28, 0.18, 0.085, 'triangle');
      return;
    }

    if (phase === 'swave_dampen') {
      // Base-Isolation LRB hydraulic/gold-damper engagement resonant fifth
      scheduleTone(220, 0.0, 0.36, 0.095, 'sine');
      scheduleTone(329.63, 0.03, 0.34, 0.075, 'triangle');
      scheduleTone(523.25, 0.09, 0.28, 0.055, 'sine');
      return;
    }

    if (phase === 'drone_inspect') {
      // All-Clear structural telemetry confirmation major triad (C5 -> E5 -> G5)
      scheduleTone(523.25, 0.0, 0.16, 0.07, 'sine');
      scheduleTone(659.25, 0.11, 0.17, 0.075, 'sine');
      scheduleTone(783.99, 0.22, 0.26, 0.08, 'triangle');
      return;
    }

    // Nominal transit telemetry soft ping
    scheduleTone(440, 0.0, 0.12, 0.045, 'sine');
    scheduleTone(523.25, 0.09, 0.14, 0.045, 'sine');
  }

  public getLastCuePhase(): SeismicActivityPhaseId | null {
    return this.lastCuePhase;
  }

  private readonly handleVisibilityChange = (): void => {
    if (typeof document === 'undefined') return;
    this.setSilenceReason('hidden', document.hidden);
  };

  private readonly handleExternalPause = (ev: Event): void => {
    const detail = (ev as CustomEvent<{ paused?: boolean }>).detail;
    this.setSilenceReason('external', Boolean(detail?.paused));
  };

  public attachLifecycleGuards(): void {
    if (this.listenersAttached || this.disposed) return;
    this.listenersAttached = true;

    if (typeof document !== 'undefined') {
      if (document.hidden) {
        this.silenceReasons.add('hidden');
      }
      document.addEventListener('visibilitychange', this.handleVisibilityChange);
    }
    if (typeof window !== 'undefined') {
      window.addEventListener('tvt:pause-bg-webgl', this.handleExternalPause);
    }
  }

  public dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.enabled = false;

    if (this.listenersAttached) {
      this.listenersAttached = false;
      if (typeof document !== 'undefined') {
        document.removeEventListener('visibilitychange', this.handleVisibilityChange);
      }
      if (typeof window !== 'undefined') {
        window.removeEventListener('tvt:pause-bg-webgl', this.handleExternalPause);
      }
    }

    try {
      this.noiseSource?.stop();
    } catch {
      // Ignore already stopped
    }
    try {
      this.subOsc?.stop();
    } catch {
      // Ignore
    }
    try {
      this.trainOsc?.stop();
    } catch {
      // Ignore
    }
    try {
      this.droneOsc?.stop();
    } catch {
      // Ignore
    }

    this.noiseSource?.disconnect();
    this.tremorFilter?.disconnect();
    this.tremorGain?.disconnect();
    this.subOsc?.disconnect();
    this.subGain?.disconnect();
    this.trainOsc?.disconnect();
    this.trainFilter?.disconnect();
    this.trainGain?.disconnect();
    this.droneOsc?.disconnect();
    this.droneGain?.disconnect();
    this.masterGain?.disconnect();

    if (this.ctx && typeof this.ctx.close === 'function') {
      try {
        void this.ctx.close().catch(() => {
          // Ignore close error
        });
      } catch {
        // Ignore
      }
    }

    this.ctx = null;
    this.masterGain = null;
    this.tremorFilter = null;
    this.tremorGain = null;
    this.subOsc = null;
    this.subGain = null;
    this.trainOsc = null;
    this.trainFilter = null;
    this.trainGain = null;
    this.droneOsc = null;
    this.droneGain = null;
    this.noiseSource = null;
    this.stateListeners.clear();
  }
}
