import type {
  NeuroActivityPhaseId,
  NeuroLivingKinematics,
} from './neuroActivityDirector';

export type NeuroAudioContextLike = AudioContext;

export interface NeuroAudioFoleyOptions {
  readonly audioContextFactory?: () => NeuroAudioContextLike | null;
  readonly bindWindowEvents?: boolean;
}

export interface NeuroAudioStateSnapshot {
  readonly enabled: boolean;
  readonly silenced: boolean;
  readonly contextCreated: boolean;
  readonly isAvailable: boolean;
  readonly docsPaused: boolean;
  readonly modalPaused: boolean;
  readonly tabHidden: boolean;
  readonly activeSpikesTriggered: number;
  readonly activeTransitionsTriggered: number;
}

function defaultCreateAudioContext(): NeuroAudioContextLike | null {
  if (typeof window === 'undefined') return null;
  const win = window as unknown as {
    AudioContext?: typeof AudioContext;
    webkitAudioContext?: typeof AudioContext;
  };
  const Ctor = win.AudioContext ?? win.webkitAudioContext;
  if (typeof Ctor !== 'function') return null;
  try {
    return new Ctor();
  } catch {
    return null;
  }
}

/**
 * Wave 19E Opt-In Procedural Web Audio Cortical BCI Foley Synthesizer.
 *
 * Strictly muted by default (Sound: OFF / Am Thanh: TAT): creates ZERO AudioContext
 * until the user explicitly opts in via setEnabled(true) or toggle().
 *
 * Synthesizes 100% procedural Web Audio API soundscapes (zero external files, $0, CSP-safe):
 * 1. Quiet Faraday-shielded cleanroom neuro-lab bed (bandpass noise + soft 54/108 Hz room hum)
 * 2. Crisp extracellular micro-pipette / action-potential spike pops modulated by firing rate (Hz)
 * 3. Smooth harmonic Kalman velocity-decode resonance tracking kalmanFocusGain
 * 4. Precision bionic prosthetic micro-servo & 12ms emerald intent-lock chimes on phase transitions
 *
 * Immediately auto-silences on tvt:pause-bg-webgl, document.hidden, Docs drawer open, or dispose().
 */
export class NeuroAudioFoley {
  private readonly audioContextFactory: () => NeuroAudioContextLike | null;
  private readonly bindWindowEvents: boolean;

  private ctx: NeuroAudioContextLike | null = null;
  private masterGain: GainNode | null = null;
  private bedGain: GainNode | null = null;
  private kalmanGain: GainNode | null = null;
  private kalmanFilter: BiquadFilterNode | null = null;
  private kalmanOscA: OscillatorNode | null = null;
  private kalmanOscB: OscillatorNode | null = null;
  private roomHumOsc: OscillatorNode | null = null;
  private cleanroomNoiseSource: AudioBufferSourceNode | null = null;

  private enabled = false;
  private isAvailable = true;
  private isDisposed = false;
  private docsPaused = false;
  private modalPaused = false;
  private tabHidden = false;
  private eventsAttached = false;

  private spikeAccumSec = 0;
  private spikeSeq = 0;
  private activeSpikesTriggered = 0;
  private activeTransitionsTriggered = 0;

  public constructor(options: NeuroAudioFoleyOptions = {}) {
    this.audioContextFactory = options.audioContextFactory ?? defaultCreateAudioContext;
    this.bindWindowEvents = options.bindWindowEvents ?? true;

    if (typeof document !== 'undefined') {
      this.tabHidden = Boolean(document.hidden);
    }
    if (this.bindWindowEvents) {
      this.attachLifecycleListeners();
    }
  }

  public isEnabled(): boolean {
    return this.enabled;
  }

  public isSilenced(): boolean {
    return (
      !this.enabled ||
      this.isDisposed ||
      this.docsPaused ||
      this.modalPaused ||
      this.tabHidden ||
      !this.ctx
    );
  }

  public getSnapshot(): NeuroAudioStateSnapshot {
    return {
      enabled: this.enabled,
      silenced: this.isSilenced(),
      contextCreated: this.ctx !== null,
      isAvailable: this.isAvailable,
      docsPaused: this.docsPaused,
      modalPaused: this.modalPaused,
      tabHidden: this.tabHidden,
      activeSpikesTriggered: this.activeSpikesTriggered,
      activeTransitionsTriggered: this.activeTransitionsTriggered,
    };
  }

  public toggle(): boolean {
    return this.setEnabled(!this.enabled);
  }

  public setEnabled(nextEnabled: boolean): boolean {
    if (this.isDisposed) {
      this.enabled = false;
      return false;
    }

    if (!nextEnabled) {
      this.enabled = false;
      this.applySilenceState(true);
      return false;
    }

    if (!this.ensureAudioGraph()) {
      this.enabled = false;
      return false;
    }

    this.enabled = true;
    this.applySilenceState(false);
    return true;
  }

  public setDocsOpen(open: boolean): void {
    if (this.docsPaused === open) return;
    this.docsPaused = open;
    this.applySilenceState(this.isSilenced());
  }

  public setModalPaused(paused: boolean): void {
    if (this.modalPaused === paused) return;
    this.modalPaused = paused;
    this.applySilenceState(this.isSilenced());
  }

  /**
   * Modulates real-time harmonic Kalman resonance & schedules subtle extracellular spike pops.
   * Safe zero-cost no-op while muted or paused.
   */
  public updateTelemetry(kinematics: NeuroLivingKinematics, rawDtSec: number): void {
    if (this.isSilenced() || !this.ctx) return;

    const dt = Number.isFinite(rawDtSec) && rawDtSec > 0 ? Math.min(rawDtSec, 0.1) : 0;
    const now = this.ctx.currentTime;

    // 1. Modulate smooth harmonic Kalman velocity-decode resonance
    const focus = Math.max(0, Math.min(1, kinematics.kalmanFocusGain));
    const firingNorm = Math.max(0, Math.min(1, (kinematics.decodedFiringHz - 35) / 65));
    const baseHz = 210 + focus * 72 + firingNorm * 38;
    const harmonicFifthHz = baseHz * (1.498 + kinematics.closedLoopLockLevel * 0.002);

    this.kalmanOscA?.frequency.setTargetAtTime(baseHz, now, 0.08);
    this.kalmanOscB?.frequency.setTargetAtTime(harmonicFifthHz, now, 0.08);
    this.kalmanFilter?.frequency.setTargetAtTime(420 + focus * 980 + firingNorm * 320, now, 0.08);
    this.kalmanGain?.gain.setTargetAtTime(0.016 + focus * 0.022, now, 0.09);

    // 2. Schedule crisp micro-pipette / action-potential extracellular spike pops
    const popsPerSec = 1.8 + firingNorm * 5.2 + kinematics.spikeBurstDensity * 1.8;
    this.spikeAccumSec += dt;
    const interval = 1 / Math.max(1.2, Math.min(9.5, popsPerSec));
    if (this.spikeAccumSec >= interval) {
      this.spikeAccumSec %= interval;
      this.triggerSpikePop(firingNorm, kinematics.closedLoopLockLevel);
    }
  }

  /**
   * Synthesizes domain-authentic phase transition cues:
   * - spike_listen: electrode array calibration ping
   * - kalman_decode: narrowband state-space convergence sweep
   * - bionic_grasp: precision micro-servo prosthetic actuator sweep
   * - closed_loop: emerald 12ms intent-lock harmonic triad chime
   */
  public triggerPhaseTransition(phaseId: NeuroActivityPhaseId): void {
    if (this.isSilenced() || !this.ctx || !this.masterGain) return;

    this.activeTransitionsTriggered += 1;
    const ctx = this.ctx;
    const now = ctx.currentTime;

    if (phaseId === 'spike_listen') {
      this.scheduleToneBurst(880, 1174.66, 0.09, 0.042, 'sine', now);
      this.scheduleToneBurst(1174.66, 1318.5, 0.08, 0.03, 'sine', now + 0.075);
      return;
    }

    if (phaseId === 'kalman_decode') {
      this.scheduleToneBurst(310, 620, 0.2, 0.048, 'triangle', now);
      this.scheduleToneBurst(465, 930, 0.16, 0.026, 'sine', now + 0.05);
      return;
    }

    if (phaseId === 'bionic_grasp') {
      // Precision brushless bionic micro-servo whirr + soft tactile lock click
      this.scheduleServoSweep(now);
      this.scheduleToneBurst(660, 880, 0.07, 0.032, 'sine', now + 0.19);
      return;
    }

    // closed_loop: crystalline 12ms intent-lock clinical triad (C5-E5-G5)
    this.scheduleToneBurst(523.25, 523.25, 0.24, 0.038, 'sine', now);
    this.scheduleToneBurst(659.25, 659.25, 0.24, 0.034, 'sine', now + 0.045);
    this.scheduleToneBurst(783.99, 783.99, 0.28, 0.032, 'sine', now + 0.09);
  }

  /**
   * Subtle optical gimbal detent click when entering a new Guided Tour stop.
   */
  public triggerTourCue(stopOrder: number): void {
    if (this.isSilenced() || !this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;
    const pitch = 680 + ((stopOrder - 1) % 4) * 110;
    this.scheduleToneBurst(pitch, pitch * 1.18, 0.065, 0.028, 'sine', now);
  }

  public dispose(): void {
    if (this.isDisposed) return;
    this.isDisposed = true;
    this.enabled = false;
    this.detachLifecycleListeners();

    const safeStop = (node: { stop?: () => void; disconnect?: () => void } | null) => {
      if (!node) return;
      try {
        node.stop?.();
      } catch {
        // Already stopped
      }
      try {
        node.disconnect?.();
      } catch {
        // Already disconnected
      }
    };

    safeStop(this.cleanroomNoiseSource);
    safeStop(this.roomHumOsc);
    safeStop(this.kalmanOscA);
    safeStop(this.kalmanOscB);
    safeStop(this.kalmanFilter);
    safeStop(this.kalmanGain);
    safeStop(this.bedGain);
    safeStop(this.masterGain);

    this.cleanroomNoiseSource = null;
    this.roomHumOsc = null;
    this.kalmanOscA = null;
    this.kalmanOscB = null;
    this.kalmanFilter = null;
    this.kalmanGain = null;
    this.bedGain = null;
    this.masterGain = null;

    if (this.ctx) {
      try {
        void this.ctx.close();
      } catch {
        // Ignore close errors in mock/suspended contexts
      }
      this.ctx = null;
    }
  }

  private ensureAudioGraph(): boolean {
    if (this.ctx) return true;
    const created = this.audioContextFactory();
    if (!created) {
      this.isAvailable = false;
      return false;
    }

    try {
      this.ctx = created;
      const now = created.currentTime;

      const master = created.createGain();
      master.gain.setValueAtTime(0.0001, now);
      master.connect(created.destination);
      this.masterGain = master;

      // Layer 1: Quiet cleanroom neuro-lab bed (bandpass-filtered pink-like buffer + 54Hz room air hum)
      const bedGain = created.createGain();
      bedGain.gain.setValueAtTime(0.024, now);
      bedGain.connect(master);
      this.bedGain = bedGain;

      const sampleRate = created.sampleRate || 44100;
      const bufLen = Math.min(sampleRate * 2, 88200);
      const buf = created.createBuffer(1, bufLen, sampleRate);
      const data = buf.getChannelData(0);
      let b0 = 0;
      let b1 = 0;
      let state = 1337;
      for (let i = 0; i < bufLen; i += 1) {
        state = (state * 1664525 + 1013904223) >>> 0;
        const white = (state / 4294967295) * 2 - 1;
        b0 = 0.996 * b0 + white * 0.032;
        b1 = 0.965 * b1 + white * 0.064;
        data[i] = (b0 + b1) * 0.35;
      }

      const noiseSrc = created.createBufferSource();
      noiseSrc.buffer = buf;
      noiseSrc.loop = true;

      const bedFilter = created.createBiquadFilter();
      bedFilter.type = 'bandpass';
      bedFilter.frequency.setValueAtTime(240, now);
      bedFilter.Q.setValueAtTime(0.9, now);
      noiseSrc.connect(bedFilter);
      bedFilter.connect(bedGain);
      noiseSrc.start(now);
      this.cleanroomNoiseSource = noiseSrc;

      const humOsc = created.createOscillator();
      humOsc.type = 'sine';
      humOsc.frequency.setValueAtTime(54, now);
      const humGain = created.createGain();
      humGain.gain.setValueAtTime(0.18, now);
      humOsc.connect(humGain);
      humGain.connect(bedGain);
      humOsc.start(now);
      this.roomHumOsc = humOsc;

      // Layer 2: Smooth harmonic Kalman velocity-decode resonance
      const kalmanFilter = created.createBiquadFilter();
      kalmanFilter.type = 'lowpass';
      kalmanFilter.frequency.setValueAtTime(640, now);
      kalmanFilter.Q.setValueAtTime(1.4, now);

      const kalmanGain = created.createGain();
      kalmanGain.gain.setValueAtTime(0.018, now);
      kalmanFilter.connect(kalmanGain);
      kalmanGain.connect(master);

      const oscA = created.createOscillator();
      oscA.type = 'sine';
      oscA.frequency.setValueAtTime(220, now);
      oscA.connect(kalmanFilter);
      oscA.start(now);

      const oscB = created.createOscillator();
      oscB.type = 'triangle';
      oscB.frequency.setValueAtTime(330, now);
      const oscBGain = created.createGain();
      oscBGain.gain.setValueAtTime(0.35, now);
      oscB.connect(oscBGain);
      oscBGain.connect(kalmanFilter);
      oscB.start(now);

      this.kalmanFilter = kalmanFilter;
      this.kalmanGain = kalmanGain;
      this.kalmanOscA = oscA;
      this.kalmanOscB = oscB;
      return true;
    } catch {
      this.isAvailable = false;
      this.dispose();
      return false;
    }
  }

  private triggerSpikePop(firingNorm: number, lockLevel: number): void {
    if (!this.ctx || !this.masterGain) return;
    const ctx = this.ctx;
    const now = ctx.currentTime;
    this.spikeSeq = (this.spikeSeq + 1) % 16;
    this.activeSpikesTriggered += 1;

    // Crisp biphasic extracellular action-potential micro-pop (5.5ms resonant drop)
    const osc = ctx.createOscillator();
    const filter = ctx.createBiquadFilter();
    const env = ctx.createGain();

    const jitterRatio = 0.88 + ((this.spikeSeq * 37) % 10) * 0.03;
    const startHz = (1650 + firingNorm * 750) * jitterRatio;
    const endHz = Math.max(420, startHz * (0.42 + lockLevel * 0.14));

    osc.type = 'triangle';
    osc.frequency.setValueAtTime(startHz, now);
    osc.frequency.exponentialRampToValueAtTime(endHz, now + 0.0065);

    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(startHz * 0.82, now);
    filter.Q.setValueAtTime(2.6, now);

    const peakGain = 0.022 + firingNorm * 0.016;
    env.gain.setValueAtTime(0.0001, now);
    env.gain.linearRampToValueAtTime(peakGain, now + 0.0012);
    env.gain.exponentialRampToValueAtTime(0.0001, now + 0.0075);

    osc.connect(filter);
    filter.connect(env);
    env.connect(this.masterGain);

    osc.start(now);
    osc.stop(now + 0.009);
  }

  private scheduleServoSweep(startTime: number): void {
    if (!this.ctx || !this.masterGain) return;
    const ctx = this.ctx;

    const osc = ctx.createOscillator();
    const filter = ctx.createBiquadFilter();
    const env = ctx.createGain();

    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(380, startTime);
    osc.frequency.exponentialRampToValueAtTime(640, startTime + 0.11);
    osc.frequency.exponentialRampToValueAtTime(490, startTime + 0.21);

    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(920, startTime);
    filter.Q.setValueAtTime(4.2, startTime);

    env.gain.setValueAtTime(0.0001, startTime);
    env.gain.linearRampToValueAtTime(0.032, startTime + 0.025);
    env.gain.setValueAtTime(0.026, startTime + 0.14);
    env.gain.exponentialRampToValueAtTime(0.0001, startTime + 0.22);

    osc.connect(filter);
    filter.connect(env);
    env.connect(this.masterGain);

    osc.start(startTime);
    osc.stop(startTime + 0.23);
  }

  private scheduleToneBurst(
    startHz: number,
    endHz: number,
    durationSec: number,
    peakGain: number,
    waveType: OscillatorType,
    startTime: number,
  ): void {
    if (!this.ctx || !this.masterGain) return;
    const ctx = this.ctx;

    const osc = ctx.createOscillator();
    const env = ctx.createGain();

    osc.type = waveType;
    osc.frequency.setValueAtTime(startHz, startTime);
    if (Math.abs(endHz - startHz) > 0.5) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(40, endHz), startTime + durationSec);
    }

    env.gain.setValueAtTime(0.0001, startTime);
    env.gain.linearRampToValueAtTime(peakGain, startTime + Math.min(0.014, durationSec * 0.25));
    env.gain.exponentialRampToValueAtTime(0.0001, startTime + durationSec);

    osc.connect(env);
    env.connect(this.masterGain);

    osc.start(startTime);
    osc.stop(startTime + durationSec + 0.01);
  }

  private applySilenceState(shouldSilence: boolean): void {
    if (!this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;
    try {
      if (shouldSilence) {
        this.masterGain.gain.cancelScheduledValues(now);
        this.masterGain.gain.setTargetAtTime(0.0001, now, 0.02);
        if (this.ctx.state === 'running') {
          void this.ctx.suspend();
        }
      } else {
        if (this.ctx.state === 'suspended') {
          void this.ctx.resume();
        }
        this.masterGain.gain.cancelScheduledValues(now);
        this.masterGain.gain.setTargetAtTime(0.55, now, 0.04);
      }
    } catch {
      // Safe fallback on mocked/closed AudioContext
    }
  }

  private readonly handleModalPauseEvent = (ev: Event): void => {
    const paused = Boolean((ev as CustomEvent<{ paused?: boolean }>).detail?.paused);
    this.setModalPaused(paused);
  };

  private readonly handleVisibilityChange = (): void => {
    if (typeof document === 'undefined') return;
    this.tabHidden = Boolean(document.hidden);
    this.applySilenceState(this.isSilenced());
  };

  private attachLifecycleListeners(): void {
    if (this.eventsAttached) return;
    this.eventsAttached = true;
    if (typeof window !== 'undefined') {
      window.addEventListener('tvt:pause-bg-webgl', this.handleModalPauseEvent);
    }
    if (typeof document !== 'undefined') {
      document.addEventListener('visibilitychange', this.handleVisibilityChange);
    }
  }

  private detachLifecycleListeners(): void {
    if (!this.eventsAttached) return;
    this.eventsAttached = false;
    if (typeof window !== 'undefined') {
      window.removeEventListener('tvt:pause-bg-webgl', this.handleModalPauseEvent);
    }
    if (typeof document !== 'undefined') {
      document.removeEventListener('visibilitychange', this.handleVisibilityChange);
    }
  }
}
