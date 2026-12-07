/**
 * Synapse Robotics IK — Wave 19E Opt-In Procedural Web Audio Cleanroom Cobot Foley
 *
 * Strictly opt-in (muted by default; zero AudioContext allocated until user click).
 * Synthesizes 100% procedural, CSP-safe ($0 external assets) 6-DOF cleanroom cobot audio:
 *   - ISO-Class-4 HEPA laminar airflow bed (bandpass/lowpass filtered procedural noise)
 *   - Harmonic-drive servo motor pitch glide modulated by joint angular velocity
 *   - Vacuum gripper solenoid & optical-gate conveyor indexing clicks
 *   - ISO-15066 collaborative safety-zone & choreography phase transition chimes
 *
 * Auto-silences immediately on `tvt:pause-bg-webgl`, `document.hidden`,
 * Docs drawer open, or `dispose()`, with safe no-op fallback when Web Audio is absent.
 */

import type { RoboticsActivityPhaseId } from './roboticsActivityDirector';

export interface CobotAudioTelemetry {
  readonly angularVelocityDegPerSec: number;
  readonly cobotSpeedScale: number;
  readonly torqueUtilPct: number;
  readonly conveyorSpeed: number;
  readonly phaseId: RoboticsActivityPhaseId;
}

export interface RoboticsAudioFoleyOptions {
  readonly audioContextFactory?: () => AudioContext | null;
  readonly attachLifecycleListeners?: boolean;
}

interface WebkitWindow {
  AudioContext?: typeof AudioContext;
  webkitAudioContext?: typeof AudioContext;
}

function defaultCreateAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  const win = window as unknown as WebkitWindow;
  const Ctor = win.AudioContext ?? win.webkitAudioContext;
  if (typeof Ctor !== 'function') return null;
  try {
    return new Ctor();
  } catch {
    return null;
  }
}

export function isWebAudioAvailable(): boolean {
  if (typeof window === 'undefined') return false;
  const win = window as unknown as WebkitWindow;
  return typeof win.AudioContext === 'function' || typeof win.webkitAudioContext === 'function';
}

export class RoboticsAudioFoley {
  private readonly contextFactory: () => AudioContext | null;
  private readonly listenersAttached: boolean;

  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private airflowSource: AudioBufferSourceNode | null = null;
  private airflowGain: GainNode | null = null;
  private servoPrimaryOsc: OscillatorNode | null = null;
  private servoHarmonicOsc: OscillatorNode | null = null;
  private servoFilter: BiquadFilterNode | null = null;
  private servoGain: GainNode | null = null;
  private noiseBuffer: AudioBuffer | null = null;

  private enabled = false;
  private externallyPaused = false;
  private modalPaused = false;
  private tabHidden = false;
  private disposed = false;
  private lastGripperClickMs = 0;
  private lastConveyorTickMs = 0;

  public constructor(options: RoboticsAudioFoleyOptions = {}) {
    this.contextFactory = options.audioContextFactory ?? defaultCreateAudioContext;
    this.tabHidden = typeof document !== 'undefined' ? Boolean(document.hidden) : false;

    const shouldAttach = options.attachLifecycleListeners ?? true;
    if (shouldAttach && typeof window !== 'undefined' && typeof document !== 'undefined') {
      document.addEventListener('visibilitychange', this.handleVisibilityChange);
      window.addEventListener('tvt:pause-bg-webgl', this.handlePauseBgWebgl);
      this.listenersAttached = true;
    } else {
      this.listenersAttached = false;
    }
  }

  public isEnabled(): boolean {
    return this.enabled;
  }

  public isContextCreated(): boolean {
    return this.ctx !== null;
  }

  public isSilenced(): boolean {
    return (
      this.disposed ||
      !this.enabled ||
      this.externallyPaused ||
      this.modalPaused ||
      this.tabHidden
    );
  }

  public setEnabled(nextEnabled: boolean): boolean {
    if (this.disposed) return false;
    if (!nextEnabled) {
      this.enabled = false;
      this.applySilenceState();
      return false;
    }

    if (!this.ctx) {
      const created = this.contextFactory();
      if (!created) {
        this.enabled = false;
        return false;
      }
      this.ctx = created;
      this.buildAudioGraph(created);
    }

    this.enabled = true;
    this.applySilenceState();
    return true;
  }

  public toggle(): boolean {
    return this.setEnabled(!this.enabled);
  }

  public setExternallyPaused(paused: boolean): void {
    if (this.externallyPaused === paused) return;
    this.externallyPaused = paused;
    this.applySilenceState();
  }

  public updateTelemetry(telemetry: CobotAudioTelemetry): void {
    if (this.isSilenced() || !this.ctx || !this.servoPrimaryOsc || !this.servoHarmonicOsc) {
      return;
    }
    const now = this.ctx.currentTime;
    const clampedVel = Math.max(0, Math.min(180, telemetry.angularVelocityDegPerSec));
    const speedNorm = Math.max(0, Math.min(1.4, telemetry.cobotSpeedScale));
    const utilNorm = Math.max(0, Math.min(1, telemetry.torqueUtilPct / 100));

    // Harmonic-drive servo whine pitch glide: 112 Hz idle -> ~380 Hz rapid slew
    const baseHz = 112 + clampedVel * 1.35 + speedNorm * 28 + utilNorm * 26;
    const harmonicHz = baseHz * 2.015;
    const filterCutoff = 760 + clampedVel * 8.2 + utilNorm * 420;
    const servoLevel = 0.006 + Math.min(1, clampedVel / 95) * 0.028 + utilNorm * 0.008;

    this.servoPrimaryOsc.frequency.setTargetAtTime(baseHz, now, 0.06);
    this.servoHarmonicOsc.frequency.setTargetAtTime(harmonicHz, now, 0.06);
    if (this.servoFilter) {
      this.servoFilter.frequency.setTargetAtTime(filterCutoff, now, 0.07);
    }
    if (this.servoGain) {
      const guardScale = telemetry.phaseId === 'iso_safe_guard' ? 0.55 : 1.0;
      this.servoGain.gain.setTargetAtTime(servoLevel * guardScale, now, 0.08);
    }
    if (this.airflowGain) {
      const airflowTarget = 0.02 + Math.min(0.012, telemetry.conveyorSpeed * 0.04);
      this.airflowGain.gain.setTargetAtTime(airflowTarget, now, 0.14);
    }
  }

  /** Crisp pneumatic vacuum gripper actuation click + subtle release hiss. */
  public triggerGripperClick(closing: boolean): void {
    if (this.isSilenced() || !this.ctx || !this.masterGain) return;
    const nowMs = typeof performance !== 'undefined' ? performance.now() : Date.now();
    if (nowMs - this.lastGripperClickMs < 140) return;
    this.lastGripperClickMs = nowMs;

    const now = this.ctx.currentTime;

    // 1. Precision mechanical solenoid impulse
    const osc = this.ctx.createOscillator();
    const clickGain = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(closing ? 1680 : 1240, now);
    osc.frequency.exponentialRampToValueAtTime(closing ? 460 : 620, now + 0.038);

    clickGain.gain.setValueAtTime(0.0001, now);
    clickGain.gain.linearRampToValueAtTime(0.075, now + 0.004);
    clickGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.045);

    osc.connect(clickGain);
    clickGain.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.05);

    // 2. Micro pneumatic vacuum hiss burst
    if (this.noiseBuffer) {
      const burst = this.ctx.createBufferSource();
      burst.buffer = this.noiseBuffer;
      const hp = this.ctx.createBiquadFilter();
      hp.type = 'bandpass';
      hp.frequency.setValueAtTime(closing ? 2600 : 3200, now);
      hp.Q.setValueAtTime(1.6, now);
      const hissGain = this.ctx.createGain();
      hissGain.gain.setValueAtTime(0.0001, now);
      hissGain.gain.linearRampToValueAtTime(0.032, now + 0.006);
      hissGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.055);

      burst.connect(hp);
      hp.connect(hissGain);
      hissGain.connect(this.masterGain);
      burst.start(now, 0, 0.06);
    }
  }

  /** Subtle optical metrology gate indexing tick as wafer aligns on conveyor. */
  public triggerConveyorTick(): void {
    if (this.isSilenced() || !this.ctx || !this.masterGain) return;
    const nowMs = typeof performance !== 'undefined' ? performance.now() : Date.now();
    if (nowMs - this.lastConveyorTickMs < 240) return;
    this.lastConveyorTickMs = nowMs;

    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(1180, now);
    osc.frequency.exponentialRampToValueAtTime(840, now + 0.024);

    g.gain.setValueAtTime(0.0001, now);
    g.gain.linearRampToValueAtTime(0.038, now + 0.003);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.028);

    osc.connect(g);
    g.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.032);
  }

  /**
   * ISO-15066 safety-zone & choreography phase transition chime.
   * Distinct tonal signature per cleanroom workcell stage.
   */
  public triggerPhaseChime(phaseId: RoboticsActivityPhaseId): void {
    if (this.isSilenced() || !this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;

    let notes: readonly number[];
    let spacingSec = 0.085;
    let noteDurSec = 0.16;
    let peakGain = 0.055;

    if (phaseId === 'iso_safe_guard') {
      // ISO-15066 collaborative safety curtain amber caution double-chime
      notes = [739.99, 554.37, 739.99];
      spacingSec = 0.11;
      noteDurSec = 0.18;
      peakGain = 0.065;
    } else if (phaseId === 'qc_pass') {
      // Zero-defect 0.02mm QC verification triad
      notes = [523.25, 659.25, 783.99, 1046.5];
      spacingSec = 0.075;
      noteDurSec = 0.22;
      peakGain = 0.055;
    } else if (phaseId === 'six_dof_pick') {
      // Precision servo lock confirmation
      notes = [587.33, 880.0];
      spacingSec = 0.08;
      noteDurSec = 0.15;
      peakGain = 0.05;
    } else {
      // Conveyor optical gate ready ping
      notes = [523.25, 659.25];
      spacingSec = 0.08;
      noteDurSec = 0.14;
      peakGain = 0.048;
    }

    for (let i = 0; i < notes.length; i++) {
      const start = now + i * spacingSec;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = phaseId === 'iso_safe_guard' ? 'triangle' : 'sine';
      osc.frequency.setValueAtTime(notes[i], start);

      gain.gain.setValueAtTime(0.0001, start);
      gain.gain.linearRampToValueAtTime(peakGain, start + 0.014);
      gain.gain.exponentialRampToValueAtTime(0.0001, start + noteDurSec);

      osc.connect(gain);
      gain.connect(this.masterGain);
      osc.start(start);
      osc.stop(start + noteDurSec + 0.02);
    }
  }

  public dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.enabled = false;

    if (this.listenersAttached && typeof window !== 'undefined' && typeof document !== 'undefined') {
      document.removeEventListener('visibilitychange', this.handleVisibilityChange);
      window.removeEventListener('tvt:pause-bg-webgl', this.handlePauseBgWebgl);
    }

    try {
      this.airflowSource?.stop();
    } catch {
      // Already stopped
    }
    try {
      this.servoPrimaryOsc?.stop();
    } catch {
      // Already stopped
    }
    try {
      this.servoHarmonicOsc?.stop();
    } catch {
      // Already stopped
    }

    this.airflowSource?.disconnect();
    this.airflowGain?.disconnect();
    this.servoPrimaryOsc?.disconnect();
    this.servoHarmonicOsc?.disconnect();
    this.servoFilter?.disconnect();
    this.servoGain?.disconnect();
    this.masterGain?.disconnect();

    const activeCtx = this.ctx;
    this.ctx = null;
    this.masterGain = null;
    this.airflowSource = null;
    this.airflowGain = null;
    this.servoPrimaryOsc = null;
    this.servoHarmonicOsc = null;
    this.servoFilter = null;
    this.servoGain = null;
    this.noiseBuffer = null;

    if (activeCtx && typeof activeCtx.close === 'function') {
      void Promise.resolve(activeCtx.close()).catch(() => {
        /* Ignore close errors on already-closed context */
      });
    }
  }

  private buildAudioGraph(ctx: AudioContext): void {
    const master = ctx.createGain();
    master.gain.setValueAtTime(0.0, ctx.currentTime);
    master.connect(ctx.destination);
    this.masterGain = master;

    // 1. Procedural 2-second pink-weighted noise buffer for HEPA laminar airflow + gripper hiss
    const sampleRate = Math.max(8000, ctx.sampleRate || 44100);
    const frameCount = Math.floor(sampleRate * 2.0);
    const buffer = ctx.createBuffer(1, frameCount, sampleRate);
    const channel = buffer.getChannelData(0);
    let b0 = 0;
    let b1 = 0;
    let b2 = 0;
    let seed = 0x51a9e7;
    for (let i = 0; i < frameCount; i++) {
      // Deterministic PRNG for cleanroom noise floor (zero Math.random nondeterminism)
      seed = (seed * 1664525 + 1013904223) >>> 0;
      const white = (seed / 0xffffffff) * 2 - 1;
      b0 = 0.997 * b0 + white * 0.029;
      b1 = 0.985 * b1 + white * 0.032;
      b2 = 0.950 * b2 + white * 0.048;
      channel[i] = Math.max(-1, Math.min(1, (b0 + b1 + b2 + white * 0.06) * 0.55));
    }
    this.noiseBuffer = buffer;

    const airflow = ctx.createBufferSource();
    airflow.buffer = buffer;
    airflow.loop = true;

    const airBandpass = ctx.createBiquadFilter();
    airBandpass.type = 'bandpass';
    airBandpass.frequency.setValueAtTime(410, ctx.currentTime);
    airBandpass.Q.setValueAtTime(0.85, ctx.currentTime);

    const airLowpass = ctx.createBiquadFilter();
    airLowpass.type = 'lowpass';
    airLowpass.frequency.setValueAtTime(1150, ctx.currentTime);

    const airGain = ctx.createGain();
    airGain.gain.setValueAtTime(0.022, ctx.currentTime);

    airflow.connect(airBandpass);
    airBandpass.connect(airLowpass);
    airLowpass.connect(airGain);
    airGain.connect(master);
    airflow.start();

    this.airflowSource = airflow;
    this.airflowGain = airGain;

    // 2. Dual-oscillator harmonic-drive 6-DOF servo bed
    const primary = ctx.createOscillator();
    primary.type = 'triangle';
    primary.frequency.setValueAtTime(132, ctx.currentTime);

    const harmonic = ctx.createOscillator();
    harmonic.type = 'sine';
    harmonic.frequency.setValueAtTime(266, ctx.currentTime);

    const harmonicTrim = ctx.createGain();
    harmonicTrim.gain.setValueAtTime(0.32, ctx.currentTime);

    const servoFilter = ctx.createBiquadFilter();
    servoFilter.type = 'lowpass';
    servoFilter.frequency.setValueAtTime(920, ctx.currentTime);
    servoFilter.Q.setValueAtTime(2.4, ctx.currentTime);

    const servoGain = ctx.createGain();
    servoGain.gain.setValueAtTime(0.008, ctx.currentTime);

    primary.connect(servoFilter);
    harmonic.connect(harmonicTrim);
    harmonicTrim.connect(servoFilter);
    servoFilter.connect(servoGain);
    servoGain.connect(master);

    primary.start();
    harmonic.start();

    this.servoPrimaryOsc = primary;
    this.servoHarmonicOsc = harmonic;
    this.servoFilter = servoFilter;
    this.servoGain = servoGain;
  }

  private applySilenceState(): void {
    if (!this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;
    const silenced = this.isSilenced();

    if (silenced) {
      this.masterGain.gain.setTargetAtTime(0.0, now, 0.025);
      if (this.ctx.state === 'running' && typeof this.ctx.suspend === 'function') {
        void Promise.resolve(this.ctx.suspend()).catch(() => {
          /* Ignore suspend race */
        });
      }
    } else {
      if (this.ctx.state === 'suspended' && typeof this.ctx.resume === 'function') {
        void Promise.resolve(this.ctx.resume()).catch(() => {
          /* Ignore resume race without gesture */
        });
      }
      this.masterGain.gain.setTargetAtTime(0.42, now, 0.06);
    }
  }

  private readonly handleVisibilityChange = (): void => {
    this.tabHidden = typeof document !== 'undefined' ? Boolean(document.hidden) : false;
    this.applySilenceState();
  };

  private readonly handlePauseBgWebgl = (ev: Event): void => {
    const paused = Boolean((ev as CustomEvent<{ paused?: boolean }>).detail?.paused);
    if (this.modalPaused === paused) return;
    this.modalPaused = paused;
    this.applySilenceState();
  };
}
