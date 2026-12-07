import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { ClearingActivityDirector } from '../engines/clearingActivityDirector';
import {
  SepaAudioFoley,
  type AudioBufferLike,
  type AudioBufferSourceNodeLike,
  type AudioContextLike,
  type AudioNodeLike,
  type AudioParamLike,
  type BiquadFilterNodeLike,
  type GainNodeLike,
  type OscillatorNodeLike,
} from '../engines/sepaAudioFoley';
import {
  SEPA_GUIDED_TOUR_STOPS,
  SepaGuidedTour,
  shortestAngleDelta,
  smootherstepC2,
} from '../engines/sepaGuidedTour';
import {
  resolveShadowTierConfig,
  shouldBypassPostProcessing,
} from '../graphics/studioStageRuntime';
import { TRANSLATIONS } from '../i18n/translations';

const WEB_ROOT = resolve(__dirname, '../..');
const readWeb = (rel: string) => readFileSync(resolve(WEB_ROOT, rel), 'utf-8');

interface MockAudioStats {
  createdCount: number;
  oscillatorsCreated: number;
  buffersCreated: number;
  filtersCreated: number;
  resumes: number;
  suspends: number;
  closes: number;
  lastMasterRampTarget: number | null;
}

function createMockAudioContextFactory(): {
  factory: () => AudioContextLike;
  stats: MockAudioStats;
} {
  const stats: MockAudioStats = {
    createdCount: 0,
    oscillatorsCreated: 0,
    buffersCreated: 0,
    filtersCreated: 0,
    resumes: 0,
    suspends: 0,
    closes: 0,
    lastMasterRampTarget: null,
  };

  const makeParam = (trackMaster = false): AudioParamLike => {
    const param: AudioParamLike = {
      value: 0.0001,
      setValueAtTime(v: number) {
        param.value = v;
      },
      linearRampToValueAtTime(v: number) {
        param.value = v;
        if (trackMaster) stats.lastMasterRampTarget = v;
      },
      exponentialRampToValueAtTime(v: number) {
        param.value = v;
        if (trackMaster) stats.lastMasterRampTarget = v;
      },
      cancelScheduledValues() {
        // no-op
      },
    };
    return param;
  };

  const destination: AudioNodeLike = {
    connect() {
      return destination;
    },
    disconnect() {
      // no-op
    },
  };

  const factory = (): AudioContextLike => {
    stats.createdCount += 1;
    let firstGain = true;
    let currentTime = 1.0;

    const ctx: AudioContextLike = {
      state: 'running',
      get currentTime() {
        return currentTime;
      },
      sampleRate: 24000,
      destination,
      createGain(): GainNodeLike {
        const isMaster = firstGain;
        firstGain = false;
        const node: GainNodeLike = {
          gain: makeParam(isMaster),
          connect(dest) {
            return dest;
          },
          disconnect() {
            // no-op
          },
        };
        return node;
      },
      createOscillator(): OscillatorNodeLike {
        stats.oscillatorsCreated += 1;
        const node: OscillatorNodeLike = {
          type: 'sine',
          frequency: makeParam(false),
          connect(dest) {
            return dest;
          },
          disconnect() {
            // no-op
          },
          start() {
            currentTime += 0.001;
          },
          stop() {
            // no-op
          },
        };
        return node;
      },
      createBiquadFilter(): BiquadFilterNodeLike {
        stats.filtersCreated += 1;
        const node: BiquadFilterNodeLike = {
          type: 'bandpass',
          frequency: makeParam(false),
          Q: makeParam(false),
          connect(dest) {
            return dest;
          },
          disconnect() {
            // no-op
          },
        };
        return node;
      },
      createBuffer(_channels: number, length: number): AudioBufferLike {
        stats.buffersCreated += 1;
        const arr = new Float32Array(length);
        return {
          getChannelData: () => arr,
        };
      },
      createBufferSource(): AudioBufferSourceNodeLike {
        const node: AudioBufferSourceNodeLike = {
          buffer: null,
          loop: false,
          connect(dest) {
            return dest;
          },
          disconnect() {
            // no-op
          },
          start() {
            // no-op
          },
          stop() {
            // no-op
          },
        };
        return node;
      },
      resume() {
        stats.resumes += 1;
      },
      suspend() {
        stats.suspends += 1;
      },
      close() {
        stats.closes += 1;
      },
    };
    return ctx;
  };

  return { factory, stats };
}

describe('Wave 19E Zero-Lag Hardening, Guided Tour & Procedural ECB Audio Foley', () => {
  it('enforces lean T=0 Vite bundle splitting, modulePreload exclusions, and preload-helper placement', () => {
    const viteCfg = readWeb('vite.config.ts');
    const appSrc = readWeb('src/App.tsx');

    expect(viteCfg).toContain('modulePreload');
    expect(viteCfg).toContain('resolveDependencies');
    expect(viteCfg).toContain("!dep.includes('workbench-deep')");
    expect(viteCfg).toContain("!dep.includes('project-docs')");
    expect(viteCfg).toContain("!dep.includes('ProjectDocsDrawer')");
    expect(viteCfg).toContain("!dep.includes('postprocessing')");
    expect(viteCfg).toContain("!dep.includes('three-postprocessing')");
    expect(viteCfg).toContain("!dep.includes('vendor-three')");
    expect(viteCfg).toContain("!dep.includes('stage-webgl')");
    expect(viteCfg).toContain("n.includes('vite/preload-helper')");
    expect(viteCfg).toContain("return 'vendor-react'");
    expect(viteCfg).toContain("return 'three-postprocessing'");

    // ClearingHub3D, DeepWorkbench, and ProjectDocsDrawer are all dynamically lazy-loaded
    expect(appSrc).toMatch(/lazy\(\(\)\s*=>\s*import\(['"]\.\/components\/ClearingHub3D['"]\)\)/);
    expect(appSrc).toMatch(/lazy\(\(\)\s*=>\s*import\(['"]\.\/components\/DeepWorkbench['"]\)\)/);
    expect(appSrc).toMatch(/lazy\(\(\)\s*=>\s*import\(['"]\.\/components\/ProjectDocsDrawer['"]\)\)/);
  });

  it('clamps shadow maps <= 1024 on GPU and 512 BasicShadowMap on SwiftShader with zero static postprocessing', () => {
    const swCfg = resolveShadowTierConfig('balanced-swiftshader', false);
    expect(swCfg.mapSize).toBe(512);
    expect(swCfg.shadowType).toBe(THREE.BasicShadowMap);
    expect(swCfg.autoUpdate).toBe(false);
    expect(swCfg.postProcessingAllowed).toBe(false);

    const igpuCfg = resolveShadowTierConfig('high-gpu', true);
    expect(igpuCfg.mapSize).toBeLessThanOrEqual(1024);
    expect(igpuCfg.autoUpdate).toBe(false);
    expect(igpuCfg.postProcessingAllowed).toBe(false);

    const dgpuCfg = resolveShadowTierConfig('high-gpu', false);
    expect(dgpuCfg.mapSize).toBeLessThanOrEqual(1024);
    expect(dgpuCfg.shadowType).toBe(THREE.PCFSoftShadowMap);

    // Postprocessing strictly bypassed on SwiftShader and integrated GPUs
    expect(
      shouldBypassPostProcessing({ tier: 'balanced-swiftshader', postProcessingAllowed: false }),
    ).toBe(true);
    expect(
      shouldBypassPostProcessing({ tier: 'high-gpu', postProcessingAllowed: false }),
    ).toBe(true);
    expect(
      shouldBypassPostProcessing({ tier: 'high-gpu', postProcessingAllowed: true }),
    ).toBe(false);

    // No 2048 shadow maps, no static EffectComposer/Bloom imports, no PointLight, no backdrop-filter
    const runtimeSrc = readWeb('src/graphics/studioStageRuntime.ts');
    const sceneSrc = readWeb('src/graphics/frankfurtSepaScene.ts');
    const css = readWeb('src/styles.css');

    expect(runtimeSrc).not.toMatch(/shadowMapSize:\s*2048/);
    expect(sceneSrc).not.toMatch(/2048/);
    expect(runtimeSrc).not.toMatch(/^import\s+.*(EffectComposer|UnrealBloomPass|OutputPass)/m);
    expect(sceneSrc).not.toMatch(/^import\s+.*(EffectComposer|UnrealBloomPass|OutputPass)/m);
    expect(sceneSrc).not.toContain('PointLight');
    expect(css).not.toContain('backdrop-filter');
  });

  it('wraps non-urgent ISO-20022, AML, netting, and XML computations in useDeferredValue and startTransition', () => {
    const appSrc = readWeb('src/App.tsx');
    const xmlSrc = readWeb('src/components/IsoXmlExportTab.tsx');

    expect(appSrc).toContain('useDeferredValue');
    expect(appSrc).toContain('startTransition');
    expect(appSrc).toContain('useDeferredValue(paymentForm)');
    expect(appSrc).toContain('useDeferredValue(scenario)');
    expect(appSrc).toContain('useDeferredValue(batchKey)');
    expect(xmlSrc).toContain('useDeferredValue');
    expect(xmlSrc).toContain('startTransition');
  });

  it('computes C2 smoothstep interpolation, shortest spherical angles, 4-stop looping, and graceful cancellation', () => {
    expect(SEPA_GUIDED_TOUR_STOPS).toHaveLength(4);
    expect(SEPA_GUIDED_TOUR_STOPS.map((s) => s.code)).toEqual(['01', '02', '03', '04']);

    // C2 smootherstep invariants
    expect(smootherstepC2(-0.5)).toBe(0);
    expect(smootherstepC2(0)).toBe(0);
    expect(smootherstepC2(0.5)).toBeCloseTo(0.5, 6);
    expect(smootherstepC2(1)).toBe(1);
    expect(smootherstepC2(1.5)).toBe(1);
    // Symmetry: f(u) + f(1 - u) = 1
    expect(smootherstepC2(0.25) + smootherstepC2(0.75)).toBeCloseTo(1, 6);
    // Zero initial slope (near-zero motion at tiny eps)
    expect(smootherstepC2(0.01)).toBeLessThan(0.0001);

    // Shortest angle wrapping across +/- PI boundary
    expect(shortestAngleDelta(Math.PI - 0.1, -Math.PI + 0.1)).toBeCloseTo(0.2, 5);
    expect(shortestAngleDelta(-Math.PI + 0.1, Math.PI - 0.1)).toBeCloseTo(-0.2, 5);

    const tour = new SepaGuidedTour();
    const visitedStops: number[] = [];
    const cancelReasons: string[] = [];
    tour.setCallbacks({
      onStopChange: (stop) => visitedStops.push(stop.index),
      onCancel: (reason) => cancelReasons.push(reason),
    });

    const outPos = { x: 0.45, y: 9.4, z: 17.6 };
    const outTarget = { x: 0.35, y: 2.45, z: -2.4 };

    const firstStop = tour.start(outPos, outTarget, 0);
    expect(firstStop.id).toBe('OPTICAL_PRISM_RAIL');
    expect(firstStop.labelEn).toContain('Optical AML Prism');
    expect(firstStop.labelEn).toContain('Rail-Shuttles');
    expect(firstStop.labelVi).toContain('Lăng Kính AML');
    expect(SEPA_GUIDED_TOUR_STOPS[1].id).toBe('NETTING_PRESS_CORE');
    expect(tour.isActive()).toBe(true);

    // Step through full 4-stop tour loop (~26s total) using clamped 0.05s steps
    for (let i = 0; i < 560; i++) {
      const updated = tour.step(0.05, outPos, outTarget);
      expect(updated).toBe(true);
      expect(Number.isFinite(outPos.x)).toBe(true);
      expect(Number.isFinite(outPos.y)).toBe(true);
      expect(Number.isFinite(outPos.z)).toBe(true);
      expect(outPos.y).toBeGreaterThanOrEqual(1.35);
    }

    expect(new Set(visitedStops)).toEqual(new Set([0, 1, 2, 3]));
    expect(visitedStops.length).toBeGreaterThanOrEqual(5);

    // Graceful cancellation on manual pointer drag
    expect(tour.cancel('manual_drag')).toBe(true);
    expect(tour.isActive()).toBe(false);
    expect(tour.getSnapshot().lastCancelReason).toBe('manual_drag');
    expect(cancelReasons).toEqual(['manual_drag']);
    expect(tour.step(0.05, outPos, outTarget)).toBe(false);

    // Restart and cancel on wheel
    tour.goToStop(2, outPos, outTarget);
    expect(tour.getCurrentStop().id).toBe('AML_SHIELD');
    expect(tour.cancel('manual_wheel')).toBe(true);
    expect(tour.getSnapshot().lastCancelReason).toBe('manual_wheel');
  });

  it('keeps Web Audio foley muted by default (0 AudioContext), synthesizes on opt-in, and auto-silences cleanly', () => {
    const { factory, stats } = createMockAudioContextFactory();
    const director = new ClearingActivityDirector('PACS008_INGEST', false);

    // 1. Muted by default -> ZERO AudioContext created even across updates/transitions
    const foley = new SepaAudioFoley({
      contextFactory: factory,
      attachLifecycleListeners: false,
    });
    expect(foley.isEnabled()).toBe(false);
    expect(foley.getState().contextCreated).toBe(false);
    foley.update(0.05, director.step(0.05), 'DAYLIGHT');
    foley.onPhaseTransition('TIPS_FINALITY');
    expect(stats.createdCount).toBe(0);

    // 2. Explicit user opt-in creates AudioContext + marble room bed + harmonic drone + readiness ping
    expect(foley.setEnabled(true)).toBe(true);
    expect(foley.isActivelyAudible()).toBe(true);
    expect(stats.createdCount).toBe(1);
    expect(stats.buffersCreated).toBe(1);
    expect(stats.filtersCreated).toBeGreaterThanOrEqual(1);
    expect(stats.oscillatorsCreated).toBeGreaterThanOrEqual(4);

    // 3. Frame-locked pacs.008 routing ticks, AML radar sweep, and TIPS finality bell
    const oscBeforeTicks = stats.oscillatorsCreated;
    for (let i = 0; i < 16; i++) {
      foley.update(0.05, director.step(0.05), 'DAYLIGHT');
    }
    expect(stats.oscillatorsCreated).toBeGreaterThan(oscBeforeTicks);

    const oscBeforePress = stats.oscillatorsCreated;
    foley.onPhaseTransition('LIQUIDITY_NET');
    expect(stats.oscillatorsCreated - oscBeforePress).toBe(3); // Mechanical netting press escapement lock chord

    const oscBeforeBell = stats.oscillatorsCreated;
    foley.onPhaseTransition('TIPS_FINALITY');
    expect(stats.oscillatorsCreated - oscBeforeBell).toBe(4); // 4-partial crystalline finality bell

    const filtersBeforeAml = stats.filtersCreated;
    foley.onPhaseTransition('AML_SCREEN');
    expect(stats.filtersCreated).toBeGreaterThan(filtersBeforeAml); // Bandpass radar sweep

    // 4. Auto-silences immediately when Docs drawer opens or simulation pauses, resumes when closed
    const suspendsBefore = stats.suspends;
    foley.setDocsOpen(true);
    expect(foley.isActivelyAudible()).toBe(false);
    expect(stats.suspends).toBeGreaterThan(suspendsBefore);
    expect(stats.lastMasterRampTarget).toBeCloseTo(0.0001, 4);

    const resumesBefore = stats.resumes;
    foley.setDocsOpen(false);
    expect(foley.isActivelyAudible()).toBe(true);
    expect(stats.resumes).toBeGreaterThan(resumesBefore);

    foley.setSimulationPaused(true);
    expect(foley.isActivelyAudible()).toBe(false);
    foley.setSimulationPaused(false);
    expect(foley.isActivelyAudible()).toBe(true);

    // 5. Complete teardown on dispose()
    foley.dispose();
    expect(foley.getState().disposed).toBe(true);
    expect(stats.closes).toBe(1);
    expect(foley.setEnabled(true)).toBe(false);
  });

  it('falls back safely as a no-op when AudioContext is unavailable and enforces zero emojis/external URLs', () => {
    const noAudioFoley = new SepaAudioFoley({
      contextFactory: () => null,
      attachLifecycleListeners: false,
    });
    expect(noAudioFoley.setEnabled(true)).toBe(false);
    expect(noAudioFoley.isActivelyAudible()).toBe(false);
    expect(() => noAudioFoley.onPhaseTransition('TIPS_FINALITY')).not.toThrow();
    expect(() => noAudioFoley.triggerPaymentCue(true)).not.toThrow();
    expect(() => noAudioFoley.dispose()).not.toThrow();

    // Verify bilingual toolbar labels, zero UI emojis, and zero external audio/CDN URLs
    const foleySrc = readWeb('src/engines/sepaAudioFoley.ts');
    const tourSrc = readWeb('src/engines/sepaGuidedTour.ts');
    const hubSrc = readWeb('src/components/ClearingHub3D.tsx');
    const emojiRe = /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/u;

    expect(TRANSLATIONS.en.stageHud.btnTour).toBe('Tour');
    expect(TRANSLATIONS.en.stageHud.btnSoundOff).toBe('Sound: OFF');
    expect(TRANSLATIONS.en.stageHud.btnSoundOn).toBe('Sound: ON');
    expect(TRANSLATIONS.vi.stageHud.btnSoundOff).toBe('Âm Thanh: TẮT');
    expect(TRANSLATIONS.vi.stageHud.btnSoundOn).toBe('Âm Thanh: BẬT');

    for (const blob of [foleySrc, tourSrc, hubSrc, JSON.stringify(TRANSLATIONS)]) {
      expect(blob).not.toMatch(emojiRe);
      expect(blob).not.toContain('dangerouslySetInnerHTML');
      expect(blob).not.toMatch(/\beval\s*\(/);
      expect(blob).not.toMatch(/new\s+Function\s*\(/);
    }
    expect(foleySrc).not.toMatch(/https?:\/\//i);
    expect(tourSrc).not.toMatch(/https?:\/\//i);
    expect(foleySrc).toContain('tvt:pause-bg-webgl');
    expect(foleySrc).toContain('document.hidden');
  });
});
