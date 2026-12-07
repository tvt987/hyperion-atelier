import type { AbyssalActivityPhase } from "./abyssalActivityDirector";
import type { GuidedTourStopId } from "./abyssalGuidedTour";

/**
 * Wave 19E Opt-In Procedural Web Audio Abyssal Submarine & Sonar Foley Engine.
 *
 * Strictly MUTED BY DEFAULT — creates an AudioContext ONLY after explicit user
 * interaction enables sound. Synthesizes:
 *  1. Deep-ocean abyssal pressure drone (dual detuned sub-bass oscillators + slow swell LFO)
 *  2. Iconic scaled active submarine sonar ping with 3-tap lowpass underwater canyon echo decay
 *  3. Hydrothermal black-smoker vent shimmer (filtered procedural pink-noise plume loop)
 *  4. Phase-aware subtle bio-contact harmonics & emerald beacon lock accents
 *
 * Auto-silences smoothly on `tvt:pause-bg-webgl`, `document.hidden`, or dispose().
 * Fails gracefully with zero exceptions when Web Audio API is unavailable.
 */

export interface SonarEchoTap {
  readonly delaySec: number;
  readonly gain: number;
  readonly lowpassHz: number;
}

export interface AbyssalAudioSyncState {
  readonly frequencyKhz: number;
  readonly auvSpeedMs: number;
  readonly scanning: boolean;
  readonly activityPhase: AbyssalActivityPhase;
  readonly ventPlumeIntensity: number;
  readonly tourActive: boolean;
  readonly tourStopId: GuidedTourStopId;
}

export interface AbyssalAudioMix {
  readonly droneGain: number;
  readonly ventGain: number;
  readonly pingGain: number;
  readonly pingIntervalMs: number;
  readonly pingFreqHz: number;
}

type AudioContextCtor = new () => AudioContext;

/** Maps carrier sonar frequency (12..400 kHz) to iconic audible submarine ping register (980..1860 Hz). */
export function mapCarrierKhzToAudiblePingHz(frequencyKhz: number): number {
  const clamped = Number.isFinite(frequencyKhz)
    ? Math.max(12, Math.min(400, frequencyKhz))
    : 120;
  // Log-like perceptual curve so 120 kHz lands near the classic ~1340 Hz oceanographic ping
  const norm = Math.log(clamped / 12) / Math.log(400 / 12);
  return Math.round(980 + norm * 880);
}

/** Returns 3 staggered lowpass-filtered canyon echo taps for underwater reverberation decay. */
export function computeSonarEchoTaps(baseGain = 1.0): readonly SonarEchoTap[] {
  const g = Math.max(0, Math.min(1.5, Number.isFinite(baseGain) ? baseGain : 1.0));
  return [
    { delaySec: 0.36, gain: 0.42 * g, lowpassHz: 1580 },
    { delaySec: 0.78, gain: 0.22 * g, lowpassHz: 1080 },
    { delaySec: 1.28, gain: 0.11 * g, lowpassHz: 720 },
  ];
}

/** Pure deterministic mix levels driven by live oceanographic & tour telemetry. */
export function computeAbyssalAudioMix(state: AbyssalAudioSyncState): AbyssalAudioMix {
  const basePingHz = mapCarrierKhzToAudiblePingHz(state.frequencyKhz);
  const speedNorm = Math.max(0, Math.min(1, (state.auvSpeedMs - 1.0) / 3.0));
  const ventBoost =
    state.tourActive && state.tourStopId === "BLACK_SMOKERS"
      ? 1.55
      : state.activityPhase === "SEABED_LOCK"
      ? 1.32
      : 1.0;

  const droneBoost =
    state.tourActive && state.tourStopId === "BENTHIC_LANDER" ? 1.25 : 1.0;

  let pingGain = state.scanning ? 0.11 : 0.065;
  let pingIntervalMs = Math.round(3800 - speedNorm * 900);
  let pingFreqHz = basePingHz;

  if (state.activityPhase === "MULTIBEAM_PING" || (state.tourActive && state.tourStopId === "AUV_SWATH")) {
    pingGain = 0.14;
    pingIntervalMs = Math.round(2500 - speedNorm * 450);
  } else if (state.activityPhase === "BIO_CONTACT" || (state.tourActive && state.tourStopId === "MANTA_BIO")) {
    pingGain = 0.095;
    pingIntervalMs = 3400;
    pingFreqHz = Math.round(basePingHz * 0.92);
  } else if (state.activityPhase === "SEABED_LOCK") {
    pingGain = 0.115;
    pingIntervalMs = 3100;
    pingFreqHz = Math.round(basePingHz * 1.06);
  }

  return {
    droneGain: Math.min(0.14, 0.078 * droneBoost),
    ventGain: Math.min(0.12, 0.036 * Math.max(0.5, state.ventPlumeIntensity) * ventBoost),
    pingGain,
    pingIntervalMs: Math.max(1800, pingIntervalMs),
    pingFreqHz,
  };
}

function resolveAudioContextCtor(): AudioContextCtor | null {
  if (typeof window === "undefined") return null;
  const win = window as unknown as {
    AudioContext?: AudioContextCtor;
    webkitAudioContext?: AudioContextCtor;
  };
  return win.AudioContext ?? win.webkitAudioContext ?? null;
}

const DEFAULT_SYNC_STATE: AbyssalAudioSyncState = {
  frequencyKhz: 120,
  auvSpeedMs: 2.1,
  scanning: true,
  activityPhase: "SUB_DIVE",
  ventPlumeIntensity: 0.95,
  tourActive: false,
  tourStopId: "BENTHIC_LANDER",
};

export class SonarAudioFoleyEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private droneGain: GainNode | null = null;
  private ventGain: GainNode | null = null;
  private pingBusGain: GainNode | null = null;
  private droneOscA: OscillatorNode | null = null;
  private droneOscB: OscillatorNode | null = null;
  private swellLfo: OscillatorNode | null = null;
  private ventSource: AudioBufferSourceNode | null = null;

  private enabled = false;
  private isHidden = false;
  private isModalPaused = false;
  private isDisposed = false;
  private syncState: AbyssalAudioSyncState = DEFAULT_SYNC_STATE;
  private pingTimerId: ReturnType<typeof setTimeout> | null = null;
  private readonly ctorOverride?: AudioContextCtor | null;

  public constructor(ctorOverride?: AudioContextCtor | null) {
    this.ctorOverride = ctorOverride;
    if (typeof document !== "undefined") {
      this.isHidden = document.hidden;
      document.addEventListener("visibilitychange", this.handleVisibilityChange);
    }
    if (typeof window !== "undefined") {
      window.addEventListener("tvt:pause-bg-webgl", this.handleModalPause);
    }
  }

  public isSupported(): boolean {
    const ctor = this.ctorOverride !== undefined ? this.ctorOverride : resolveAudioContextCtor();
    return typeof ctor === "function";
  }

  public isEnabled(): boolean {
    return this.enabled;
  }

  public isAudible(): boolean {
    return this.enabled && !this.isHidden && !this.isModalPaused && !this.isDisposed && this.ctx !== null;
  }

  public syncTelemetry(next: AbyssalAudioSyncState): void {
    this.syncState = next;
    this.applyContinuousMix();
  }

  /**
   * Explicitly enables or mutes Web Audio synthesis. Must be called from a user gesture
   * when enabling so browser autoplay policies allow AudioContext.resume().
   */
  public setEnabled(nextEnabled: boolean): boolean {
    if (this.isDisposed) {
      this.enabled = false;
      return false;
    }

    if (!nextEnabled) {
      this.enabled = false;
      this.clearPingTimer();
      this.updateMasterSilence(true);
      return false;
    }

    if (!this.ensureAudioGraph()) {
      this.enabled = false;
      return false;
    }

    this.enabled = true;
    this.applyContinuousMix();
    this.updateMasterSilence(false);

    if (this.isAudible()) {
      this.triggerSonarPing("normal");
      this.scheduleNextPing();
    }
    return true;
  }

  /** Triggers an immediate scaled submarine sonar ping with soft multi-tap canyon echo. */
  public triggerSonarPing(accent: "normal" | "beacon" | "phase" = "normal"): void {
    if (!this.isAudible() || !this.ctx || !this.pingBusGain) return;

    const now = this.ctx.currentTime;
    const mix = computeAbyssalAudioMix(this.syncState);
    const freqMul = accent === "beacon" ? 1.14 : accent === "phase" ? 1.04 : 1.0;
    const baseFreq = mix.pingFreqHz * freqMul;
    const peakGain = mix.pingGain * (accent === "beacon" ? 1.12 : 1.0);

    try {
      // Primary pure naval transducer ping
      const osc = this.ctx.createOscillator();
      osc.type = "sine";
      osc.frequency.setValueAtTime(baseFreq, now);
      osc.frequency.exponentialRampToValueAtTime(baseFreq * 0.992, now + 0.52);

      // Subtle metallic piezo overtone
      const overtone = this.ctx.createOscillator();
      overtone.type = "triangle";
      overtone.frequency.setValueAtTime(baseFreq * 2.004, now);

      const overtoneGain = this.ctx.createGain();
      overtoneGain.gain.setValueAtTime(0.11, now);
      overtoneGain.gain.exponentialRampToValueAtTime(0.0005, now + 0.22);

      const env = this.ctx.createGain();
      env.gain.setValueAtTime(0.0001, now);
      env.gain.linearRampToValueAtTime(peakGain, now + 0.008);
      env.gain.exponentialRampToValueAtTime(0.0004, now + 0.62);

      osc.connect(env);
      overtone.connect(overtoneGain);
      overtoneGain.connect(env);
      env.connect(this.pingBusGain);

      osc.start(now);
      overtone.start(now);
      osc.stop(now + 0.68);
      overtone.stop(now + 0.30);

      // Soft bioluminescent harmonic response on BIO_CONTACT or emerald lock chime on SEABED_LOCK
      if (this.syncState.activityPhase === "BIO_CONTACT" && accent === "normal") {
        const bioOsc = this.ctx.createOscillator();
        const bioGain = this.ctx.createGain();
        bioOsc.type = "sine";
        bioOsc.frequency.setValueAtTime(baseFreq * 0.52, now + 0.24);
        bioOsc.frequency.exponentialRampToValueAtTime(baseFreq * 0.68, now + 0.62);
        bioGain.gain.setValueAtTime(0.0001, now + 0.24);
        bioGain.gain.linearRampToValueAtTime(peakGain * 0.36, now + 0.32);
        bioGain.gain.exponentialRampToValueAtTime(0.0004, now + 0.85);
        bioOsc.connect(bioGain);
        bioGain.connect(this.pingBusGain);
        bioOsc.start(now + 0.24);
        bioOsc.stop(now + 0.88);
      } else if (accent === "beacon" || this.syncState.activityPhase === "SEABED_LOCK") {
        const lockOsc = this.ctx.createOscillator();
        const lockGain = this.ctx.createGain();
        lockOsc.type = "sine";
        lockOsc.frequency.setValueAtTime(baseFreq * 1.25, now + 0.16);
        lockGain.gain.setValueAtTime(0.0001, now + 0.16);
        lockGain.gain.linearRampToValueAtTime(peakGain * 0.42, now + 0.175);
        lockGain.gain.exponentialRampToValueAtTime(0.0004, now + 0.56);
        lockOsc.connect(lockGain);
        lockGain.connect(this.pingBusGain);
        lockOsc.start(now + 0.16);
        lockOsc.stop(now + 0.60);
      }
    } catch {
      // Defensive catch against closed or suspended browser audio states
    }
  }

  private ensureAudioGraph(): boolean {
    if (this.ctx) return true;
    const Ctor = this.ctorOverride !== undefined ? this.ctorOverride : resolveAudioContextCtor();
    if (typeof Ctor !== "function") return false;

    try {
      const ctx = new Ctor();
      const master = ctx.createGain();
      master.gain.setValueAtTime(0.0001, ctx.currentTime);
      master.connect(ctx.destination);

      // 1. Deep-ocean abyssal pressure drone (detuned 46 Hz + 69 Hz + slow swell LFO)
      const droneFilter = ctx.createBiquadFilter();
      droneFilter.type = "lowpass";
      droneFilter.frequency.setValueAtTime(145, ctx.currentTime);
      droneFilter.Q.setValueAtTime(1.1, ctx.currentTime);

      const droneGain = ctx.createGain();
      droneGain.gain.setValueAtTime(0.075, ctx.currentTime);
      droneFilter.connect(droneGain);
      droneGain.connect(master);

      const oscA = ctx.createOscillator();
      oscA.type = "sine";
      oscA.frequency.setValueAtTime(46.0, ctx.currentTime);
      oscA.connect(droneFilter);

      const oscB = ctx.createOscillator();
      oscB.type = "triangle";
      oscB.frequency.setValueAtTime(69.2, ctx.currentTime);
      const oscBGain = ctx.createGain();
      oscBGain.gain.setValueAtTime(0.28, ctx.currentTime);
      oscB.connect(oscBGain);
      oscBGain.connect(droneFilter);

      const swellLfo = ctx.createOscillator();
      swellLfo.type = "sine";
      swellLfo.frequency.setValueAtTime(0.12, ctx.currentTime);
      const lfoDepth = ctx.createGain();
      lfoDepth.gain.setValueAtTime(24, ctx.currentTime);
      swellLfo.connect(lfoDepth);
      lfoDepth.connect(droneFilter.frequency);

      oscA.start();
      oscB.start();
      swellLfo.start();

      // 2. Hydrothermal vent shimmer (2.4s deterministic procedural pink-ish noise loop)
      const ventFilter = ctx.createBiquadFilter();
      ventFilter.type = "bandpass";
      ventFilter.frequency.setValueAtTime(420, ctx.currentTime);
      ventFilter.Q.setValueAtTime(1.35, ctx.currentTime);

      const ventGain = ctx.createGain();
      ventGain.gain.setValueAtTime(0.032, ctx.currentTime);
      ventFilter.connect(ventGain);
      ventGain.connect(master);

      let ventSource: AudioBufferSourceNode | null = null;
      if (typeof ctx.createBuffer === "function" && typeof ctx.createBufferSource === "function") {
        const sampleRate = Math.max(8000, Math.min(48000, ctx.sampleRate || 24000));
        const length = Math.floor(sampleRate * 2.4);
        const buf = ctx.createBuffer(1, length, sampleRate);
        const ch = buf.getChannelData(0);
        let b0 = 0;
        let b1 = 0;
        let b2 = 0;
        let seed = 19741981;
        for (let i = 0; i < length; i++) {
          seed = (Math.imul(seed, 1664525) + 1013904223) | 0;
          const white = ((seed >>> 0) / 4294967295) * 2 - 1;
          b0 = 0.997 * b0 + white * 0.029;
          b1 = 0.985 * b1 + white * 0.032;
          b2 = 0.950 * b2 + white * 0.048;
          // Seamless loop crossfade envelope at edges
          const edge = Math.min(1, i / 400, (length - 1 - i) / 400);
          ch[i] = (b0 + b1 + b2 + white * 0.018) * 1.6 * edge;
        }
        ventSource = ctx.createBufferSource();
        ventSource.buffer = buf;
        ventSource.loop = true;
        ventSource.connect(ventFilter);
        ventSource.start();
      }

      // 3. Sonar Ping Dry + 3-Tap Lowpass Underwater Canyon Echo Network
      const pingBus = ctx.createGain();
      pingBus.gain.setValueAtTime(1.0, ctx.currentTime);
      pingBus.connect(master);

      if (typeof ctx.createDelay === "function") {
        const taps = computeSonarEchoTaps(1.0);
        for (const tap of taps) {
          const delay = ctx.createDelay(2.0);
          delay.delayTime.setValueAtTime(tap.delaySec, ctx.currentTime);

          const lp = ctx.createBiquadFilter();
          lp.type = "lowpass";
          lp.frequency.setValueAtTime(tap.lowpassHz, ctx.currentTime);

          const tapGain = ctx.createGain();
          tapGain.gain.setValueAtTime(tap.gain, ctx.currentTime);

          pingBus.connect(delay);
          delay.connect(lp);
          lp.connect(tapGain);
          tapGain.connect(master);
        }
      }

      this.ctx = ctx;
      this.masterGain = master;
      this.droneGain = droneGain;
      this.ventGain = ventGain;
      this.pingBusGain = pingBus;
      this.droneOscA = oscA;
      this.droneOscB = oscB;
      this.swellLfo = swellLfo;
      this.ventSource = ventSource;
      return true;
    } catch {
      return false;
    }
  }

  private applyContinuousMix(): void {
    if (!this.ctx || !this.droneGain || !this.ventGain) return;
    const mix = computeAbyssalAudioMix(this.syncState);
    const now = this.ctx.currentTime;
    try {
      this.droneGain.gain.setTargetAtTime(mix.droneGain, now, 0.25);
      this.ventGain.gain.setTargetAtTime(mix.ventGain, now, 0.25);
    } catch {
      // Ignore if context is closing
    }
  }

  private updateMasterSilence(forceMute: boolean): void {
    if (!this.ctx || !this.masterGain) return;
    const shouldSilence = forceMute || !this.enabled || this.isHidden || this.isModalPaused || this.isDisposed;
    const now = this.ctx.currentTime;

    try {
      if (shouldSilence) {
        this.clearPingTimer();
        this.masterGain.gain.setTargetAtTime(0.0001, now, 0.06);
        if (this.ctx.state === "running" && typeof this.ctx.suspend === "function") {
          void this.ctx.suspend().catch(() => {});
        }
      } else {
        if (this.ctx.state === "suspended" && typeof this.ctx.resume === "function") {
          void this.ctx.resume().catch(() => {});
        }
        this.masterGain.gain.setTargetAtTime(0.82, now, 0.12);
        this.scheduleNextPing();
      }
    } catch {
      // Defensive catch for restricted environments
    }
  }

  private scheduleNextPing(): void {
    this.clearPingTimer();
    if (!this.isAudible()) return;
    const mix = computeAbyssalAudioMix(this.syncState);
    this.pingTimerId = setTimeout(() => {
      this.pingTimerId = null;
      if (!this.isAudible()) return;
      this.triggerSonarPing("normal");
      this.scheduleNextPing();
    }, mix.pingIntervalMs);
  }

  private clearPingTimer(): void {
    if (this.pingTimerId !== null) {
      clearTimeout(this.pingTimerId);
      this.pingTimerId = null;
    }
  }

  private readonly handleVisibilityChange = (): void => {
    if (typeof document === "undefined") return;
    this.isHidden = document.hidden;
    this.updateMasterSilence(false);
  };

  private readonly handleModalPause = (ev: Event): void => {
    const paused = Boolean((ev as CustomEvent<{ paused?: boolean }>).detail?.paused);
    if (paused === this.isModalPaused) return;
    this.isModalPaused = paused;
    this.updateMasterSilence(false);
  };

  public dispose(): void {
    if (this.isDisposed) return;
    this.isDisposed = true;
    this.enabled = false;
    this.clearPingTimer();

    if (typeof document !== "undefined") {
      document.removeEventListener("visibilitychange", this.handleVisibilityChange);
    }
    if (typeof window !== "undefined") {
      window.removeEventListener("tvt:pause-bg-webgl", this.handleModalPause);
    }

    try {
      this.droneOscA?.stop();
      this.droneOscB?.stop();
      this.swellLfo?.stop();
      this.ventSource?.stop();
    } catch {
      // Ignore already-stopped nodes
    }

    if (this.ctx && typeof this.ctx.close === "function") {
      void this.ctx.close().catch(() => {});
    }

    this.ctx = null;
    this.masterGain = null;
    this.droneGain = null;
    this.ventGain = null;
    this.pingBusGain = null;
    this.droneOscA = null;
    this.droneOscB = null;
    this.swellLfo = null;
    this.ventSource = null;
  }
}
