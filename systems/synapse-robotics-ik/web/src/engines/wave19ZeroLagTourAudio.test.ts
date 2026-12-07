import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it, vi } from 'vitest';
import { detectRenderTier } from '../graphics/studioStageRuntime';
import { TRANSLATIONS } from '../i18n/translations';
import {
  ROBOTICS_GUIDED_TOUR_STOPS,
  cancelGuidedTourInPlace,
  createInitialGuidedTourState,
  interpolateSphericalCameraPoseInPlace,
  normalizeAngleDelta,
  smoothstepC2,
  startGuidedTourInPlace,
  stepGuidedTourInPlace,
} from './roboticsGuidedTour';
import { RoboticsAudioFoley } from './roboticsAudioFoley';

const WEB_ROOT = resolve(__dirname, '../..');
const readWeb = (rel: string) => readFileSync(resolve(WEB_ROOT, rel), 'utf-8');

interface MockAudioParam {
  setValueAtTime: ReturnType<typeof vi.fn>;
  setTargetAtTime: ReturnType<typeof vi.fn>;
  linearRampToValueAtTime: ReturnType<typeof vi.fn>;
  exponentialRampToValueAtTime: ReturnType<typeof vi.fn>;
}

function createMockAudioParam(): MockAudioParam {
  return {
    setValueAtTime: vi.fn(),
    setTargetAtTime: vi.fn(),
    linearRampToValueAtTime: vi.fn(),
    exponentialRampToValueAtTime: vi.fn(),
  };
}

function createMockAudioContext() {
  const oscNodes: Array<{
    type: string;
    frequency: MockAudioParam;
    connect: ReturnType<typeof vi.fn>;
    disconnect: ReturnType<typeof vi.fn>;
    start: ReturnType<typeof vi.fn>;
    stop: ReturnType<typeof vi.fn>;
  }> = [];
  const gainNodes: Array<{
    gain: MockAudioParam;
    connect: ReturnType<typeof vi.fn>;
    disconnect: ReturnType<typeof vi.fn>;
  }> = [];
  const bufferSources: Array<{
    buffer: unknown;
    loop: boolean;
    connect: ReturnType<typeof vi.fn>;
    disconnect: ReturnType<typeof vi.fn>;
    start: ReturnType<typeof vi.fn>;
    stop: ReturnType<typeof vi.fn>;
  }> = [];

  const mockCtx = {
    state: 'suspended' as AudioContextState,
    currentTime: 1.0,
    sampleRate: 22050,
    destination: { kind: 'destination' },
    suspend: vi.fn(() => {
      mockCtx.state = 'suspended';
      return Promise.resolve();
    }),
    resume: vi.fn(() => {
      mockCtx.state = 'running';
      return Promise.resolve();
    }),
    close: vi.fn(() => {
      mockCtx.state = 'closed';
      return Promise.resolve();
    }),
    createGain: vi.fn(() => {
      const node = {
        gain: createMockAudioParam(),
        connect: vi.fn(),
        disconnect: vi.fn(),
      };
      gainNodes.push(node);
      return node;
    }),
    createOscillator: vi.fn(() => {
      const node = {
        type: 'sine',
        frequency: createMockAudioParam(),
        connect: vi.fn(),
        disconnect: vi.fn(),
        start: vi.fn(),
        stop: vi.fn(),
      };
      oscNodes.push(node);
      return node;
    }),
    createBiquadFilter: vi.fn(() => ({
      type: 'lowpass',
      frequency: createMockAudioParam(),
      Q: createMockAudioParam(),
      connect: vi.fn(),
      disconnect: vi.fn(),
    })),
    createBuffer: vi.fn((_channels: number, length: number) => {
      const data = new Float32Array(length);
      return {
        length,
        getChannelData: () => data,
      };
    }),
    createBufferSource: vi.fn(() => {
      const node = {
        buffer: null as unknown,
        loop: false,
        connect: vi.fn(),
        disconnect: vi.fn(),
        start: vi.fn(),
        stop: vi.fn(),
      };
      bufferSources.push(node);
      return node;
    }),
  };

  return { mockCtx, oscNodes, gainNodes, bufferSources };
}

describe('Wave 19E Zero-Lag Hardening, Lazy Bloom & Bundle Preload Hygiene', () => {
  it('excludes lazy docs, workbench-deep, and postprocessing chunks from modulePreload and pins preload-helper', () => {
    const viteCfg = readWeb('vite.config.ts');
    expect(viteCfg).toContain('modulePreload');
    expect(viteCfg).toContain('resolveDependencies');
    expect(viteCfg).toContain('ProjectDocsDrawer');
    expect(viteCfg).toContain('workbench-deep');
    expect(viteCfg).toContain('three-postprocessing');
    expect(viteCfg).toContain("id.includes('vite/preload-helper')");
  });

  it('eliminates static postprocessing imports and uses lazy dynamic import() bypassed on SwiftShader', () => {
    const rtSrc = readWeb('src/graphics/studioStageRuntime.ts');
    expect(rtSrc).not.toMatch(/^\s*import\s+.*postprocessing/m);
    expect(rtSrc).toContain("import('three/examples/jsm/postprocessing/EffectComposer.js')");
    expect(rtSrc).toContain("import('three/examples/jsm/postprocessing/UnrealBloomPass.js')");
    expect(rtSrc).toContain("import('three/examples/jsm/postprocessing/OutputPass.js')");
    expect(rtSrc).toContain('THREE.BasicShadowMap');
    expect(rtSrc).toContain('THREE.PCFSoftShadowMap');
  });

  it('clamps shadow maps to 512 on SwiftShader and <= 1024 on discrete GPU', () => {
    const swProfile = detectRenderTier(null);
    expect(swProfile.tier).toBe('balanced-swiftshader');
    expect(swProfile.shadowMapSize).toBe(512);
    expect(swProfile.enableBloom).toBe(false);
    expect(swProfile.shadowAutoUpdate).toBe(false);

    const fakeDiscreteGl = {
      RENDERER: 0x1f01,
      VENDOR: 0x1f00,
      getExtension: () => null,
      getParameter: (code: number) =>
        code === 0x1f01 ? 'ANGLE (NVIDIA, NVIDIA GeForce RTX 4070 Direct3D11)' : 'Google Inc. (NVIDIA)',
    } as unknown as WebGLRenderingContext;
    const hwProfile = detectRenderTier(fakeDiscreteGl);
    expect(hwProfile.tier).toBe('high-gpu');
    expect(hwProfile.shadowMapSize).toBeLessThanOrEqual(1024);
    expect(hwProfile.shadowMapSize).toBe(1024);

    const vpSrc = readWeb('src/components/Robotics3DViewport.tsx');
    const engSrc = readWeb('src/graphics/cleanroomWorkcellEngine.ts');
    expect(vpSrc).toContain('isSoftware ? 512 : 1024');
    expect(engSrc).toContain('Math.min(1024');
  });

  it('wraps heavy React IK/trajectory/optimizer state updates with useDeferredValue and startTransition', () => {
    const appSrc = readWeb('src/App.tsx');
    const inspSrc = readWeb('src/components/RightCadInspector.tsx');
    expect(appSrc).toContain('useDeferredValue');
    expect(appSrc).toContain('startTransition');
    expect(inspSrc).toContain('useDeferredValue');
  });

  it('maintains zero external audio CDNs, zero PointLight, zero backdrop-filter, and zero UI emojis', () => {
    const tourSrc = readWeb('src/engines/roboticsGuidedTour.ts');
    const audioSrc = readWeb('src/engines/roboticsAudioFoley.ts');
    const vpSrc = readWeb('src/components/Robotics3DViewport.tsx');
    const cssSrc = readWeb('src/styles/robotics.css');
    const emojiRx = /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/u;

    for (const blob of [tourSrc, audioSrc, vpSrc, cssSrc]) {
      expect(blob).not.toMatch(emojiRx);
      expect(blob).not.toContain('PointLight');
      expect(blob).not.toMatch(/https?:\/\/.*\.(mp3|wav|ogg|m4a)/i);
    }
    expect(cssSrc).not.toContain('backdrop-filter');
  });
});

describe('Wave 19E 4-Stop Guided Cinematic Camera Tour Engine', () => {
  it('defines 4 bespoke viewpoints with distinct bilingual EN/VI labels', () => {
    expect(ROBOTICS_GUIDED_TOUR_STOPS).toHaveLength(4);
    expect(ROBOTICS_GUIDED_TOUR_STOPS.map((s) => s.id)).toEqual([
      'wrist_effector',
      'amr_vision_gantry',
      'conveyor_curtain',
      'workcell_overview',
    ]);
    for (const stop of ROBOTICS_GUIDED_TOUR_STOPS) {
      expect(TRANSLATIONS.en.viewport.tourStops[stop.id]).toContain(stop.code);
      expect(TRANSLATIONS.vi.viewport.tourStops[stop.id]).toContain(stop.code);
      expect(TRANSLATIONS.vi.viewport.tourStops[stop.id]).not.toBe(
        TRANSLATIONS.en.viewport.tourStops[stop.id]
      );
    }
    expect(TRANSLATIONS.en.viewport.tourStops.amr_vision_gantry).toContain('AMR');
    expect(TRANSLATIONS.en.viewport.tourStops.amr_vision_gantry).not.toMatch(/engineer/i);
    expect(TRANSLATIONS.vi.viewport.tourStops.amr_vision_gantry).not.toMatch(/kỹ sư/i);
    expect(TRANSLATIONS.en.viewport.tourBtn).toBe('Tour');
    expect(TRANSLATIONS.en.viewport.soundOff).toBe('Sound: OFF');
    expect(TRANSLATIONS.vi.viewport.soundOff).not.toBe(TRANSLATIONS.en.viewport.soundOff);
  });

  it('computes C2 quintic smoothstep with exact boundary values and zero endpoint slope', () => {
    expect(smoothstepC2(-0.5)).toBe(0);
    expect(smoothstepC2(0)).toBe(0);
    expect(smoothstepC2(0.5)).toBeCloseTo(0.5, 6);
    expect(smoothstepC2(1)).toBe(1);
    expect(smoothstepC2(1.5)).toBe(1);
    expect(smoothstepC2(Number.NaN)).toBe(0);

    // Near-zero slope and curvature at boundaries
    const eps = 1e-3;
    expect(smoothstepC2(eps)).toBeLessThan(1e-7);
    expect(1 - smoothstepC2(1 - eps)).toBeLessThan(1e-7);

    // Monotonically non-decreasing across [0, 1]
    let prev = 0;
    for (let i = 1; i <= 40; i++) {
      const val = smoothstepC2(i / 40);
      expect(val).toBeGreaterThanOrEqual(prev);
      prev = val;
    }
  });

  it('interpolates camera poses along shortest spherical azimuth arc without discontinuities', () => {
    expect(normalizeAngleDelta(Math.PI * 1.8)).toBeCloseTo(-0.2 * Math.PI, 6);
    expect(normalizeAngleDelta(-Math.PI * 1.7)).toBeCloseTo(0.3 * Math.PI, 6);

    const fromPos = { x: 1.62, y: 0.94, z: 1.54 };
    const fromTarget = { x: 0.30, y: 0.30, z: -0.14 };
    const toPos = { x: 0.96, y: 0.78, z: 0.08 };
    const toTarget = { x: 0.48, y: 0.40, z: -0.98 };
    const outPos = { x: 0, y: 0, z: 0 };
    const outTarget = { x: 0, y: 0, z: 0 };

    interpolateSphericalCameraPoseInPlace(fromPos, fromTarget, toPos, toTarget, 0, outPos, outTarget);
    expect(outPos.x).toBeCloseTo(fromPos.x, 4);
    expect(outPos.y).toBeCloseTo(fromPos.y, 4);
    expect(outPos.z).toBeCloseTo(fromPos.z, 4);

    interpolateSphericalCameraPoseInPlace(fromPos, fromTarget, toPos, toTarget, 0.5, outPos, outTarget);
    expect(outTarget.x).toBeCloseTo((fromTarget.x + toTarget.x) / 2, 4);
    expect(Number.isFinite(outPos.x) && Number.isFinite(outPos.y) && Number.isFinite(outPos.z)).toBe(true);

    interpolateSphericalCameraPoseInPlace(fromPos, fromTarget, toPos, toTarget, 1, outPos, outTarget);
    expect(outPos.x).toBeCloseTo(toPos.x, 4);
    expect(outPos.y).toBeCloseTo(toPos.y, 4);
    expect(outPos.z).toBeCloseTo(toPos.z, 4);
  });

  it('cycles across all 4 viewpoints cleanly and cancels gracefully on manual interaction', () => {
    const state = createInitialGuidedTourState(true);
    const tcp = { x: 0.46, y: 0.42, z: 0.0 };
    const pos = { x: 1.62, y: 0.94, z: 1.54 };
    const tgt = { x: 0.30, y: 0.30, z: -0.14 };

    const first = startGuidedTourInPlace(state, pos, tgt, tcp, 0);
    expect(first.id).toBe('wrist_effector');
    expect(state.active).toBe(true);

    const visited: string[] = [first.id];
    // Step ~30 seconds total in 0.05s frames so all 4 stops & wrap-around execute
    for (let i = 0; i < 620; i++) {
      const res = stepGuidedTourInPlace(state, 0.05, tcp, pos, tgt);
      expect(res.active).toBe(true);
      if (res.stopChanged) {
        visited.push(res.stop.id);
      }
    }

    expect(visited).toEqual([
      'wrist_effector',
      'amr_vision_gantry',
      'conveyor_curtain',
      'workcell_overview',
      'wrist_effector',
    ]);

    expect(cancelGuidedTourInPlace(state)).toBe(true);
    expect(state.active).toBe(false);
    expect(cancelGuidedTourInPlace(state)).toBe(false);
  });
});

describe('Wave 19E Opt-In Procedural Web Audio 6-DOF Cobot Foley', () => {
  it('stays muted with zero AudioContext allocation until explicit user opt-in and handles absent Web Audio safely', () => {
    const factory = vi.fn(() => null);
    const foley = new RoboticsAudioFoley({
      audioContextFactory: factory,
      attachLifecycleListeners: false,
    });

    expect(foley.isEnabled()).toBe(false);
    expect(foley.isContextCreated()).toBe(false);
    expect(foley.isSilenced()).toBe(true);
    expect(factory).not.toHaveBeenCalled();

    // No-op safe fallback when AudioContext is unavailable
    expect(foley.setEnabled(true)).toBe(false);
    expect(factory).toHaveBeenCalledTimes(1);
    expect(foley.isContextCreated()).toBe(false);

    expect(() => {
      foley.updateTelemetry({
        angularVelocityDegPerSec: 45,
        cobotSpeedScale: 1.0,
        torqueUtilPct: 40,
        conveyorSpeed: 0.2,
        phaseId: 'six_dof_pick',
      });
      foley.triggerGripperClick(true);
      foley.triggerConveyorTick();
      foley.triggerPhaseChime('iso_safe_guard');
      foley.dispose();
    }).not.toThrow();
  });

  it('synthesizes airflow, velocity-modulated servo glide, gripper/conveyor clicks, ISO chimes, and auto-silences on pause/dispose', () => {
    const { mockCtx, oscNodes, gainNodes, bufferSources } = createMockAudioContext();
    const factory = vi.fn(() => mockCtx as unknown as AudioContext);
    const foley = new RoboticsAudioFoley({
      audioContextFactory: factory,
      attachLifecycleListeners: false,
    });

    expect(factory).not.toHaveBeenCalled();
    expect(foley.toggle()).toBe(true);
    expect(factory).toHaveBeenCalledTimes(1);
    expect(foley.isContextCreated()).toBe(true);
    expect(foley.isSilenced()).toBe(false);
    expect(mockCtx.resume).toHaveBeenCalled();

    // Looped HEPA laminar airflow buffer + dual servo oscillators created
    expect(bufferSources.length).toBeGreaterThanOrEqual(1);
    expect(bufferSources[0].loop).toBe(true);
    expect(oscNodes.length).toBe(2);

    // Modulate servo pitch via angular velocity
    foley.updateTelemetry({
      angularVelocityDegPerSec: 85,
      cobotSpeedScale: 1.18,
      torqueUtilPct: 62,
      conveyorSpeed: 0.24,
      phaseId: 'six_dof_pick',
    });
    expect(oscNodes[0].frequency.setTargetAtTime).toHaveBeenCalled();
    expect(oscNodes[1].frequency.setTargetAtTime).toHaveBeenCalled();

    // Trigger gripper click, conveyor tick, and ISO-15066 safety chime
    const oscBeforeEvents = oscNodes.length;
    foley.triggerGripperClick(true);
    foley.triggerConveyorTick();
    foley.triggerPhaseChime('iso_safe_guard');
    foley.triggerPhaseChime('qc_pass');
    expect(oscNodes.length).toBeGreaterThan(oscBeforeEvents + 6);

    // Auto-silence when Docs drawer opens / external pause fires
    foley.setExternallyPaused(true);
    expect(foley.isSilenced()).toBe(true);
    expect(mockCtx.suspend).toHaveBeenCalled();
    const masterGain = gainNodes[0];
    expect(masterGain.gain.setTargetAtTime).toHaveBeenCalledWith(0.0, mockCtx.currentTime, 0.025);

    // Restores cleanly when resumed
    foley.setExternallyPaused(false);
    expect(foley.isSilenced()).toBe(false);

    // Clean disposal closes AudioContext & stops generators
    foley.dispose();
    expect(foley.isEnabled()).toBe(false);
    expect(foley.isContextCreated()).toBe(false);
    expect(mockCtx.close).toHaveBeenCalledTimes(1);
  });
});
