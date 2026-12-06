export type StudioFoleyCue =
  | 'countdown-tick'
  | 'add-to-cart'
  | 'order-confirmed'
  | 'dispute-resolved'
  | 'beat-transition';

interface AudioContextLike {
  readonly state: string;
  readonly currentTime: number;
  readonly destination: AudioNode;
  resume: () => Promise<void> | void;
  suspend: () => Promise<void> | void;
  close: () => Promise<void> | void;
  createOscillator: () => OscillatorNode;
  createGain: () => GainNode;
}

export interface LiveStudioAudioOptions {
  readonly createContext?: () => AudioContextLike | null;
  readonly isDocumentHidden?: () => boolean;
}

function defaultCreateAudioContext(): AudioContextLike | null {
  if (typeof window === 'undefined') return null;
  const win = window as unknown as {
    AudioContext?: new () => AudioContextLike;
    webkitAudioContext?: new () => AudioContextLike;
  };
  const Ctor = win.AudioContext ?? win.webkitAudioContext;
  if (!Ctor) return null;
  try {
    return new Ctor();
  } catch {
    return null;
  }
}

function defaultIsDocumentHidden(): boolean {
  return typeof document !== 'undefined' ? Boolean(document.hidden) : false;
}

interface ToneSpec {
  readonly freqStart: number;
  readonly freqEnd: number;
  readonly durationSec: number;
  readonly delaySec: number;
  readonly gain: number;
  readonly wave: OscillatorType;
}

const CUE_TONES: Record<StudioFoleyCue, readonly ToneSpec[]> = {
  'countdown-tick': [
    { freqStart: 920, freqEnd: 680, durationSec: 0.028, delaySec: 0, gain: 0.032, wave: 'triangle' },
  ],
  'add-to-cart': [
    { freqStart: 520, freqEnd: 780, durationSec: 0.075, delaySec: 0, gain: 0.055, wave: 'sine' },
  ],
  'order-confirmed': [
    { freqStart: 1046.5, freqEnd: 1046.5, durationSec: 0.14, delaySec: 0, gain: 0.052, wave: 'sine' },
    { freqStart: 1318.5, freqEnd: 1318.5, durationSec: 0.16, delaySec: 0.065, gain: 0.05, wave: 'sine' },
    { freqStart: 1568.0, freqEnd: 1568.0, durationSec: 0.24, delaySec: 0.13, gain: 0.058, wave: 'triangle' },
  ],
  'dispute-resolved': [
    { freqStart: 440, freqEnd: 440, durationSec: 0.13, delaySec: 0, gain: 0.048, wave: 'sine' },
    { freqStart: 659.25, freqEnd: 659.25, durationSec: 0.22, delaySec: 0.09, gain: 0.055, wave: 'triangle' },
  ],
  'beat-transition': [
    { freqStart: 587.33, freqEnd: 880, durationSec: 0.11, delaySec: 0, gain: 0.042, wave: 'sine' },
  ],
};

/**
 * Opt-In Procedural Web Audio Live Studio Foley Engine.
 * Muted by default, zero external audio assets, auto-muted when document.hidden or Docs/modal open.
 */
export class LiveStudioAudioEngine {
  private readonly createContextFn: () => AudioContextLike | null;
  private readonly isDocHiddenFn: () => boolean;

  private enabled = false;
  private suspendedByModal = false;
  private ctx: AudioContextLike | null = null;
  private playedCount = 0;

  public constructor(options: LiveStudioAudioOptions = {}) {
    this.createContextFn = options.createContext ?? defaultCreateAudioContext;
    this.isDocHiddenFn = options.isDocumentHidden ?? defaultIsDocumentHidden;
  }

  public isEnabled(): boolean {
    return this.enabled;
  }

  public isSuspendedByModal(): boolean {
    return this.suspendedByModal;
  }

  public getPlayedCount(): number {
    return this.playedCount;
  }

  public canPlayNow(): boolean {
    if (!this.enabled || this.suspendedByModal) return false;
    if (this.isDocHiddenFn()) return false;
    return true;
  }

  public setEnabled(next: boolean): boolean {
    this.enabled = Boolean(next);
    if (this.enabled) {
      this.ensureContext();
      if (this.ctx && this.ctx.state === 'suspended' && this.canPlayNow()) {
        try {
          void this.ctx.resume();
        } catch {
          // ignore browser gesture restrictions
        }
      }
    } else if (this.ctx && this.ctx.state === 'running') {
      try {
        void this.ctx.suspend();
      } catch {
        // ignore
      }
    }
    return this.enabled;
  }

  public setSuspendedByModal(suspended: boolean): void {
    this.suspendedByModal = Boolean(suspended);
    if (!this.ctx) return;
    try {
      if (this.suspendedByModal && this.ctx.state === 'running') {
        void this.ctx.suspend();
      } else if (!this.suspendedByModal && this.canPlayNow() && this.ctx.state === 'suspended') {
        void this.ctx.resume();
      }
    } catch {
      // ignore
    }
  }

  public syncVisibility(): void {
    if (!this.ctx) return;
    try {
      if (this.isDocHiddenFn() && this.ctx.state === 'running') {
        void this.ctx.suspend();
      } else if (!this.isDocHiddenFn() && this.canPlayNow() && this.ctx.state === 'suspended') {
        void this.ctx.resume();
      }
    } catch {
      // ignore
    }
  }

  public playCue(cue: StudioFoleyCue): boolean {
    if (!this.canPlayNow()) return false;
    const ctx = this.ensureContext();
    if (!ctx) return false;

    try {
      if (ctx.state === 'suspended') {
        void ctx.resume();
      }
      const tones = CUE_TONES[cue];
      const baseTime = ctx.currentTime + 0.005;

      for (const spec of tones) {
        const osc = ctx.createOscillator();
        const gainNode = ctx.createGain();
        const t0 = baseTime + spec.delaySec;
        const t1 = t0 + spec.durationSec;

        osc.type = spec.wave;
        osc.frequency.setValueAtTime(spec.freqStart, t0);
        if (spec.freqEnd !== spec.freqStart) {
          osc.frequency.exponentialRampToValueAtTime(Math.max(40, spec.freqEnd), t1);
        }

        gainNode.gain.setValueAtTime(0.0001, t0);
        gainNode.gain.linearRampToValueAtTime(spec.gain, t0 + Math.min(0.014, spec.durationSec * 0.35));
        gainNode.gain.exponentialRampToValueAtTime(0.0001, t1);

        osc.connect(gainNode);
        gainNode.connect(ctx.destination);
        osc.start(t0);
        osc.stop(t1 + 0.015);
      }

      this.playedCount += 1;
      return true;
    } catch {
      return false;
    }
  }

  public dispose(): void {
    this.enabled = false;
    if (this.ctx) {
      try {
        void this.ctx.close();
      } catch {
        // ignore
      }
      this.ctx = null;
    }
  }

  private ensureContext(): AudioContextLike | null {
    if (!this.ctx) {
      this.ctx = this.createContextFn();
    }
    return this.ctx;
  }
}

export function createLiveStudioAudioEngine(
  options: LiveStudioAudioOptions = {},
): LiveStudioAudioEngine {
  return new LiveStudioAudioEngine(options);
}

export const liveStudioAudio = createLiveStudioAudioEngine();
