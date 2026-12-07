/**
 * Wave 19E Opt-In Procedural Web Audio Sierra Wildfire & Aerial Tanker Foley Engine.
 *
 * Strictly muted by default (AudioContext is NEVER instantiated until user opt-in).
 * Synthesizes:
 *   1. Sierra canyon wind bed (filtered brown/pink noise tracking windSpeed & gusts)
 *   2. Low-frequency wildfire front rumble (tracks flameScale & extinguishes in Phase 4)
 *   3. Smooth Doppler DC-10 VLAT turboprop/trijet flyby swoosh with stereo panning
 *   4. Phos-Chek aerial retardant curtain aerosol whoosh
 *   5. Subtle tactical ICS 2-tone radio chime on phase/tour/drop actions
 *
 * Automatically silences on `document.hidden`, `tvt:pause-bg-webgl`, or Docs drawer open,
 * and falls back cleanly with zero errors when Web Audio API is unavailable.
 */

import type { WildfireActivityPhaseId } from './wildfireActivityDirector';

export type RadioChimeKind = 'phase' | 'tour' | 'drop';

export interface WildfireAudioTelemetry {
  readonly windSpeedKmh: number;
  readonly windBoostFactor: number;
  readonly flameScale: number;
  readonly byramNorm: number;
  readonly extinguishBlend: number;
  readonly retardantDropStrength: number;
  readonly phase: WildfireActivityPhaseId;
  readonly vlatX: number;
  readonly vlatY: number;
  readonly vlatZ: number;
  readonly vlatVx: number;
  readonly vlatVz: number;
  readonly camX: number;
  readonly camY: number;
  readonly camZ: number;
  readonly camRightX: number;
  readonly camRightZ: number;
}

export interface WildfireFoleyMix {
  readonly windGain: number;
  readonly windFilterHz: number;
  readonly fireRumbleGain: number;
  readonly fireFilterHz: number;
  readonly tankerGain: number;
  readonly tankerFreqHz: number;
  readonly tankerFilterHz: number;
  readonly tankerPan: number;
  readonly retardantWhooshGain: number;
  readonly retardantFilterHz: number;
  readonly dopplerRatio: number;
}

export interface WildfireAudioStatus {
  readonly supported: boolean;
  readonly enabled: boolean;
  readonly effectivelyAudible: boolean;
  readonly mutedReason: 'user-off' | 'hidden' | 'modal-paused' | 'external-paused' | 'unsupported' | 'active';
}

function clamp(v: number, lo: number, hi: number): number {
  return v < lo ? lo : v > hi ? hi : v;
}

/**
 * Computes physically inspired Doppler pitch shift ratio in [0.82, 1.22]
 * for an aerial tanker passing relative to the listener camera.
 */
export function computeDopplerPitchRatio(
  relX: number,
  relY: number,
  relZ: number,
  velX: number,
  velZ: number,
  acousticScale = 85.0,
): number {
  const dist = Math.hypot(relX, relY, relZ);
  if (!Number.isFinite(dist) || dist < 0.001) {
    return 1.0;
  }
  // Radial velocity (+ = moving away from camera, - = approaching camera)
  const vRadial = (relX * velX + relZ * velZ) / dist;
  const shift = clamp(-vRadial / Math.max(acousticScale, 1.0), -0.18, 0.22);
  return 1.0 + shift;
}

/**
 * Pure deterministic synthesizer parameter evaluator (tested directly in Vitest).
 */
export function computeWildfireFoleyParams(t: WildfireAudioTelemetry): WildfireFoleyMix {
  const effectiveWind = clamp(
    (t.windSpeedKmh / 60.0) * clamp(t.windBoostFactor, 0.25, 3.0),
    0.05,
    1.8,
  );
  const windGain = clamp(0.035 + effectiveWind * 0.095, 0.025, 0.17);
  const windFilterHz = clamp(210 + effectiveWind * 460, 180, 1100);

  const activeFire = clamp((1.0 - t.extinguishBlend) * t.flameScale, 0, 1.5);
  const fireRumbleGain = clamp(activeFire * (0.028 + t.byramNorm * 0.045), 0, 0.095);
  const fireFilterHz = clamp(95 + activeFire * 85 + t.byramNorm * 55, 85, 280);

  const relX = t.vlatX - t.camX;
  const relY = t.vlatY - t.camY;
  const relZ = t.vlatZ - t.camZ;
  const dist = Math.hypot(relX, relY, relZ);
  const proximity = clamp(1.0 / (1.0 + (dist / 26.0) * (dist / 26.0)), 0.06, 1.0);
  const dopplerRatio = computeDopplerPitchRatio(relX, relY, relZ, t.vlatVx, t.vlatVz);

  const phaseBoost = t.phase === 'airtanker' ? 1.25 : 1.0;
  const tankerGain = clamp((0.012 + proximity * 0.092) * phaseBoost, 0.008, 0.13);
  const tankerFreqHz = clamp(88.0 * dopplerRatio, 68.0, 118.0);
  const tankerFilterHz = clamp((240.0 + proximity * 420.0) * dopplerRatio, 190.0, 960.0);

  const rightLen = Math.hypot(t.camRightX, t.camRightZ) || 1.0;
  const lateralDot =
    dist > 0.001
      ? ((relX * t.camRightX + relZ * t.camRightZ) / (dist * rightLen))
      : 0;
  const tankerPan = clamp(lateralDot * 0.85, -0.85, 0.85);

  const dropStr = clamp(t.retardantDropStrength, 0, 1);
  const retardantWhooshGain = clamp(dropStr * (0.045 + proximity * 0.09), 0, 0.145);
  const retardantFilterHz = clamp(680 + dropStr * 520 + proximity * 240, 520, 1550);

  return {
    windGain,
    windFilterHz,
    fireRumbleGain,
    fireFilterHz,
    tankerGain,
    tankerFreqHz,
    tankerFilterHz,
    tankerPan,
    retardantWhooshGain,
    retardantFilterHz,
    dopplerRatio,
  };
}

type AudioContextCtor = new () => AudioContext;

function resolveAudioContextCtor(): AudioContextCtor | null {
  if (typeof window === 'undefined') {
    return null;
  }
  const win = window as unknown as {
    AudioContext?: AudioContextCtor;
    webkitAudioContext?: AudioContextCtor;
  };
  return win.AudioContext ?? win.webkitAudioContext ?? null;
}

/** Deterministic pseudo-random pink/brown tilted noise buffer for seamless canyon wind & spray. */
function buildSeamlessNoiseBuffer(ctx: AudioContext, durationSec = 2.5): AudioBuffer {
  const sampleRate = ctx.sampleRate || 44100;
  const length = Math.max(1024, Math.floor(sampleRate * durationSec));
  const buffer = ctx.createBuffer(1, length, sampleRate);
  const data = buffer.getChannelData(0);

  let seed = 0x51a77e1d;
  let b0 = 0;
  let b1 = 0;
  let b2 = 0;
  for (let i = 0; i < length; i++) {
    seed = (Math.imul(seed, 1664525) + 1013904223) | 0;
    const white = ((seed >>> 0) / 4294967296) * 2 - 1;
    // Soft Paul Kellet-style pink/brown tilt so wind sounds warm & organic
    b0 = 0.997 * b0 + white * 0.0299;
    b1 = 0.985 * b1 + white * 0.0328;
    b2 = 0.950 * b2 + white * 0.0480;
    data[i] = clamp((b0 + b1 + b2 + white * 0.08) * 1.45, -1, 1);
  }

  // Crossfade last 256 samples into first 256 samples for 100% click-free loop wrap
  const fade = Math.min(256, Math.floor(length / 8));
  for (let i = 0; i < fade; i++) {
    const w = i / fade;
    data[length - fade + i] = data[length - fade + i] * (1 - w) + data[i] * w;
  }
  return buffer;
}

export interface WildfireAudioControllerOptions {
  readonly audioContextFactory?: (() => AudioContext | null) | null;
}

export class WildfireAudioFoleyController {
  private readonly customFactory?: (() => AudioContext | null) | null;
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;

  private windSource: AudioBufferSourceNode | null = null;
  private windFilter: BiquadFilterNode | null = null;
  private windGain: GainNode | null = null;

  private fireSource: AudioBufferSourceNode | null = null;
  private fireFilter: BiquadFilterNode | null = null;
  private fireGain: GainNode | null = null;

  private retardantSource: AudioBufferSourceNode | null = null;
  private retardantFilter: BiquadFilterNode | null = null;
  private retardantGain: GainNode | null = null;

  private tankerOscPrimary: OscillatorNode | null = null;
  private tankerOscHarmonic: OscillatorNode | null = null;
  private tankerFilter: BiquadFilterNode | null = null;
  private tankerPanner: StereoPannerNode | null = null;
  private tankerGain: GainNode | null = null;

  private noiseBuffer: AudioBuffer | null = null;

  private enabled = false;
  private docHidden = false;
  private modalPaused = false;
  private externalPaused = false;
  private disposed = false;
  private lifecycleBound = false;

  public constructor(options: WildfireAudioControllerOptions = {}) {
    this.customFactory = options.audioContextFactory;
    if (typeof document !== 'undefined') {
      this.docHidden = document.hidden;
    }
    this.bindLifecycleListeners();
  }

  public isSupported(): boolean {
    if (this.customFactory !== undefined) {
      return this.customFactory !== null;
    }
    return resolveAudioContextCtor() !== null;
  }

  public getStatus(): WildfireAudioStatus {
    const supported = this.isSupported();
    if (!supported) {
      return {
        supported: false,
        enabled: false,
        effectivelyAudible: false,
        mutedReason: 'unsupported',
      };
    }
    if (!this.enabled) {
      return {
        supported: true,
        enabled: false,
        effectivelyAudible: false,
        mutedReason: 'user-off',
      };
    }
    if (this.docHidden) {
      return {
        supported: true,
        enabled: true,
        effectivelyAudible: false,
        mutedReason: 'hidden',
      };
    }
    if (this.modalPaused) {
      return {
        supported: true,
        enabled: true,
        effectivelyAudible: false,
        mutedReason: 'modal-paused',
      };
    }
    if (this.externalPaused) {
      return {
        supported: true,
        enabled: true,
        effectivelyAudible: false,
        mutedReason: 'external-paused',
      };
    }
    return {
      supported: true,
      enabled: true,
      effectivelyAudible: true,
      mutedReason: 'active',
    };
  }

  public setEnabled(next: boolean): boolean {
    if (this.disposed) return false;
    if (!next) {
      this.enabled = false;
      this.syncOutputGate();
      return false;
    }

    if (!this.isSupported()) {
      this.enabled = false;
      return false;
    }

    if (!this.ensureGraphInitialized()) {
      this.enabled = false;
      return false;
    }

    this.enabled = true;
    this.syncOutputGate();
    return true;
  }

  public setExternalPaused(paused: boolean): void {
    if (this.externalPaused === paused) return;
    this.externalPaused = paused;
    this.syncOutputGate();
  }

  public updateTelemetry(telemetry: WildfireAudioTelemetry): void {
    if (this.disposed || !this.ctx || !this.getStatus().effectivelyAudible) {
      return;
    }

    const mix = computeWildfireFoleyParams(telemetry);
    const now = this.ctx.currentTime;
    const tc = 0.09;

    this.windFilter?.frequency.setTargetAtTime(mix.windFilterHz, now, tc);
    this.windGain?.gain.setTargetAtTime(mix.windGain, now, tc);

    this.fireFilter?.frequency.setTargetAtTime(mix.fireFilterHz, now, tc);
    this.fireGain?.gain.setTargetAtTime(mix.fireRumbleGain, now, tc);

    this.tankerOscPrimary?.frequency.setTargetAtTime(mix.tankerFreqHz, now, tc);
    this.tankerOscHarmonic?.frequency.setTargetAtTime(mix.tankerFreqHz * 1.98, now, tc);
    this.tankerFilter?.frequency.setTargetAtTime(mix.tankerFilterHz, now, tc);
    this.tankerGain?.gain.setTargetAtTime(mix.tankerGain, now, tc);
    if (this.tankerPanner) {
      this.tankerPanner.pan.setTargetAtTime(mix.tankerPan, now, tc);
    }

    this.retardantFilter?.frequency.setTargetAtTime(mix.retardantFilterHz, now, tc);
    this.retardantGain?.gain.setTargetAtTime(mix.retardantWhooshGain, now, tc);
  }

  /** Plays a subtle 2-tone tactical ICS radio squelch chime when audio is enabled & unmuted. */
  public triggerRadioChime(kind: RadioChimeKind = 'phase'): void {
    if (this.disposed || !this.ctx || !this.masterGain || !this.getStatus().effectivelyAudible) {
      return;
    }
    try {
      const now = this.ctx.currentTime;
      const osc = this.ctx.createOscillator();
      const env = this.ctx.createGain();
      const filter = this.ctx.createBiquadFilter();

      const f1 = kind === 'drop' ? 880 : kind === 'tour' ? 987.77 : 1046.5;
      const f2 = kind === 'drop' ? 1174.66 : kind === 'tour' ? 1318.51 : 1396.91;

      osc.type = 'triangle';
      osc.frequency.setValueAtTime(f1, now);
      osc.frequency.setValueAtTime(f2, now + 0.055);

      filter.type = 'bandpass';
      filter.frequency.setValueAtTime(1400, now);
      filter.Q.setValueAtTime(1.2, now);

      env.gain.setValueAtTime(0.0001, now);
      env.gain.linearRampToValueAtTime(0.048, now + 0.008);
      env.gain.exponentialRampToValueAtTime(0.0001, now + 0.16);

      osc.connect(filter);
      filter.connect(env);
      env.connect(this.masterGain);

      osc.start(now);
      osc.stop(now + 0.175);
      osc.onended = () => {
        osc.disconnect();
        filter.disconnect();
        env.disconnect();
      };
    } catch {
      // Defensive no-op if audio graph is mid-suspend
    }
  }

  /** Plays a crisp pressurized Phos-Chek retardant curtain whoosh accent cue. */
  public triggerRetardantDropCue(): void {
    if (
      this.disposed ||
      !this.ctx ||
      !this.masterGain ||
      !this.noiseBuffer ||
      !this.getStatus().effectivelyAudible
    ) {
      return;
    }
    try {
      const now = this.ctx.currentTime;
      const src = this.ctx.createBufferSource();
      const bp = this.ctx.createBiquadFilter();
      const env = this.ctx.createGain();

      src.buffer = this.noiseBuffer;
      src.loop = true;

      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(1320, now);
      bp.frequency.exponentialRampToValueAtTime(420, now + 0.72);
      bp.Q.setValueAtTime(0.75, now);

      env.gain.setValueAtTime(0.0001, now);
      env.gain.linearRampToValueAtTime(0.11, now + 0.07);
      env.gain.exponentialRampToValueAtTime(0.0001, now + 0.78);

      src.connect(bp);
      bp.connect(env);
      env.connect(this.masterGain);

      src.start(now);
      src.stop(now + 0.82);
      src.onended = () => {
        src.disconnect();
        bp.disconnect();
        env.disconnect();
      };
    } catch {
      // Defensive no-op
    }
  }

  public dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.enabled = false;
    this.unbindLifecycleListeners();

    const safeStop = (node: { stop?: () => void; disconnect?: () => void } | null) => {
      if (!node) return;
      try {
        node.stop?.();
      } catch {
        // Ignore already-stopped nodes
      }
      try {
        node.disconnect?.();
      } catch {
        // Ignore disconnect errors
      }
    };

    safeStop(this.windSource);
    safeStop(this.fireSource);
    safeStop(this.retardantSource);
    safeStop(this.tankerOscPrimary);
    safeStop(this.tankerOscHarmonic);

    this.windFilter?.disconnect();
    this.windGain?.disconnect();
    this.fireFilter?.disconnect();
    this.fireGain?.disconnect();
    this.retardantFilter?.disconnect();
    this.retardantGain?.disconnect();
    this.tankerFilter?.disconnect();
    this.tankerPanner?.disconnect();
    this.tankerGain?.disconnect();
    this.masterGain?.disconnect();

    if (this.ctx) {
      try {
        void this.ctx.close();
      } catch {
        // Ignore close errors in test stubs
      }
    }

    this.ctx = null;
    this.masterGain = null;
    this.windSource = null;
    this.windFilter = null;
    this.windGain = null;
    this.fireSource = null;
    this.fireFilter = null;
    this.fireGain = null;
    this.retardantSource = null;
    this.retardantFilter = null;
    this.retardantGain = null;
    this.tankerOscPrimary = null;
    this.tankerOscHarmonic = null;
    this.tankerFilter = null;
    this.tankerPanner = null;
    this.tankerGain = null;
    this.noiseBuffer = null;
  }

  private ensureGraphInitialized(): boolean {
    if (this.ctx) {
      return true;
    }

    try {
      let ctx: AudioContext | null = null;
      if (this.customFactory) {
        ctx = this.customFactory();
      } else {
        const Ctor = resolveAudioContextCtor();
        ctx = Ctor ? new Ctor() : null;
      }
      if (!ctx) {
        return false;
      }

      this.ctx = ctx;
      this.noiseBuffer = buildSeamlessNoiseBuffer(ctx, 2.5);

      const master = ctx.createGain();
      master.gain.setValueAtTime(0.0001, ctx.currentTime);
      master.connect(ctx.destination);
      this.masterGain = master;

      // 1. Sierra Canyon Wind Bed
      const windSrc = ctx.createBufferSource();
      windSrc.buffer = this.noiseBuffer;
      windSrc.loop = true;
      const windFilter = ctx.createBiquadFilter();
      windFilter.type = 'bandpass';
      windFilter.frequency.setValueAtTime(340, ctx.currentTime);
      windFilter.Q.setValueAtTime(0.65, ctx.currentTime);
      const windGain = ctx.createGain();
      windGain.gain.setValueAtTime(0.06, ctx.currentTime);
      windSrc.connect(windFilter);
      windFilter.connect(windGain);
      windGain.connect(master);
      windSrc.start();
      this.windSource = windSrc;
      this.windFilter = windFilter;
      this.windGain = windGain;

      // 2. Wildfire Front Low-Frequency Rumble Bed
      const fireSrc = ctx.createBufferSource();
      fireSrc.buffer = this.noiseBuffer;
      fireSrc.loop = true;
      const fireFilter = ctx.createBiquadFilter();
      fireFilter.type = 'lowpass';
      fireFilter.frequency.setValueAtTime(140, ctx.currentTime);
      const fireGain = ctx.createGain();
      fireGain.gain.setValueAtTime(0.035, ctx.currentTime);
      fireSrc.connect(fireFilter);
      fireFilter.connect(fireGain);
      fireGain.connect(master);
      fireSrc.start();
      this.fireSource = fireSrc;
      this.fireFilter = fireFilter;
      this.fireGain = fireGain;

      // 3. Phos-Chek Aerial Retardant Curtain Aerosol Whoosh
      const retSrc = ctx.createBufferSource();
      retSrc.buffer = this.noiseBuffer;
      retSrc.loop = true;
      const retFilter = ctx.createBiquadFilter();
      retFilter.type = 'bandpass';
      retFilter.frequency.setValueAtTime(860, ctx.currentTime);
      retFilter.Q.setValueAtTime(0.85, ctx.currentTime);
      const retGain = ctx.createGain();
      retGain.gain.setValueAtTime(0.0001, ctx.currentTime);
      retSrc.connect(retFilter);
      retFilter.connect(retGain);
      retGain.connect(master);
      retSrc.start();
      this.retardantSource = retSrc;
      this.retardantFilter = retFilter;
      this.retardantGain = retGain;

      // 4. Doppler DC-10 VLAT Turboprop / Trijet Engine Swoosh
      const osc1 = ctx.createOscillator();
      osc1.type = 'sawtooth';
      osc1.frequency.setValueAtTime(88, ctx.currentTime);
      const osc2 = ctx.createOscillator();
      osc2.type = 'triangle';
      osc2.frequency.setValueAtTime(174, ctx.currentTime);
      const tankerFilter = ctx.createBiquadFilter();
      tankerFilter.type = 'lowpass';
      tankerFilter.frequency.setValueAtTime(340, ctx.currentTime);
      tankerFilter.Q.setValueAtTime(1.1, ctx.currentTime);
      const tankerGain = ctx.createGain();
      tankerGain.gain.setValueAtTime(0.025, ctx.currentTime);

      osc1.connect(tankerFilter);
      osc2.connect(tankerFilter);
      tankerFilter.connect(tankerGain);

      if (typeof ctx.createStereoPanner === 'function') {
        const panner = ctx.createStereoPanner();
        panner.pan.setValueAtTime(0, ctx.currentTime);
        tankerGain.connect(panner);
        panner.connect(master);
        this.tankerPanner = panner;
      } else {
        tankerGain.connect(master);
      }

      osc1.start();
      osc2.start();
      this.tankerOscPrimary = osc1;
      this.tankerOscHarmonic = osc2;
      this.tankerFilter = tankerFilter;
      this.tankerGain = tankerGain;

      return true;
    } catch {
      this.ctx = null;
      return false;
    }
  }

  private syncOutputGate(): void {
    if (!this.ctx || !this.masterGain) {
      return;
    }
    const audible = this.getStatus().effectivelyAudible;
    const now = this.ctx.currentTime;
    try {
      this.masterGain.gain.setTargetAtTime(audible ? 0.85 : 0.0001, now, 0.05);
      if (audible && this.ctx.state === 'suspended' && typeof this.ctx.resume === 'function') {
        void this.ctx.resume();
      } else if (!audible && this.ctx.state === 'running' && typeof this.ctx.suspend === 'function') {
        void this.ctx.suspend();
      }
    } catch {
      // Defensive no-op if browser blocks state transition
    }
  }

  private readonly handleVisibilityChange = (): void => {
    if (typeof document === 'undefined') return;
    this.docHidden = document.hidden;
    this.syncOutputGate();
  };

  private readonly handleModalPause = (ev: Event): void => {
    const paused = Boolean((ev as CustomEvent<{ paused?: boolean }>).detail?.paused);
    if (paused === this.modalPaused) return;
    this.modalPaused = paused;
    this.syncOutputGate();
  };

  private bindLifecycleListeners(): void {
    if (this.lifecycleBound) return;
    this.lifecycleBound = true;
    if (typeof document !== 'undefined') {
      document.addEventListener('visibilitychange', this.handleVisibilityChange);
    }
    if (typeof window !== 'undefined') {
      window.addEventListener('tvt:pause-bg-webgl', this.handleModalPause);
    }
  }

  private unbindLifecycleListeners(): void {
    if (!this.lifecycleBound) return;
    this.lifecycleBound = false;
    if (typeof document !== 'undefined') {
      document.removeEventListener('visibilitychange', this.handleVisibilityChange);
    }
    if (typeof window !== 'undefined') {
      window.removeEventListener('tvt:pause-bg-webgl', this.handleModalPause);
    }
  }
}
