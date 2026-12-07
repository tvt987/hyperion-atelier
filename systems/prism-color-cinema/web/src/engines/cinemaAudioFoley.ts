import { CinemaActivityPhaseId } from "./cinemaActivityDirector";

export type TrackballWheelTone = "lift" | "gamma" | "gain" | "wipe";

type AudioContextCtor = typeof AudioContext;

function resolveAudioContextCtor(): AudioContextCtor | null {
  if (typeof window === "undefined") return null;
  const win = window as unknown as {
    AudioContext?: AudioContextCtor;
    webkitAudioContext?: AudioContextCtor;
  };
  return win.AudioContext ?? win.webkitAudioContext ?? null;
}

export interface CinemaAudioFoleyState {
  readonly enabled: boolean;
  readonly supported: boolean;
  readonly contextCreated: boolean;
  readonly silenced: boolean;
  readonly pauseReasons: {
    readonly documentHidden: boolean;
    readonly modalPaused: boolean;
    readonly docsOpen: boolean;
  };
}

/**
 * Opt-in procedural Web Audio API Hollywood Digital Intermediate (DI) Theater Foley.
 * - Muted by default: creates ZERO AudioContext until the user explicitly toggles Sound ON.
 * - Zero external audio assets / zero CDN calls ($0, strict CSP safe).
 * - Synthesizes:
 *   1. Quiet acoustically treated DI darkroom room-tone + subtle 24fps laser projector whirr.
 *   2. Machined precision trackball / ring detent ticks during grading console adjustments.
 *   3. Warm Dolby Vision HDR lock harmonic chimes on choreography phase transitions.
 * - Auto-silences immediately on tvt:pause-bg-webgl, document.hidden, Docs drawer open, or dispose().
 */
export class CinemaAudioFoley {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private bedGain: GainNode | null = null;
  private bedNoiseSource: AudioBufferSourceNode | null = null;
  private projOscA: OscillatorNode | null = null;
  private projOscB: OscillatorNode | null = null;
  private projLfo: OscillatorNode | null = null;

  private enabled = false;
  private disposed = false;
  private isDocumentHidden = false;
  private isModalPaused = false;
  private isDocsOpen = false;
  private listenersAttached = false;
  private lastDetentMs = 0;

  public constructor() {
    if (typeof document !== "undefined") {
      this.isDocumentHidden = document.hidden;
    }
  }

  public isSupported(): boolean {
    return resolveAudioContextCtor() !== null;
  }

  public isEnabled(): boolean {
    return this.enabled;
  }

  public hasAudioContext(): boolean {
    return this.ctx !== null;
  }

  public isSilenced(): boolean {
    return (
      !this.enabled ||
      this.disposed ||
      this.isDocumentHidden ||
      this.isModalPaused ||
      this.isDocsOpen
    );
  }

  public getState(): CinemaAudioFoleyState {
    return {
      enabled: this.enabled,
      supported: this.isSupported(),
      contextCreated: this.ctx !== null,
      silenced: this.isSilenced(),
      pauseReasons: {
        documentHidden: this.isDocumentHidden,
        modalPaused: this.isModalPaused,
        docsOpen: this.isDocsOpen,
      },
    };
  }

  public setEnabled(next: boolean): boolean {
    if (this.disposed) return false;
    if (!next) {
      this.enabled = false;
      this.applyMuteEnvelope(true);
      return false;
    }

    if (!this.isSupported()) {
      this.enabled = false;
      return false;
    }

    const ready = this.ensureGraph();
    if (!ready) {
      this.enabled = false;
      return false;
    }

    this.enabled = true;
    this.attachLifecycleListeners();
    this.applyMuteEnvelope(this.isSilenced());
    if (!this.isSilenced()) {
      this.playWarmEngageCue();
    }
    return true;
  }

  public toggle(): boolean {
    return this.setEnabled(!this.enabled);
  }

  public setDocsOpen(open: boolean): void {
    if (this.isDocsOpen === open) return;
    this.isDocsOpen = open;
    this.applyMuteEnvelope(this.isSilenced());
  }

  public setModalPaused(paused: boolean): void {
    if (this.isModalPaused === paused) return;
    this.isModalPaused = paused;
    this.applyMuteEnvelope(this.isSilenced());
  }

  /** Precision machined rotary encoder / trackball detent tick (rate-limited for slider drags). */
  public playTrackballDetent(wheel: TrackballWheelTone = "gamma", intensity = 1.0): void {
    if (this.isSilenced() || !this.ctx || !this.masterGain) return;
    const nowPerf = typeof performance !== "undefined" ? performance.now() : Date.now();
    if (nowPerf - this.lastDetentMs < 44) return;
    this.lastDetentMs = nowPerf;

    const ctx = this.ctx;
    const t0 = ctx.currentTime;
    const amp = Math.max(0.25, Math.min(1.0, intensity)) * 0.065;

    const baseHz =
      wheel === "lift" ? 1320 : wheel === "gamma" ? 1680 : wheel === "gain" ? 2040 : 1480;

    const osc = ctx.createOscillator();
    const filter = ctx.createBiquadFilter();
    const env = ctx.createGain();

    osc.type = "triangle";
    osc.frequency.setValueAtTime(baseHz, t0);
    osc.frequency.exponentialRampToValueAtTime(baseHz * 0.42, t0 + 0.022);

    filter.type = "bandpass";
    filter.frequency.setValueAtTime(baseHz * 1.15, t0);
    filter.Q.setValueAtTime(3.2, t0);

    env.gain.setValueAtTime(0.0001, t0);
    env.gain.linearRampToValueAtTime(amp, t0 + 0.0025);
    env.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.026);

    osc.connect(filter);
    filter.connect(env);
    env.connect(this.masterGain);

    osc.start(t0);
    osc.stop(t0 + 0.032);
    osc.onended = () => {
      osc.disconnect();
      filter.disconnect();
      env.disconnect();
    };
  }

  /** Domain-authentic harmonic cues for the 4 DI Choreography Phases (including Dolby Vision HDR Lock). */
  public playPhaseChime(phase: CinemaActivityPhaseId): void {
    if (this.isSilenced() || !this.ctx || !this.masterGain) return;
    const ctx = this.ctx;
    const t0 = ctx.currentTime;

    if (phase === "master-lock") {
      // Warm Dolby Vision HDR Lock harmonic major-ninth swell (C4 + G4 + D5 + E5)
      const freqs = [261.63, 392.0, 587.33, 659.25];
      const lp = ctx.createBiquadFilter();
      lp.type = "lowpass";
      lp.frequency.setValueAtTime(1650, t0);
      lp.frequency.exponentialRampToValueAtTime(680, t0 + 0.95);
      lp.connect(this.masterGain);

      freqs.forEach((hz, idx) => {
        const osc = ctx.createOscillator();
        const env = ctx.createGain();
        const delay = idx * 0.045;
        osc.type = idx < 2 ? "sine" : "triangle";
        osc.frequency.setValueAtTime(hz, t0 + delay);
        const peak = idx === 0 ? 0.055 : 0.034;
        env.gain.setValueAtTime(0.0001, t0 + delay);
        env.gain.linearRampToValueAtTime(peak, t0 + delay + 0.05);
        env.gain.exponentialRampToValueAtTime(0.0001, t0 + delay + 0.92);
        osc.connect(env);
        env.connect(lp);
        osc.start(t0 + delay);
        osc.stop(t0 + delay + 0.98);
        osc.onended = () => {
          osc.disconnect();
          env.disconnect();
          if (idx === freqs.length - 1) {
            lp.disconnect();
          }
        };
      });
      return;
    }

    const chordMap: Record<Exclude<CinemaActivityPhaseId, "master-lock">, readonly number[]> = {
      "log-ingest": [329.63, 493.88],
      "gamut-probe": [440.0, 659.25],
      "color-grade": [293.66, 440.0, 587.33],
    };
    const notes = chordMap[phase];
    notes.forEach((hz, idx) => {
      const osc = ctx.createOscillator();
      const env = ctx.createGain();
      const start = t0 + idx * 0.055;
      osc.type = "sine";
      osc.frequency.setValueAtTime(hz, start);
      env.gain.setValueAtTime(0.0001, start);
      env.gain.linearRampToValueAtTime(0.036, start + 0.025);
      env.gain.exponentialRampToValueAtTime(0.0001, start + 0.42);
      osc.connect(env);
      env.connect(this.masterGain!);
      osc.start(start);
      osc.stop(start + 0.46);
      osc.onended = () => {
        osc.disconnect();
        env.disconnect();
      };
    });
  }

  /** Subtle optical dolly glide cue when advancing guided tour stops. */
  public playTourStepCue(stopIndex: number): void {
    if (this.isSilenced() || !this.ctx || !this.masterGain) return;
    const ctx = this.ctx;
    const t0 = ctx.currentTime;
    const pentatonic = [392.0, 440.0, 523.25, 587.33];
    const hz = pentatonic[Math.abs(stopIndex) % pentatonic.length];

    const osc = ctx.createOscillator();
    const env = ctx.createGain();
    osc.type = "sine";
    osc.frequency.setValueAtTime(hz, t0);
    osc.frequency.exponentialRampToValueAtTime(hz * 1.008, t0 + 0.24);

    env.gain.setValueAtTime(0.0001, t0);
    env.gain.linearRampToValueAtTime(0.032, t0 + 0.03);
    env.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.34);

    osc.connect(env);
    env.connect(this.masterGain);
    osc.start(t0);
    osc.stop(t0 + 0.38);
    osc.onended = () => {
      osc.disconnect();
      env.disconnect();
    };
  }

  private playWarmEngageCue(): void {
    if (!this.ctx || !this.masterGain) return;
    const ctx = this.ctx;
    const t0 = ctx.currentTime;
    [329.63, 493.88].forEach((hz, i) => {
      const osc = ctx.createOscillator();
      const env = ctx.createGain();
      const st = t0 + i * 0.04;
      osc.type = "sine";
      osc.frequency.setValueAtTime(hz, st);
      env.gain.setValueAtTime(0.0001, st);
      env.gain.linearRampToValueAtTime(0.028, st + 0.025);
      env.gain.exponentialRampToValueAtTime(0.0001, st + 0.32);
      osc.connect(env);
      env.connect(this.masterGain!);
      osc.start(st);
      osc.stop(st + 0.36);
      osc.onended = () => {
        osc.disconnect();
        env.disconnect();
      };
    });
  }

  private ensureGraph(): boolean {
    if (this.ctx) return true;
    const Ctor = resolveAudioContextCtor();
    if (!Ctor) return false;

    try {
      const ctx = new Ctor();
      const masterGain = ctx.createGain();
      masterGain.gain.setValueAtTime(0.0, ctx.currentTime);
      masterGain.connect(ctx.destination);

      const bedGain = ctx.createGain();
      bedGain.gain.setValueAtTime(0.55, ctx.currentTime);
      bedGain.connect(masterGain);

      // 1. Quiet acoustically treated DI darkroom room-tone (brownian/pink-shaped loop buffer)
      const sampleRate = ctx.sampleRate || 44100;
      const frameCount = Math.floor(sampleRate * 2.0);
      const noiseBuf = ctx.createBuffer(1, frameCount, sampleRate);
      const chData = noiseBuf.getChannelData(0);
      let lastOut = 0;
      let state = 133742;
      for (let i = 0; i < frameCount; i++) {
        state = (state * 1664525 + 1013904223) >>> 0;
        const white = (state / 0xffffffff) * 2 - 1;
        lastOut = (lastOut + 0.028 * white) / 1.028;
        chData[i] = lastOut * 2.4;
      }

      const noiseSrc = ctx.createBufferSource();
      noiseSrc.buffer = noiseBuf;
      noiseSrc.loop = true;

      const roomLowpass = ctx.createBiquadFilter();
      roomLowpass.type = "lowpass";
      roomLowpass.frequency.setValueAtTime(145, ctx.currentTime);
      roomLowpass.Q.setValueAtTime(0.7, ctx.currentTime);

      const roomGain = ctx.createGain();
      roomGain.gain.setValueAtTime(0.055, ctx.currentTime);

      noiseSrc.connect(roomLowpass);
      roomLowpass.connect(roomGain);
      roomGain.connect(bedGain);

      // Secondary airy projection booth HVAC / dual-laser blower sheen
      const blowerFilter = ctx.createBiquadFilter();
      blowerFilter.type = "bandpass";
      blowerFilter.frequency.setValueAtTime(340, ctx.currentTime);
      blowerFilter.Q.setValueAtTime(2.2, ctx.currentTime);

      const blowerGain = ctx.createGain();
      blowerGain.gain.setValueAtTime(0.018, ctx.currentTime);

      noiseSrc.connect(blowerFilter);
      blowerFilter.connect(blowerGain);
      blowerGain.connect(bedGain);
      noiseSrc.start();

      // 2. Subtle 24fps Laser Projector Optical Gate Whirr (48Hz + 72Hz + 24Hz amplitude shimmer)
      const projOscA = ctx.createOscillator();
      projOscA.type = "sine";
      projOscA.frequency.setValueAtTime(48, ctx.currentTime);

      const projOscB = ctx.createOscillator();
      projOscB.type = "triangle";
      projOscB.frequency.setValueAtTime(72, ctx.currentTime);

      const projFilter = ctx.createBiquadFilter();
      projFilter.type = "lowpass";
      projFilter.frequency.setValueAtTime(160, ctx.currentTime);

      const projGain = ctx.createGain();
      projGain.gain.setValueAtTime(0.014, ctx.currentTime);

      const projLfo = ctx.createOscillator();
      projLfo.type = "sine";
      projLfo.frequency.setValueAtTime(24, ctx.currentTime);

      const projLfoDepth = ctx.createGain();
      projLfoDepth.gain.setValueAtTime(0.004, ctx.currentTime);

      projLfo.connect(projLfoDepth);
      projLfoDepth.connect(projGain.gain);

      projOscA.connect(projFilter);
      projOscB.connect(projFilter);
      projFilter.connect(projGain);
      projGain.connect(bedGain);

      projOscA.start();
      projOscB.start();
      projLfo.start();

      this.ctx = ctx;
      this.masterGain = masterGain;
      this.bedGain = bedGain;
      this.bedNoiseSource = noiseSrc;
      this.projOscA = projOscA;
      this.projOscB = projOscB;
      this.projLfo = projLfo;
      return true;
    } catch {
      return false;
    }
  }

  private applyMuteEnvelope(silent: boolean): void {
    if (!this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;
    try {
      this.masterGain.gain.cancelScheduledValues(now);
      if (silent) {
        this.masterGain.gain.setTargetAtTime(0.0, now, 0.025);
        if (this.ctx.state === "running" && typeof this.ctx.suspend === "function") {
          void this.ctx.suspend().catch(() => {});
        }
      } else {
        if (this.ctx.state === "suspended" && typeof this.ctx.resume === "function") {
          void this.ctx.resume().catch(() => {});
        }
        this.masterGain.gain.setTargetAtTime(0.85, now, 0.06);
      }
    } catch {
      // Defensive guard against closed AudioContext states
    }
  }

  private readonly handleVisibilityChange = (): void => {
    if (typeof document === "undefined") return;
    this.isDocumentHidden = document.hidden;
    this.applyMuteEnvelope(this.isSilenced());
  };

  private readonly handleModalPause = (ev: Event): void => {
    const paused = Boolean((ev as CustomEvent<{ paused?: boolean }>).detail?.paused);
    this.isModalPaused = paused;
    this.applyMuteEnvelope(this.isSilenced());
  };

  private attachLifecycleListeners(): void {
    if (this.listenersAttached) return;
    this.listenersAttached = true;
    if (typeof document !== "undefined") {
      this.isDocumentHidden = document.hidden;
      document.addEventListener("visibilitychange", this.handleVisibilityChange);
    }
    if (typeof window !== "undefined") {
      window.addEventListener("tvt:pause-bg-webgl", this.handleModalPause);
    }
  }

  private detachLifecycleListeners(): void {
    if (!this.listenersAttached) return;
    this.listenersAttached = false;
    if (typeof document !== "undefined") {
      document.removeEventListener("visibilitychange", this.handleVisibilityChange);
    }
    if (typeof window !== "undefined") {
      window.removeEventListener("tvt:pause-bg-webgl", this.handleModalPause);
    }
  }

  public dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.enabled = false;
    this.detachLifecycleListeners();

    try {
      this.bedNoiseSource?.stop();
      this.projOscA?.stop();
      this.projOscB?.stop();
      this.projLfo?.stop();
    } catch {
      // Already stopped
    }
    this.bedNoiseSource?.disconnect();
    this.projOscA?.disconnect();
    this.projOscB?.disconnect();
    this.projLfo?.disconnect();
    this.bedGain?.disconnect();
    this.masterGain?.disconnect();

    if (this.ctx && typeof this.ctx.close === "function") {
      void this.ctx.close().catch(() => {});
    }

    this.bedNoiseSource = null;
    this.projOscA = null;
    this.projOscB = null;
    this.projLfo = null;
    this.bedGain = null;
    this.masterGain = null;
    this.ctx = null;
  }
}
