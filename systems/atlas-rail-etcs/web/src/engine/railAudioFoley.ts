import type { RailActivityPhaseId } from './railActivityDirector';

export type EtcsChimeKind = 'handover' | 'ebi' | 'clear';

export interface RailAudioTelemetry {
  readonly cruiseSpeedKmh: number;
  readonly speedRatio: number;
  readonly brakingIntensity: number;
  readonly phase: RailActivityPhaseId;
  readonly isPlaying: boolean;
  readonly balisePulseEnergy: number;
}

export interface TractionAcousticProfile {
  readonly effectiveSpeedKmh: number;
  readonly mainsHumHz: number;
  readonly tractionBaseHz: number;
  readonly tractionHarmonicHz: number;
  readonly regenSweepHz: number;
  readonly regenGain: number;
  readonly railFilterHz: number;
  readonly railGain: number;
}

export interface EtcsChimeSpec {
  readonly firstHz: number;
  readonly secondHz: number;
  readonly noteGapSec: number;
  readonly decaySec: number;
  readonly peakGain: number;
}

export const ETCS_CHIME_SPECS: Readonly<Record<EtcsChimeKind, EtcsChimeSpec>> = {
  // Authentic two-tone Swiss SBB / UNISIG ETCS Eurobalise handover chime (A5 -> D6)
  handover: {
    firstHz: 880.0,
    secondHz: 1174.66,
    noteGapSec: 0.145,
    decaySec: 0.28,
    peakGain: 0.14,
  },
  // Authoritative descending two-tone ETCS-3 EBI intervention chime (B5 -> F#5)
  ebi: {
    firstHz: 987.77,
    secondHz: 739.99,
    noteGapSec: 0.16,
    decaySec: 0.34,
    peakGain: 0.16,
  },
  // Crisp upward Movement Authority extended chime (G5 -> C6)
  clear: {
    firstHz: 783.99,
    secondHz: 1046.5,
    noteGapSec: 0.135,
    decaySec: 0.26,
    peakGain: 0.13,
  },
};

function clampRange(value: number, min: number, max: number): number {
  if (!Number.isFinite(value)) return min;
  return Math.max(min, Math.min(max, value));
}

/**
 * Computes pure acoustic synthesis parameters for 25 kV AC high-speed traction,
 * aerodynamic rail glide, and regenerative braking inverter pitch sweep.
 */
export function computeTractionAcousticProfile(
  cruiseSpeedKmh: number,
  speedRatio: number,
  brakingIntensity: number,
  isPlaying: boolean,
): TractionAcousticProfile {
  const safeCruise = clampRange(cruiseSpeedKmh, 0, 380);
  const safeRatio = clampRange(speedRatio, 0, 1.4);
  const safeBrake = clampRange(brakingIntensity, 0, 1);
  const effectiveSpeedKmh = isPlaying ? clampRange(safeCruise * safeRatio, 0, 380) : 0;
  const speedNorm = effectiveSpeedKmh / 300;

  // Swiss 25 kV / 50 Hz catenary hum + speed-pitched IGBT traction inverter fundamental
  const mainsHumHz = 50.0;
  const tractionBaseHz = 78.0 + effectiveSpeedKmh * 0.56;
  const tractionHarmonicHz = tractionBaseHz * 1.5;

  // Classic European high-speed EMU regenerative braking inverter down-sweep (640 Hz -> 250 Hz)
  const regenActive = isPlaying && safeBrake > 0.18;
  const regenSweepHz = 250.0 + (1.0 - safeBrake * 0.62) * (180.0 + speedNorm * 220.0);
  const regenGain = regenActive ? clampRange((safeBrake - 0.15) * 0.095, 0, 0.085) : 0.0001;

  // Filtered bogie-viaduct glide wind bed
  const railFilterHz = 210.0 + effectiveSpeedKmh * 2.3;
  const railGain = isPlaying ? clampRange(0.006 + speedNorm * 0.028, 0.004, 0.036) : 0.0001;

  return {
    effectiveSpeedKmh,
    mainsHumHz,
    tractionBaseHz,
    tractionHarmonicHz,
    regenSweepHz,
    regenGain,
    railFilterHz,
    railGain,
  };
}

type AudioContextCtor = new () => AudioContext;

export function resolveAudioContextConstructor(): AudioContextCtor | null {
  if (typeof globalThis === 'undefined') {
    return null;
  }
  const win = globalThis as unknown as {
    AudioContext?: AudioContextCtor;
    webkitAudioContext?: AudioContextCtor;
  };
  return win.AudioContext ?? win.webkitAudioContext ?? null;
}

/**
 * Procedural Web Audio Swiss Alpine 25 kV Rail & ETCS Cab Foley Engine.
 * - Strictly MUTED by default (zero AudioContext allocated until user clicks Sound: ON).
 * - Synthesizes 25 kV traction hum, regenerative braking sweep, and two-tone Swiss ETCS Eurobalise chimes.
 * - Auto-silences cleanly on `tvt:pause-bg-webgl`, `document.hidden`, or explicit suppression.
 * - Safe no-op fallback in environments without Web Audio API.
 */
export class RailAudioFoleyEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private mainsOsc: OscillatorNode | null = null;
  private tractionOsc: OscillatorNode | null = null;
  private tractionGain: GainNode | null = null;
  private harmonicOsc: OscillatorNode | null = null;
  private harmonicGain: GainNode | null = null;
  private regenOsc: OscillatorNode | null = null;
  private regenGain: GainNode | null = null;
  private noiseSource: AudioBufferSourceNode | null = null;
  private noiseFilter: BiquadFilterNode | null = null;
  private noiseGain: GainNode | null = null;

  private enabled = false;
  private externalPaused = false;
  private hiddenPaused = false;
  private suppressed = false;
  private disposed = false;

  private lastPhase: RailActivityPhaseId = 'cruise';
  private lastBaliseEnergy = 0;
  private lastChimeAtMs = -10000;
  private lastUpdateAtMs = -10000;

  private readonly latestTelemetry: {
    cruiseSpeedKmh: number;
    speedRatio: number;
    brakingIntensity: number;
    phase: RailActivityPhaseId;
    isPlaying: boolean;
    balisePulseEnergy: number;
  } = {
    cruiseSpeedKmh: 300,
    speedRatio: 1,
    brakingIntensity: 0.08,
    phase: 'cruise',
    isPlaying: true,
    balisePulseEnergy: 0,
  };

  public constructor() {
    this.attachLifecycleListeners();
  }

  public get isEnabled(): boolean {
    return this.enabled;
  }

  public get isSupported(): boolean {
    return resolveAudioContextConstructor() !== null;
  }

  public get isAudible(): boolean {
    return (
      !this.disposed &&
      this.enabled &&
      !this.externalPaused &&
      !this.hiddenPaused &&
      !this.suppressed &&
      this.ctx !== null
    );
  }

  public setEnabled(nextEnabled: boolean): boolean {
    if (this.disposed) return false;
    this.enabled = nextEnabled;

    if (!nextEnabled) {
      this.applyOutputGate(false);
      return false;
    }

    if (!this.ensureAudioGraph()) {
      this.enabled = false;
      return false;
    }

    this.applyOutputGate(true);
    this.applyAcousticParams(true);
    if (this.isAudible) {
      this.playEtcsChime('handover');
    }
    return true;
  }

  public setSuppressed(suppressed: boolean): void {
    if (this.disposed || this.suppressed === suppressed) return;
    this.suppressed = suppressed;
    this.applyOutputGate(this.enabled);
  }

  public updateTelemetry(input: RailAudioTelemetry): void {
    if (this.disposed) return;

    const prevPhase = this.lastPhase;
    const prevBalise = this.lastBaliseEnergy;

    this.latestTelemetry.cruiseSpeedKmh = input.cruiseSpeedKmh;
    this.latestTelemetry.speedRatio = input.speedRatio;
    this.latestTelemetry.brakingIntensity = input.brakingIntensity;
    this.latestTelemetry.phase = input.phase;
    this.latestTelemetry.isPlaying = input.isPlaying;
    this.latestTelemetry.balisePulseEnergy = input.balisePulseEnergy;

    this.lastPhase = input.phase;
    this.lastBaliseEnergy = input.balisePulseEnergy;

    if (!this.isAudible || !this.ctx) {
      return;
    }

    const nowMs = typeof performance !== 'undefined' ? performance.now() : Date.now();

    // Trigger authentic Swiss ETCS two-tone cab chime on phase transitions
    if (input.phase !== prevPhase) {
      if (input.phase === 'auto-brake') {
        this.playEtcsChime('ebi');
      } else if (input.phase === 'balise-handover') {
        this.playEtcsChime('handover');
      } else if (input.phase === 'clear-block') {
        this.playEtcsChime('clear');
      }
      this.lastChimeAtMs = nowMs;
    } else if (
      input.isPlaying &&
      prevBalise < 0.78 &&
      input.balisePulseEnergy >= 0.78 &&
      nowMs - this.lastChimeAtMs > 2900
    ) {
      // Rising-edge Eurobalise transponder pass chime
      this.playEtcsChime(input.phase === 'auto-brake' ? 'ebi' : 'handover');
      this.lastChimeAtMs = nowMs;
    }

    // Throttle continuous AudioParam updates to ~16 Hz
    if (nowMs - this.lastUpdateAtMs < 62) {
      return;
    }
    this.lastUpdateAtMs = nowMs;
    this.applyAcousticParams(false);
  }

  public playEtcsChime(kind: EtcsChimeKind): boolean {
    if (!this.isAudible || !this.ctx || !this.masterGain) {
      return false;
    }

    try {
      const spec = ETCS_CHIME_SPECS[kind];
      const now = this.ctx.currentTime;
      const notes: readonly [number, number] = [spec.firstHz, spec.secondHz];

      for (let i = 0; i < notes.length; i++) {
        const start = now + i * spec.noteGapSec;
        const osc = this.ctx.createOscillator();
        const env = this.ctx.createGain();
        osc.type = i === 0 ? 'sine' : 'triangle';
        osc.frequency.setValueAtTime(notes[i], start);

        env.gain.setValueAtTime(0.0001, start);
        env.gain.linearRampToValueAtTime(spec.peakGain, start + 0.014);
        env.gain.exponentialRampToValueAtTime(0.0001, start + spec.decaySec);

        osc.connect(env);
        env.connect(this.masterGain);
        osc.start(start);
        osc.stop(start + spec.decaySec + 0.02);
      }
      return true;
    } catch {
      return false;
    }
  }

  private ensureAudioGraph(): boolean {
    if (this.ctx) return true;
    const Ctor = resolveAudioContextConstructor();
    if (!Ctor) return false;

    try {
      const ctx = new Ctor();
      const now = ctx.currentTime;

      const master = ctx.createGain();
      master.gain.setValueAtTime(0.0001, now);
      master.connect(ctx.destination);

      // 1. Subtle 25 kV / 50 Hz Swiss AC catenary transformer hum
      const mainsOsc = ctx.createOscillator();
      mainsOsc.type = 'sine';
      mainsOsc.frequency.setValueAtTime(50, now);
      const mainsGain = ctx.createGain();
      mainsGain.gain.setValueAtTime(0.045, now);
      mainsOsc.connect(mainsGain);
      mainsGain.connect(master);

      // 2. Speed-pitched electric traction motor fundamental (low-passed triangle)
      const tractionOsc = ctx.createOscillator();
      tractionOsc.type = 'triangle';
      tractionOsc.frequency.setValueAtTime(220, now);
      const tractionFilter = ctx.createBiquadFilter();
      tractionFilter.type = 'lowpass';
      tractionFilter.frequency.setValueAtTime(480, now);
      const tractionGain = ctx.createGain();
      tractionGain.gain.setValueAtTime(0.055, now);
      tractionOsc.connect(tractionFilter);
      tractionFilter.connect(tractionGain);
      tractionGain.connect(master);

      // 3. Fifth-harmonic traction inverter overtone
      const harmonicOsc = ctx.createOscillator();
      harmonicOsc.type = 'sine';
      harmonicOsc.frequency.setValueAtTime(330, now);
      const harmonicGain = ctx.createGain();
      harmonicGain.gain.setValueAtTime(0.022, now);
      harmonicOsc.connect(harmonicGain);
      harmonicGain.connect(master);

      // 4. Regenerative braking inverter pitch-sweep voice
      const regenOsc = ctx.createOscillator();
      regenOsc.type = 'sine';
      regenOsc.frequency.setValueAtTime(480, now);
      const regenFilter = ctx.createBiquadFilter();
      regenFilter.type = 'bandpass';
      regenFilter.frequency.setValueAtTime(440, now);
      regenFilter.Q.setValueAtTime(2.4, now);
      const regenGain = ctx.createGain();
      regenGain.gain.setValueAtTime(0.0001, now);
      regenOsc.connect(regenFilter);
      regenFilter.connect(regenGain);
      regenGain.connect(master);

      // 5. Looping procedural aerodynamic rail-glide noise bed (2 sec deterministic buffer)
      const sampleRate = ctx.sampleRate || 44100;
      const frameCount = Math.max(1024, Math.floor(sampleRate * 2));
      const buffer = ctx.createBuffer(1, frameCount, sampleRate);
      const channel = buffer.getChannelData(0);
      let seed = 133791;
      for (let i = 0; i < frameCount; i++) {
        seed = (seed * 1664525 + 1013904223) >>> 0;
        const white = (seed / 4294967295) * 2 - 1;
        // Soft brown-pink smoothing for airy viaduct rail glide
        channel[i] = i > 0 ? channel[i - 1] * 0.72 + white * 0.28 : white * 0.28;
      }
      const noiseSource = ctx.createBufferSource();
      noiseSource.buffer = buffer;
      noiseSource.loop = true;
      const noiseFilter = ctx.createBiquadFilter();
      noiseFilter.type = 'bandpass';
      noiseFilter.frequency.setValueAtTime(680, now);
      noiseFilter.Q.setValueAtTime(1.2, now);
      const noiseGain = ctx.createGain();
      noiseGain.gain.setValueAtTime(0.02, now);
      noiseSource.connect(noiseFilter);
      noiseFilter.connect(noiseGain);
      noiseGain.connect(master);

      mainsOsc.start(now);
      tractionOsc.start(now);
      harmonicOsc.start(now);
      regenOsc.start(now);
      noiseSource.start(now);

      this.ctx = ctx;
      this.masterGain = master;
      this.mainsOsc = mainsOsc;
      this.tractionOsc = tractionOsc;
      this.tractionGain = tractionGain;
      this.harmonicOsc = harmonicOsc;
      this.harmonicGain = harmonicGain;
      this.regenOsc = regenOsc;
      this.regenGain = regenGain;
      this.noiseSource = noiseSource;
      this.noiseFilter = noiseFilter;
      this.noiseGain = noiseGain;
      return true;
    } catch {
      return false;
    }
  }

  private applyAcousticParams(immediate: boolean): void {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    const tc = immediate ? 0.03 : 0.14;
    const profile = computeTractionAcousticProfile(
      this.latestTelemetry.cruiseSpeedKmh,
      this.latestTelemetry.speedRatio,
      this.latestTelemetry.brakingIntensity,
      this.latestTelemetry.isPlaying,
    );

    const idleScale = this.latestTelemetry.isPlaying ? 1.0 : 0.22;
    this.tractionOsc?.frequency.setTargetAtTime(profile.tractionBaseHz, now, tc);
    this.tractionGain?.gain.setTargetAtTime(0.052 * idleScale, now, tc);
    this.harmonicOsc?.frequency.setTargetAtTime(profile.tractionHarmonicHz, now, tc);
    this.harmonicGain?.gain.setTargetAtTime(0.024 * idleScale, now, tc);

    this.regenOsc?.frequency.setTargetAtTime(profile.regenSweepHz, now, 0.16);
    this.regenGain?.gain.setTargetAtTime(profile.regenGain, now, 0.12);

    this.noiseFilter?.frequency.setTargetAtTime(profile.railFilterHz, now, tc);
    this.noiseGain?.gain.setTargetAtTime(profile.railGain, now, tc);
  }

  private applyOutputGate(shouldRun: boolean): void {
    if (!this.ctx || !this.masterGain) return;
    const active =
      shouldRun &&
      !this.disposed &&
      !this.externalPaused &&
      !this.hiddenPaused &&
      !this.suppressed;
    const now = this.ctx.currentTime;

    try {
      if (active) {
        if (this.ctx.state === 'suspended' && typeof this.ctx.resume === 'function') {
          void this.ctx.resume().catch(() => {
            // Ignore autoplay restriction rejections cleanly
          });
        }
        this.masterGain.gain.cancelScheduledValues(now);
        this.masterGain.gain.setTargetAtTime(0.42, now, 0.08);
      } else {
        this.masterGain.gain.cancelScheduledValues(now);
        this.masterGain.gain.setTargetAtTime(0.0001, now, 0.05);
        if (this.ctx.state === 'running' && typeof this.ctx.suspend === 'function') {
          void this.ctx.suspend().catch(() => {
            // Ignore suspend errors during teardown
          });
        }
      }
    } catch {
      // Defensive guard for mocked/restricted AudioContext implementations
    }
  }

  private readonly handleVisibilityChange = (): void => {
    if (typeof document === 'undefined') return;
    this.hiddenPaused = document.hidden;
    this.applyOutputGate(this.enabled);
  };

  private readonly handleExternalPause = (ev: Event): void => {
    const detail = (ev as CustomEvent<{ paused?: boolean }>).detail;
    this.externalPaused = Boolean(detail?.paused);
    this.applyOutputGate(this.enabled);
  };

  private attachLifecycleListeners(): void {
    if (typeof document !== 'undefined') {
      this.hiddenPaused = document.hidden;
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

    if (typeof document !== 'undefined') {
      document.removeEventListener('visibilitychange', this.handleVisibilityChange);
    }
    if (typeof window !== 'undefined') {
      window.removeEventListener('tvt:pause-bg-webgl', this.handleExternalPause);
    }

    const nodes = [this.mainsOsc, this.tractionOsc, this.harmonicOsc, this.regenOsc, this.noiseSource];
    for (const node of nodes) {
      try {
        node?.stop();
        node?.disconnect();
      } catch {
        // Ignore already-stopped nodes
      }
    }

    if (this.ctx && typeof this.ctx.close === 'function') {
      void this.ctx.close().catch(() => {
        // Ignore close errors during unload
      });
    }
    this.ctx = null;
    this.masterGain = null;
  }
}
